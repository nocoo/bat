// Contract tests for D1MetricsRepository. SQL lifted from the previous
// `routes/metrics.ts` SELECTs and `services/metrics.ts` insert. Behaviors
// pinned: raw column projection (incl. ext_json json_object), hourly
// projection with named-as aliases, atomic host-upsert + metrics_raw
// insert with idempotent `(host_id, ts)`.

import { beforeEach, describe, expect, test } from "bun:test";

import type { MetricsPayload } from "@bat/shared";

import { createMockD1 } from "../../test-helpers/mock-d1";
import { D1MetricsRepository } from "./metrics";

const NOW = 1_730_000_000;

function makePayload(overrides?: Partial<MetricsPayload>): MetricsPayload {
	return {
		host_id: "host-a",
		timestamp: NOW,
		interval: 30,
		uptime_seconds: 3600,
		cpu: {
			load1: 0.1,
			load5: 0.1,
			load15: 0.1,
			usage_pct: 12,
			iowait_pct: 0,
			steal_pct: 0,
			count: 4,
		},
		mem: { total_bytes: 8_000_000_000, available_bytes: 6_000_000_000, used_pct: 25 },
		swap: { total_bytes: 0, used_bytes: 0, used_pct: 0 },
		disk: [{ mount: "/", fs_type: "ext4", total_bytes: 100, available_bytes: 50, used_pct: 50 }],
		net: [],
		...overrides,
	};
}

describe("D1MetricsRepository", () => {
	let db: D1Database;
	let repo: D1MetricsRepository;
	beforeEach(async () => {
		db = createMockD1();
		repo = new D1MetricsRepository(db);
	});

	describe("insertRawWithHostUpsert (first-seen)", () => {
		test("creates host row and inserts metrics_raw atomically", async () => {
			const result = await repo.insertRawWithHostUpsert(
				"host-a",
				"host-a",
				makePayload(),
				NOW,
				"first-seen",
			);
			expect(result.inserted).toBe(true);
			const host = await db
				.prepare("SELECT host_id, hostname, last_seen FROM hosts WHERE host_id = ?")
				.bind("host-a")
				.first<{ host_id: string; hostname: string; last_seen: number }>();
			expect(host).toEqual({ host_id: "host-a", hostname: "host-a", last_seen: NOW });
			const metric = await db
				.prepare("SELECT host_id, ts, cpu_usage_pct FROM metrics_raw WHERE host_id = ?")
				.bind("host-a")
				.first<{ host_id: string; ts: number; cpu_usage_pct: number }>();
			expect(metric).toEqual({ host_id: "host-a", ts: NOW, cpu_usage_pct: 12 });
		});

		test("duplicate (host_id, ts) returns inserted=false (idempotent retry)", async () => {
			const r1 = await repo.insertRawWithHostUpsert(
				"host-a",
				"host-a",
				makePayload(),
				NOW,
				"first-seen",
			);
			expect(r1.inserted).toBe(true);
			const r2 = await repo.insertRawWithHostUpsert(
				"host-a",
				"host-a",
				makePayload(),
				NOW + 1,
				"existing",
			);
			expect(r2.inserted).toBe(false);
			// last_seen still advanced
			const host = await db
				.prepare("SELECT last_seen FROM hosts WHERE host_id = ?")
				.bind("host-a")
				.first<{ last_seen: number }>();
			expect(host?.last_seen).toBe(NOW + 1);
		});
	});

	describe("insertRawWithHostUpsert (existing)", () => {
		test("rolls back last_seen when the metrics insert fails", async () => {
			await db
				.prepare("INSERT INTO hosts (host_id, hostname, last_seen) VALUES (?, ?, ?)")
				.bind("host-a", "real-name", NOW - 30)
				.run();
			await db.exec(
				"CREATE TRIGGER reject_sample BEFORE INSERT ON metrics_raw BEGIN SELECT RAISE(ABORT, 'rejected sample'); END;",
			);
			await expect(
				repo.insertRawWithHostUpsert("host-a", "ignored", makePayload(), NOW, "existing"),
			).rejects.toThrow("rejected sample");
			expect(await db.prepare("SELECT last_seen FROM hosts").first()).toEqual({
				last_seen: NOW - 30,
			});
			expect(await db.prepare("SELECT COUNT(*) AS count FROM metrics_raw").first()).toEqual({
				count: 0,
			});
		});

		test("touches last_seen without rewriting hostname", async () => {
			await db
				.prepare("INSERT INTO hosts (host_id, hostname, last_seen) VALUES (?, ?, ?)")
				.bind("host-a", "real-name", NOW - 1000)
				.run();
			const result = await repo.insertRawWithHostUpsert(
				"host-a",
				"ignored-on-existing",
				makePayload(),
				NOW,
				"existing",
			);
			expect(result.inserted).toBe(true);
			const host = await db
				.prepare("SELECT hostname, last_seen FROM hosts WHERE host_id = ?")
				.bind("host-a")
				.first<{ hostname: string; last_seen: number }>();
			expect(host).toEqual({ hostname: "real-name", last_seen: NOW });
		});
	});

	describe("ingestActiveHost (single-batch fast path)", () => {
		test("returns matched=false without writing metrics when host is missing or retired", async () => {
			expect(await repo.ingestActiveHost("missing", makePayload(), NOW)).toEqual({
				matched: false,
			});

			await db
				.prepare("INSERT INTO hosts (host_id, hostname, last_seen, is_active) VALUES (?, ?, ?, 0)")
				.bind("retired-host", "retired", NOW - 60)
				.run();
			expect(
				await repo.ingestActiveHost("retired-host", makePayload({ host_id: "retired-host" }), NOW),
			).toEqual({ matched: false });

			const count = await db
				.prepare("SELECT COUNT(*) AS cnt FROM metrics_raw")
				.first<{ cnt: number }>();
			expect(count?.cnt).toBe(0);
		});

		test("updates active host, backfills hid, inserts metrics, and preloads alerts in one batch", async () => {
			await db
				.prepare("INSERT INTO hosts (host_id, hostname, last_seen) VALUES (?, ?, ?)")
				.bind("host-a", "real-name", NOW - 30)
				.run();
			await db
				.prepare(
					"INSERT INTO alert_states (host_id, rule_id, severity, value, triggered_at, message) VALUES (?, 'disk_full', 'critical', 92, ?, 'full')",
				)
				.bind("host-a", NOW - 60)
				.run();
			await db
				.prepare(
					"INSERT INTO alert_pending (host_id, rule_id, first_seen, last_value) VALUES (?, 'iowait_high', ?, 25)",
				)
				.bind("host-a", NOW - 30)
				.run();

			const res = await repo.ingestActiveHost("host-a", makePayload(), NOW);
			expect(res.matched).toBe(true);
			if (!res.matched) throw new Error("expected matched");
			expect(res.inserted).toBe(true);
			expect(res.alertStates).toHaveLength(1);
			expect(res.alertStates[0]?.rule_id).toBe("disk_full");
			expect(res.alertPending).toEqual([{ rule_id: "iowait_high", first_seen: NOW - 30 }]);

			const host = await db
				.prepare("SELECT hostname, last_seen, hid FROM hosts WHERE host_id = ?")
				.bind("host-a")
				.first<{ hostname: string; last_seen: number; hid: string | null }>();
			expect(host?.hostname).toBe("real-name");
			expect(host?.last_seen).toBe(NOW);
			expect(host?.hid).toMatch(/^[0-9a-f]{8}$/);
		});

		test("returns inserted=false on duplicate timestamp retry", async () => {
			await db
				.prepare("INSERT INTO hosts (host_id, hostname, last_seen) VALUES (?, ?, ?)")
				.bind("host-a", "host-a", NOW - 30)
				.run();
			const first = await repo.ingestActiveHost("host-a", makePayload(), NOW);
			const second = await repo.ingestActiveHost("host-a", makePayload(), NOW + 5);
			expect(first.matched && first.inserted).toBe(true);
			expect(second.matched && !second.inserted).toBe(true);
		});
	});

	describe("queryRaw", () => {
		test("returns rows in `ts ASC` order with scalar net and disk_io columns", async () => {
			await repo.insertRawWithHostUpsert(
				"host-a",
				"host-a",
				makePayload({ timestamp: NOW + 10 }),
				NOW + 10,
				"first-seen",
			);
			await repo.insertRawWithHostUpsert(
				"host-a",
				"host-a",
				makePayload({ timestamp: NOW + 5 }),
				NOW + 5,
				"existing",
			);
			const rows = await repo.queryRaw("host-a", NOW, NOW + 100);
			expect(rows.map((r) => r.ts)).toEqual([NOW + 5, NOW + 10]);
			expect(rows[0]?.net_rx_bytes_avg).toBe(0);
			expect(rows[0]?.disk_read_iops).toBeNull();
		});

		test("filters by from/to inclusive bounds", async () => {
			await repo.insertRawWithHostUpsert(
				"host-a",
				"host-a",
				makePayload({ timestamp: NOW }),
				NOW,
				"first-seen",
			);
			await repo.insertRawWithHostUpsert(
				"host-a",
				"host-a",
				makePayload({ timestamp: NOW + 200 }),
				NOW + 200,
				"existing",
			);
			const rows = await repo.queryRaw("host-a", NOW + 50, NOW + 100);
			expect(rows).toHaveLength(0);
		});
	});

	describe("queryHourly", () => {
		test("returns rows in `hour_ts ASC` with field aliasing", async () => {
			await db
				.prepare("INSERT INTO hosts (host_id, hostname, last_seen) VALUES (?, ?, ?)")
				.bind("host-a", "host-a", NOW)
				.run();
			await db
				.prepare(
					`INSERT INTO metrics_hourly (host_id, hour_ts, cpu_usage_avg, mem_used_pct_avg, sample_count)
VALUES (?, ?, ?, ?, ?)`,
				)
				.bind("host-a", NOW, 12.5, 30, 5)
				.run();
			const rows = await repo.queryHourly("host-a", NOW - 10, NOW + 10);
			expect(rows[0]?.ts).toBe(NOW);
			expect(rows[0]?.cpu_usage_pct).toBe(12.5);
			expect(rows[0]?.sample_count).toBe(5);
		});
	});
});
