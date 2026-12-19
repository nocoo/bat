import { beforeEach, describe, expect, test, vi } from "bun:test";

import { createMockD1 } from "../../test-helpers/mock-d1";
import { D1AggregationRepository } from "./aggregation";

async function insertHost(db: D1Database, hostId: string, lastSeen: number) {
	await db
		.prepare("INSERT INTO hosts (host_id, hostname, last_seen) VALUES (?, ?, ?)")
		.bind(hostId, hostId, lastSeen)
		.run();
}

async function insertRawMetrics(
	db: D1Database,
	hostId: string,
	ts: number,
	opts: {
		cpuPct?: number;
		cpuIowait?: number;
		cpuSteal?: number;
		cpuLoad1?: number;
		memPct?: number;
		memTotal?: number;
		memAvailable?: number;
		swapTotal?: number;
		swapUsed?: number;
		swapUsedPct?: number;
		uptime?: number;
		netRxBytes?: number | null;
		netTxBytes?: number | null;
		netRxErrors?: number | null;
		netTxErrors?: number | null;
		psiCpuAvg60?: number | null;
		psiMemAvg60?: number | null;
		psiIoAvg60?: number | null;
		diskReadIops?: number | null;
		diskWriteIops?: number | null;
		diskIoUtilPct?: number | null;
		tcpEstablished?: number | null;
		tcpTimeWait?: number | null;
		tcpOrphan?: number | null;
	} = {},
) {
	const {
		cpuPct = 20,
		cpuIowait = 1,
		cpuSteal = 0,
		cpuLoad1 = 0.5,
		memPct = 50,
		memTotal = 8_000_000_000,
		memAvailable = 4_000_000_000,
		swapTotal = 2_000_000_000,
		swapUsed = 100_000_000,
		swapUsedPct = 5,
		uptime = 86400,
		netRxBytes = 1000,
		netTxBytes = 500,
		netRxErrors = 0,
		netTxErrors = 0,
		psiCpuAvg60 = null,
		psiMemAvg60 = null,
		psiIoAvg60 = null,
		diskReadIops = null,
		diskWriteIops = null,
		diskIoUtilPct = null,
		tcpEstablished = null,
		tcpTimeWait = null,
		tcpOrphan = null,
	} = opts;

	await db
		.prepare(
			`INSERT INTO metrics_raw (host_id, ts, cpu_usage_pct, cpu_iowait, cpu_steal,
       cpu_load1, cpu_load5, cpu_load15, cpu_count,
       mem_total, mem_available, mem_used_pct,
       swap_total, swap_used, swap_used_pct,
       net_rx_bytes, net_tx_bytes, net_rx_errors, net_tx_errors, uptime_seconds,
       psi_cpu_some_avg60, psi_mem_some_avg60, psi_io_some_avg60,
       disk_read_iops, disk_write_iops, disk_io_util_pct,
       tcp_established, tcp_time_wait, tcp_orphan)
     VALUES (?, ?, ?, ?, ?, ?, 0.3, 0.2, 4, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
             ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		)
		.bind(
			hostId,
			ts,
			cpuPct,
			cpuIowait,
			cpuSteal,
			cpuLoad1,
			memTotal,
			memAvailable,
			memPct,
			swapTotal,
			swapUsed,
			swapUsedPct,
			netRxBytes,
			netTxBytes,
			netRxErrors,
			netTxErrors,
			uptime,
			psiCpuAvg60,
			psiMemAvg60,
			psiIoAvg60,
			diskReadIops,
			diskWriteIops,
			diskIoUtilPct,
			tcpEstablished,
			tcpTimeWait,
			tcpOrphan,
		)
		.run();
}

describe("aggregateHour", () => {
	let db: D1Database;

	beforeEach(() => {
		db = createMockD1();
	});

	test("host discovery uses indexed existence checks with an exclusive hour end", async () => {
		const hour = 1700000000;
		for (const hostId of ["inside", "outside", "empty"]) await insertHost(db, hostId, hour);
		await insertRawMetrics(db, "inside", hour);
		await insertRawMetrics(db, "inside", hour + 1);
		await insertRawMetrics(db, "outside", hour - 1);
		await insertRawMetrics(db, "outside", hour + 3600);
		const prepare = vi.spyOn(db, "prepare");
		await new D1AggregationRepository(db).aggregateHour(hour);
		const discovery = prepare.mock.calls[0][0];
		prepare.mockRestore();
		const plan = await db
			.prepare(`EXPLAIN QUERY PLAN ${discovery}`)
			.bind(hour, hour + 3600)
			.all<{ detail: string }>();
		expect(
			plan.results.some(
				(row) => row.detail.includes("SEARCH mr") && row.detail.includes("PRIMARY KEY"),
			),
		).toBe(true);
		expect(plan.results.some((row) => row.detail.startsWith("SCAN mr"))).toBe(false);
		const rows = await db.prepare("SELECT host_id, sample_count FROM metrics_hourly").all();
		expect(rows.results).toEqual([{ host_id: "inside", sample_count: 2 }]);
	});

	test("computes correct avg/max/min", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);

		// Insert 3 samples within the hour
		await insertRawMetrics(db, "host-001", hourTs + 100, {
			cpuPct: 10,
			memPct: 40,
			memAvailable: 4_800_000_000,
			uptime: 86000,
		});
		await insertRawMetrics(db, "host-001", hourTs + 200, {
			cpuPct: 30,
			memPct: 60,
			memAvailable: 3_200_000_000,
			uptime: 86100,
		});
		await insertRawMetrics(db, "host-001", hourTs + 300, {
			cpuPct: 20,
			memPct: 50,
			memAvailable: 4_000_000_000,
			uptime: 86200,
		});

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const row = await db
			.prepare("SELECT * FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?")
			.bind("host-001", hourTs)
			.first<Record<string, unknown>>();

		expect(row).not.toBeNull();
		// AVG(10, 30, 20) = 20
		expect(row?.cpu_usage_avg).toBe(20);
		// MAX(10, 30, 20) = 30
		expect(row?.cpu_usage_max).toBe(30);
		// AVG(40, 60, 50) = 50
		expect(row?.mem_used_pct_avg).toBe(50);
		// MAX(40, 60, 50) = 60
		expect(row?.mem_used_pct_max).toBe(60);
		// MIN(4.8B, 3.2B, 4.0B) = 3.2B
		expect(row?.mem_available_min).toBe(3_200_000_000);
		// MIN uptime = 86000
		expect(row?.uptime_min).toBe(86000);
	});

	test("sample count is correct", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);

		await insertRawMetrics(db, "host-001", hourTs + 100);
		await insertRawMetrics(db, "host-001", hourTs + 200);
		await insertRawMetrics(db, "host-001", hourTs + 300);
		await insertRawMetrics(db, "host-001", hourTs + 400);
		await insertRawMetrics(db, "host-001", hourTs + 500);

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const row = await db
			.prepare("SELECT sample_count FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?")
			.bind("host-001", hourTs)
			.first<{ sample_count: number }>();

		expect(row?.sample_count).toBe(5);
	});

	test("network aggregation computes avg/max rates and sums errors", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);

		await insertRawMetrics(db, "host-001", hourTs + 100, {
			netRxBytes: 3000,
			netTxBytes: 1500,
			netRxErrors: 1,
			netTxErrors: 1,
		});
		await insertRawMetrics(db, "host-001", hourTs + 200, {
			netRxBytes: 7000,
			netTxBytes: 3500,
			netRxErrors: 2,
			netTxErrors: 0,
		});

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const row = await db
			.prepare("SELECT * FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?")
			.bind("host-001", hourTs)
			.first<Record<string, unknown>>();

		expect(row?.net_rx_bytes_avg).toBe(5000);
		expect(row?.net_rx_bytes_max).toBe(7000);
		expect(row?.net_tx_bytes_avg).toBe(2500);
		expect(row?.net_tx_bytes_max).toBe(3500);
		expect(row?.net_rx_errors).toBe(3);
		expect(row?.net_tx_errors).toBe(1);
	});

	test("idempotent (ON CONFLICT DO UPDATE)", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);

		await insertRawMetrics(db, "host-001", hourTs + 100, { cpuPct: 10 });
		await insertRawMetrics(db, "host-001", hourTs + 200, { cpuPct: 30 });

		// First aggregation
		await new D1AggregationRepository(db).aggregateHour(hourTs);
		const first = await db
			.prepare(
				"SELECT cpu_usage_avg, sample_count FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?",
			)
			.bind("host-001", hourTs)
			.first<{ cpu_usage_avg: number; sample_count: number }>();
		expect(first?.cpu_usage_avg).toBe(20);
		expect(first?.sample_count).toBe(2);

		// Add another sample and re-aggregate
		await insertRawMetrics(db, "host-001", hourTs + 300, { cpuPct: 50 });
		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const second = await db
			.prepare(
				"SELECT cpu_usage_avg, sample_count FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?",
			)
			.bind("host-001", hourTs)
			.first<{ cpu_usage_avg: number; sample_count: number }>();
		// AVG(10, 30, 50) = 30
		expect(second?.cpu_usage_avg).toBe(30);
		expect(second?.sample_count).toBe(3);

		// Still only 1 row
		const count = await db
			.prepare("SELECT COUNT(*) as cnt FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?")
			.bind("host-001", hourTs)
			.first<{ cnt: number }>();
		expect(count?.cnt).toBe(1);
	});

	test("skips inactive hosts", async () => {
		const hourTs = 1700000000;
		await db
			.prepare("INSERT INTO hosts (host_id, hostname, last_seen, is_active) VALUES (?, ?, ?, 0)")
			.bind("host-retired", "retired", hourTs)
			.run();
		await insertRawMetrics(db, "host-retired", hourTs + 100);

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const row = await db
			.prepare("SELECT * FROM metrics_hourly WHERE host_id = ?")
			.bind("host-retired")
			.first();
		expect(row).toBeNull();
	});

	test("handles multiple hosts in same hour", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);
		await insertHost(db, "host-002", hourTs + 1800);

		await insertRawMetrics(db, "host-001", hourTs + 100, { cpuPct: 10 });
		await insertRawMetrics(db, "host-002", hourTs + 100, { cpuPct: 40 });

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const results = await db
			.prepare(
				"SELECT host_id, cpu_usage_avg FROM metrics_hourly WHERE hour_ts = ? ORDER BY host_id",
			)
			.bind(hourTs)
			.all<{ host_id: string; cpu_usage_avg: number }>();

		expect(results.results).toHaveLength(2);
		expect(results.results[0].host_id).toBe("host-001");
		expect(results.results[0].cpu_usage_avg).toBe(10);
		expect(results.results[1].host_id).toBe("host-002");
		expect(results.results[1].cpu_usage_avg).toBe(40);
	});

	test("T3 PSI fields aggregated as avg", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);

		await insertRawMetrics(db, "host-001", hourTs + 100, {
			psiCpuAvg60: 10,
			psiIoAvg60: 5,
			psiMemAvg60: 2,
		});
		await insertRawMetrics(db, "host-001", hourTs + 200, {
			psiCpuAvg60: 30,
			psiIoAvg60: 15,
			psiMemAvg60: 8,
		});

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const row = await db
			.prepare("SELECT * FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?")
			.bind("host-001", hourTs)
			.first<Record<string, unknown>>();

		expect(row?.psi_cpu_some_avg60_avg).toBe(20);
		expect(row?.psi_io_some_avg60_avg).toBe(10);
		expect(row?.psi_mem_some_avg60_avg).toBe(5);
	});

	test("T3 scalar disk I/O aggregated with avg and max util", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);

		await insertRawMetrics(db, "host-001", hourTs + 100, {
			diskReadIops: 110,
			diskWriteIops: 220,
			diskIoUtilPct: 20,
		});
		await insertRawMetrics(db, "host-001", hourTs + 200, {
			diskReadIops: 230,
			diskWriteIops: 460,
			diskIoUtilPct: 40,
		});

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const row = await db
			.prepare(
				"SELECT disk_read_iops_avg, disk_write_iops_avg, disk_io_util_pct_avg, disk_io_util_pct_max FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?",
			)
			.bind("host-001", hourTs)
			.first<Record<string, unknown>>();

		expect(row?.disk_read_iops_avg).toBe(170);
		expect(row?.disk_write_iops_avg).toBe(340);
		expect(row?.disk_io_util_pct_avg).toBe(30);
		expect(row?.disk_io_util_pct_max).toBe(40);
	});

	test("T3 scalar disk I/O null when all samples lack disk I/O", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);

		await insertRawMetrics(db, "host-001", hourTs + 100);
		await insertRawMetrics(db, "host-001", hourTs + 200);

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const row = await db
			.prepare(
				"SELECT disk_read_iops_avg, disk_write_iops_avg, disk_io_util_pct_avg, disk_io_util_pct_max FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?",
			)
			.bind("host-001", hourTs)
			.first<Record<string, unknown>>();

		expect(row?.disk_read_iops_avg).toBeNull();
		expect(row?.disk_write_iops_avg).toBeNull();
		expect(row?.disk_io_util_pct_avg).toBeNull();
		expect(row?.disk_io_util_pct_max).toBeNull();
	});

	test("T3 TCP fields aggregated as avg", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);

		await insertRawMetrics(db, "host-001", hourTs + 100, {
			tcpEstablished: 10,
			tcpTimeWait: 50,
			tcpOrphan: 0,
		});
		await insertRawMetrics(db, "host-001", hourTs + 200, {
			tcpEstablished: 20,
			tcpTimeWait: 100,
			tcpOrphan: 2,
		});

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const row = await db
			.prepare("SELECT * FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?")
			.bind("host-001", hourTs)
			.first<Record<string, unknown>>();

		expect(row?.tcp_established_avg).toBe(15);
		expect(row?.tcp_time_wait_avg).toBe(75);
		expect(row?.tcp_orphan_avg).toBe(1);
	});

	test("T3 fields null when absent", async () => {
		const hourTs = 1700000000;
		await insertHost(db, "host-001", hourTs + 1800);

		await insertRawMetrics(db, "host-001", hourTs + 100);

		await new D1AggregationRepository(db).aggregateHour(hourTs);

		const row = await db
			.prepare("SELECT * FROM metrics_hourly WHERE host_id = ? AND hour_ts = ?")
			.bind("host-001", hourTs)
			.first<Record<string, unknown>>();

		expect(row?.psi_cpu_some_avg60_avg).toBeNull();
		expect(row?.psi_mem_some_avg60_avg).toBeNull();
		expect(row?.psi_io_some_avg60_avg).toBeNull();
		expect(row?.disk_read_iops_avg).toBeNull();
		expect(row?.tcp_established_avg).toBeNull();
	});
});

describe("purgeOldData — unified retention", () => {
	let db: D1Database;

	beforeEach(() => {
		db = createMockD1();
	});

	async function insertEvent(d: D1Database, hostId: string, createdAt: number) {
		await d
			.prepare(
				"INSERT INTO events (host_id, title, body, tags, source_ip, created_at) VALUES (?, 'e', '', '[]', '127.0.0.1', ?)",
			)
			.bind(hostId, createdAt)
			.run();
	}

	async function insertHourly(d: D1Database, hostId: string, hourTs: number) {
		await d
			.prepare(
				`INSERT INTO metrics_hourly (host_id, hour_ts, sample_count, cpu_usage_avg, cpu_usage_max,
         cpu_iowait_avg, cpu_steal_avg, cpu_load1_avg, cpu_load5_avg, cpu_load15_avg,
         mem_total, mem_available_min, mem_used_pct_avg, mem_used_pct_max,
         swap_total, swap_used_max, swap_used_pct_avg, swap_used_pct_max,
         uptime_min, net_rx_bytes_avg, net_rx_bytes_max,
         net_tx_bytes_avg, net_tx_bytes_max, net_rx_errors, net_tx_errors)
       VALUES (?, ?, 10, 20, 30, 1, 0, 0.5, 0.3, 0.2,
         8000000000, 4000000000, 50, 60, 2000000000, 100000000, 5, 8,
         86000, 1000, 5000, 500, 2000, 0, 0)`,
			)
			.bind(hostId, hourTs)
			.run();
	}

	test("indexed cleanup includes retired hosts and preserves cutoff across all tables", async () => {
		const now = 1700000000;
		const cutoff = now - 7 * 86400;
		const rawCutoff = now - 26 * 3600;
		for (const hostId of ["active", "retired"]) {
			await insertHost(db, hostId, now);
			for (const ts of [rawCutoff - 1, rawCutoff, rawCutoff + 1]) {
				await insertRawMetrics(db, hostId, ts);
			}
			for (const ts of [cutoff - 1, cutoff, cutoff + 1]) {
				await insertHourly(db, hostId, ts);
				await insertEvent(db, hostId, ts);
			}
		}
		await db.prepare("UPDATE hosts SET is_active = 0 WHERE host_id = 'retired'").run();
		const prepare = vi.spyOn(db, "prepare");
		await new D1AggregationRepository(db).purgeOldData(now, 7);
		const deletes = prepare.mock.calls.map(([sql]) => sql);
		prepare.mockRestore();
		for (const sql of deletes) {
			const plan = await db
				.prepare(`EXPLAIN QUERY PLAN ${sql}`)
				.bind(cutoff)
				.all<{ detail: string }>();
			expect(plan.results.some((row) => row.detail.startsWith("SEARCH "))).toBe(true);
			expect(plan.results.some((row) => row.detail.startsWith("SCAN "))).toBe(false);
		}
		const rawRows = await db
			.prepare("SELECT host_id, ts FROM metrics_raw ORDER BY host_id, ts")
			.all();
		expect(rawRows.results).toEqual([
			{ host_id: "active", ts: rawCutoff },
			{ host_id: "active", ts: rawCutoff + 1 },
			{ host_id: "retired", ts: rawCutoff },
			{ host_id: "retired", ts: rawCutoff + 1 },
		]);
		for (const [table, column] of [
			["metrics_hourly", "hour_ts"],
			["events", "created_at"],
		]) {
			const rows = await db
				.prepare(`SELECT host_id, ${column} AS ts FROM ${table} ORDER BY host_id, ts`)
				.all();
			expect(rows.results).toEqual([
				{ host_id: "active", ts: cutoff },
				{ host_id: "active", ts: cutoff + 1 },
				{ host_id: "retired", ts: cutoff },
				{ host_id: "retired", ts: cutoff + 1 },
			]);
		}
	});

	test("retention indexes cover connect_audit and workstation_reports deletes", async () => {
		const auditPlan = await db
			.prepare("EXPLAIN QUERY PLAN DELETE FROM connect_audit WHERE created_at < ?")
			.bind(1700000000)
			.all<{ detail: string }>();
		expect(auditPlan.results.some((row) => row.detail.includes("idx_connect_audit_created"))).toBe(
			true,
		);

		const wsPlan = await db
			.prepare("EXPLAIN QUERY PLAN DELETE FROM workstation_reports WHERE received_at < ?")
			.bind(1700000000)
			.all<{ detail: string }>();
		expect(
			wsPlan.results.some((row) => row.detail.includes("idx_workstation_reports_received")),
		).toBe(true);
	});

	test("retention_days=7: removes data older than 7 days across all tables", async () => {
		const now = 1700000000;
		await insertHost(db, "h1", now);

		const oldTs = now - 8 * 86400; // 8 days ago
		const recentTs = now - 1 * 86400; // 1 day ago

		await insertRawMetrics(db, "h1", oldTs);
		await insertRawMetrics(db, "h1", recentTs);
		await insertHourly(db, "h1", oldTs);
		await insertHourly(db, "h1", recentTs);
		await insertEvent(db, "h1", oldTs);
		await insertEvent(db, "h1", recentTs);

		await new D1AggregationRepository(db).purgeOldData(now, 7);

		const raw = await db.prepare("SELECT ts FROM metrics_raw").all<{ ts: number }>();
		expect(raw.results).toHaveLength(1);
		expect(raw.results[0].ts).toBe(recentTs);

		const hourly = await db
			.prepare("SELECT hour_ts FROM metrics_hourly")
			.all<{ hour_ts: number }>();
		expect(hourly.results).toHaveLength(1);
		expect(hourly.results[0].hour_ts).toBe(recentTs);

		const events = await db.prepare("SELECT created_at FROM events").all<{ created_at: number }>();
		expect(events.results).toHaveLength(1);
		expect(events.results[0].created_at).toBe(recentTs);
	});

	test("retention_days=1: removes data older than 1 day", async () => {
		const now = 1700000000;
		await insertHost(db, "h1", now);

		const oldTs = now - 2 * 86400; // 2 days ago
		const recentTs = now - 3600; // 1 hour ago

		await insertRawMetrics(db, "h1", oldTs);
		await insertRawMetrics(db, "h1", recentTs);
		await insertEvent(db, "h1", oldTs);
		await insertEvent(db, "h1", recentTs);

		await new D1AggregationRepository(db).purgeOldData(now, 1);

		const raw = await db.prepare("SELECT ts FROM metrics_raw").all<{ ts: number }>();
		expect(raw.results).toHaveLength(1);
		expect(raw.results[0].ts).toBe(recentTs);

		const events = await db.prepare("SELECT created_at FROM events").all<{ created_at: number }>();
		expect(events.results).toHaveLength(1);
		expect(events.results[0].created_at).toBe(recentTs);
	});

	test("retention_days=30: removes hourly older than 30d and raw older than 26h", async () => {
		const now = 1700000000;
		await insertHost(db, "h1", now);

		const oldHourlyTs = now - 31 * 86400; // 31 days ago
		const recentHourlyTs = now - 10 * 86400; // 10 days ago
		const oldRawTs = now - 27 * 3600; // 27 hours ago (> 26h cap)
		const recentRawTs = now - 12 * 3600; // 12 hours ago (within 26h cap)

		await insertRawMetrics(db, "h1", oldRawTs);
		await insertRawMetrics(db, "h1", recentRawTs);
		await insertHourly(db, "h1", oldHourlyTs);
		await insertHourly(db, "h1", recentHourlyTs);

		await new D1AggregationRepository(db).purgeOldData(now, 30);

		const raw = await db.prepare("SELECT ts FROM metrics_raw").all<{ ts: number }>();
		expect(raw.results).toHaveLength(1);
		expect(raw.results[0].ts).toBe(recentRawTs);

		const hourly = await db
			.prepare("SELECT hour_ts FROM metrics_hourly")
			.all<{ hour_ts: number }>();
		expect(hourly.results).toHaveLength(1);
		expect(hourly.results[0].hour_ts).toBe(recentHourlyTs);
	});

	test("boundary: raw ts exactly at 26h cutoff is retained", async () => {
		const now = 1700000000;
		await insertHost(db, "h1", now);

		const exactCutoff = now - 26 * 3600; // exactly 26 hours ago
		await insertRawMetrics(db, "h1", exactCutoff);

		await new D1AggregationRepository(db).purgeOldData(now, 7);

		// ts == cutoff should NOT be deleted (DELETE WHERE ts < cutoff)
		const raw = await db.prepare("SELECT ts FROM metrics_raw").all<{ ts: number }>();
		expect(raw.results).toHaveLength(1);
		expect(raw.results[0].ts).toBe(exactCutoff);
	});

	test("boundary: raw ts one second before 26h cutoff is deleted", async () => {
		const now = 1700000000;
		await insertHost(db, "h1", now);

		const justBefore = now - 26 * 3600 - 1; // 1 second before 26h cutoff
		await insertRawMetrics(db, "h1", justBefore);

		await new D1AggregationRepository(db).purgeOldData(now, 7);

		const raw = await db.prepare("SELECT ts FROM metrics_raw").all<{ ts: number }>();
		expect(raw.results).toHaveLength(0);
	});
});

describe("runScheduledMaintenance", () => {
	let db: D1Database;

	beforeEach(() => {
		db = createMockD1();
	});

	test("uses default retention_days=7 from settings table", async () => {
		const now = 1700000000;
		await insertHost(db, "h1", now);

		const oldTs = now - 8 * 86400;
		const recentTs = now - 1 * 86400;
		await insertRawMetrics(db, "h1", oldTs);
		await insertRawMetrics(db, "h1", recentTs);

		await new D1AggregationRepository(db).runScheduledMaintenance(now);

		const raw = await db.prepare("SELECT ts FROM metrics_raw").all<{ ts: number }>();
		expect(raw.results).toHaveLength(1);
		expect(raw.results[0].ts).toBe(recentTs);
	});

	test("reads updated retention_days from settings", async () => {
		const now = 1700000000;
		await insertHost(db, "h1", now);

		// Change setting to 1 day
		await db.prepare("UPDATE settings SET value = '1' WHERE key = 'retention_days'").run();

		const oldTs = now - 2 * 86400; // 2 days ago
		const recentTs = now - 3600; // 1 hour ago
		await insertRawMetrics(db, "h1", oldTs);
		await insertRawMetrics(db, "h1", recentTs);

		await new D1AggregationRepository(db).runScheduledMaintenance(now);

		const raw = await db.prepare("SELECT ts FROM metrics_raw").all<{ ts: number }>();
		expect(raw.results).toHaveLength(1);
		expect(raw.results[0].ts).toBe(recentTs);
	});

	test("falls back to 7 on bad settings value", async () => {
		const now = 1700000000;
		await insertHost(db, "h1", now);

		await db.prepare("UPDATE settings SET value = 'garbage' WHERE key = 'retention_days'").run();

		const oldTs = now - 8 * 86400;
		const recentTs = now - 1 * 86400;
		await insertRawMetrics(db, "h1", oldTs);
		await insertRawMetrics(db, "h1", recentTs);

		await new D1AggregationRepository(db).runScheduledMaintenance(now);

		const raw = await db.prepare("SELECT ts FROM metrics_raw").all<{ ts: number }>();
		expect(raw.results).toHaveLength(1);
		expect(raw.results[0].ts).toBe(recentTs);
	});
});
