import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import BetterSqlite3 from "better-sqlite3";

const MIGRATION = "0039_slim_storage.sql";
const migrationsDir = fileURLToPath(new URL("../../../migrations/", import.meta.url));

function databaseBeforeSlim(): BetterSqlite3.Database {
	const db = new BetterSqlite3(":memory:");
	for (const file of readdirSync(migrationsDir).sort()) {
		if (file >= MIGRATION) break;
		db.exec(readFileSync(join(migrationsDir, file), "utf8"));
	}
	return db;
}

describe("0039 slim storage migration", () => {
	test("succeeds cleanly on an empty database", () => {
		const db = databaseBeforeSlim();
		db.exec(readFileSync(join(migrationsDir, MIGRATION), "utf8"));

		expect(
			db.prepare("SELECT name FROM _migrations WHERE name = '0039_slim_storage'").get(),
		).toBeDefined();
		db.close();
	});

	test("backfills hosts latest snapshot, slims raw/hourly/tier2/workstations, and keeps triggers", () => {
		const db = databaseBeforeSlim();
		const now = 1_750_000_000;

		db.prepare(
			"INSERT INTO hosts(host_id, hostname, last_seen, is_active) VALUES (?, ?, ?, 1)",
		).run("host-1", "host-1", now);

		const oldTs = now - 30 * 3600;
		const recentTs = now - 60;
		const netJson = JSON.stringify([
			{ iface: "eth0", rx_bytes_rate: 1200, tx_bytes_rate: 800, rx_errors: 1, tx_errors: 2 },
			{ iface: "lo", rx_bytes_rate: 9999, tx_bytes_rate: 9999, rx_errors: 9, tx_errors: 9 },
			{ iface: "docker0", rx_bytes_rate: 5000, tx_bytes_rate: 5000, rx_errors: 0, tx_errors: 0 },
			{ iface: "br-abc", rx_bytes_rate: 4000, tx_bytes_rate: 4000, rx_errors: 0, tx_errors: 0 },
			{ iface: "veth123", rx_bytes_rate: 3000, tx_bytes_rate: 3000, rx_errors: 0, tx_errors: 0 },
		]);
		const diskJson = JSON.stringify([
			{ mount: "/", total_bytes: 100_000, avail_bytes: 40_000, used_pct: 60 },
		]);
		const diskIoJson = JSON.stringify([
			{ device: "sda", read_iops: 10, write_iops: 20, io_util_pct: 12.5 },
			{ device: "sdb", read_iops: 5, write_iops: 15, io_util_pct: 35.0 },
		]);

		for (const ts of [oldTs, recentTs]) {
			db.prepare(
				`INSERT INTO metrics_raw (
					host_id, ts, cpu_load1, cpu_load5, cpu_load15, cpu_usage_pct, cpu_iowait, cpu_steal, cpu_count,
					mem_total, mem_available, mem_used_pct, swap_total, swap_used, swap_used_pct,
					disk_json, net_json, uptime_seconds,
					psi_cpu_some_avg60, psi_mem_some_avg60, psi_io_some_avg60,
					disk_io_json, tcp_established, tcp_time_wait, tcp_orphan
				) VALUES (?, ?, 0.5, 0.4, 0.3, 25.5, 1.0, 0.2, 4, 8000, 4000, 50.0, 1000, 100, 10.0,
					?, ?, 86400, 1.5, 0.5, 2.5, ?, 42, 7, 1)`,
			).run("host-1", ts, diskJson, netJson, diskIoJson);
		}

		const hourlyDiskIo = JSON.stringify([
			{
				device: "sda",
				read_iops_avg: 10,
				write_iops_avg: 20,
				io_util_pct_avg: 10,
				io_util_pct_max: 25,
			},
			{
				device: "sdb",
				read_iops_avg: 5,
				write_iops_avg: 15,
				io_util_pct_avg: 30,
				io_util_pct_max: 50,
			},
		]);
		db.prepare(
			`INSERT INTO metrics_hourly (
				host_id, hour_ts, sample_count, cpu_usage_avg, cpu_usage_max,
				cpu_iowait_avg, cpu_steal_avg, cpu_load1_avg, cpu_load5_avg, cpu_load15_avg,
				mem_total, mem_available_min, mem_used_pct_avg, mem_used_pct_max,
				swap_total, swap_used_max, swap_used_pct_avg, swap_used_pct_max,
				uptime_min, disk_json, net_rx_bytes_avg, net_rx_bytes_max,
				net_tx_bytes_avg, net_tx_bytes_max, net_rx_errors, net_tx_errors,
				psi_cpu_some_avg60_avg, psi_mem_some_avg60_avg, psi_io_some_avg60_avg,
				disk_io_json, tcp_established_avg, tcp_time_wait_avg, tcp_orphan_avg
			) VALUES ('host-1', ?, 60, 20, 40, 1, 0, 0.5, 0.3, 0.2,
				8000, 3000, 50, 60, 1000, 200, 10, 20, 86000, ?, 1200, 2400, 800, 1600, 1, 2,
				1.5, 0.5, 2.5, ?, 42, 7, 1)`,
		).run(now - 3600, diskJson, hourlyDiskIo);

		db.prepare(
			`INSERT INTO tier2_snapshots (host_id, ts, ports_json, disk_deep_json) VALUES (?, ?, ?, ?)`,
		).run("host-1", now - 7200, '[{"port":22}]', '{"smart":true}');
		db.prepare(
			`INSERT INTO tier2_snapshots (host_id, ts, ports_json, disk_deep_json) VALUES (?, ?, ?, NULL)`,
		).run("host-1", now - 60, '[{"port":443}]');

		db.prepare(
			`INSERT INTO workstations (
				id, owner, installation_id, name, created_at, token_hash, token_prefix
			) VALUES ('ws-1', 'a@b.c', 'inst-1', 'Mac', ?, 'hash1', 'batw_1')`,
		).run(now - 1000);
		db.prepare(
			`INSERT INTO workstation_reports (
				workstation_id, report_id, body_hash, received_at, started_at, finished_at,
				cpu_usage_pct, mem_used_pct, mem_total_bytes, mem_available_bytes, uptime_seconds, payload
			) VALUES ('ws-1', 'rep-1', 'bh1', ?, ?, ?, 10.0, 50.0, 16000, 8000, 3600, '{"v":1}')`,
		).run(now - 498, now - 500, now - 499);
		db.prepare(
			`INSERT INTO workstation_reports (
				workstation_id, report_id, body_hash, received_at, started_at, finished_at,
				cpu_usage_pct, mem_used_pct, mem_total_bytes, mem_available_bytes, uptime_seconds, payload
			) VALUES ('ws-1', 'rep-2', 'bh2', ?, ?, ?, 12.0, 52.0, 16000, 7600, 4000, '{"v":2}')`,
		).run(now - 98, now - 100, now - 99);

		db.exec(readFileSync(join(migrationsDir, MIGRATION), "utf8"));

		const host = db.prepare("SELECT * FROM hosts WHERE host_id = 'host-1'").get() as Record<
			string,
			unknown
		>;
		expect(host.latest_disk_json).toBe(diskJson);
		expect(host.latest_uptime_seconds).toBe(86400);
		expect(host.latest_cpu_usage_pct).toBe(25.5);
		expect(host.latest_net_rx_bytes).toBe(1200);
		expect(host.latest_net_tx_bytes).toBe(800);

		const rawRows = db.prepare("SELECT * FROM metrics_raw").all() as Array<Record<string, unknown>>;
		expect(rawRows).toHaveLength(1);
		expect(rawRows[0].ts).toBe(recentTs);
		expect(rawRows[0].net_rx_bytes).toBe(1200);
		expect(rawRows[0].net_tx_bytes).toBe(800);
		expect(rawRows[0].net_rx_errors).toBe(1);
		expect(rawRows[0].net_tx_errors).toBe(2);
		expect(rawRows[0].disk_read_iops).toBe(15);
		expect(rawRows[0].disk_write_iops).toBe(35);
		expect(rawRows[0].disk_io_util_pct).toBe(35);

		const hourly = db.prepare("SELECT * FROM metrics_hourly").get() as Record<string, unknown>;
		expect(hourly.disk_read_iops_avg).toBe(15);
		expect(hourly.disk_write_iops_avg).toBe(35);
		expect(hourly.disk_io_util_pct_avg).toBe(30);
		expect(hourly.disk_io_util_pct_max).toBe(50);

		const tier2Rows = db.prepare("SELECT * FROM tier2_snapshots").all() as Array<
			Record<string, unknown>
		>;
		expect(tier2Rows).toHaveLength(1);
		expect(tier2Rows[0].ports_json).toBe('[{"port":443}]');
		expect(tier2Rows[0].disk_deep_json).toBe('{"smart":true}');

		const ws = db.prepare("SELECT * FROM workstations WHERE id = 'ws-1'").get() as Record<
			string,
			unknown
		>;
		expect(ws.latest_payload).toBe('{"v":2}');
		expect(ws.latest_report_id).toBe("rep-2");
		expect(ws.latest_report_received_at).toBe(now - 98);
		expect(ws.latest_report_finished_at).toBe(now - 99);

		const reportCols = (
			db.prepare("PRAGMA table_info(workstation_reports)").all() as Array<{ name: string }>
		).map((c) => c.name);
		expect(reportCols).not.toContain("payload");

		db.prepare("INSERT INTO deleted_hosts(host_id, deleted_at) VALUES ('dead-host', ?)").run(now);
		expect(() =>
			db.prepare("INSERT INTO metrics_raw(host_id, ts) VALUES ('dead-host', ?)").run(now),
		).toThrow("host_deleted");
		expect(() =>
			db.prepare("INSERT INTO tier2_snapshots(host_id, ts) VALUES ('dead-host', ?)").run(now),
		).toThrow("host_deleted");

		db.close();
	});
});
