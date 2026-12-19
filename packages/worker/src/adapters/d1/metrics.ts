// D1-backed MetricsRepository. Writes slim scalar rows into `metrics_raw`
// and mirrors latest overview/disk/process fields onto `hosts` in a single batch.

import type { MetricsPayload } from "@bat/shared";

import { sanitizeDisks, summarizeDiskIo, summarizeNetwork } from "../../lib/json-helpers.js";
import type { MetricsHourlyRow, MetricsRawRow, MetricsRepository } from "../../repos/types.js";

function buildInsertMetricsRawStatement(
	db: D1Database,
	hostId: string,
	payload: MetricsPayload,
	net: ReturnType<typeof summarizeNetwork>,
	diskIo: ReturnType<typeof summarizeDiskIo>,
): D1PreparedStatement {
	return db
		.prepare(
			`INSERT OR IGNORE INTO metrics_raw
  (host_id, ts, cpu_load1, cpu_load5, cpu_load15, cpu_usage_pct, cpu_iowait, cpu_steal, cpu_count,
   mem_total, mem_available, mem_used_pct, swap_total, swap_used, swap_used_pct,
   net_rx_bytes, net_tx_bytes, net_rx_errors, net_tx_errors,
   uptime_seconds,
   psi_cpu_some_avg60, psi_mem_some_avg60, psi_io_some_avg60,
   disk_read_iops, disk_write_iops, disk_io_util_pct,
   tcp_established, tcp_time_wait, tcp_orphan)
VALUES (${new Array(29).fill("?").join(", ")})`,
		)
		.bind(
			hostId,
			payload.timestamp,
			payload.cpu.load1,
			payload.cpu.load5,
			payload.cpu.load15,
			payload.cpu.usage_pct,
			payload.cpu.iowait_pct,
			payload.cpu.steal_pct,
			payload.cpu.count,
			payload.mem.total_bytes,
			payload.mem.available_bytes,
			payload.mem.used_pct,
			payload.swap.total_bytes,
			payload.swap.used_bytes,
			payload.swap.used_pct,
			net.rxBytes,
			net.txBytes,
			net.rxErrors,
			net.txErrors,
			payload.uptime_seconds,
			payload.psi?.cpu_some_avg60 ?? null,
			payload.psi?.mem_some_avg60 ?? null,
			payload.psi?.io_some_avg60 ?? null,
			diskIo.readIops,
			diskIo.writeIops,
			diskIo.ioUtilPct,
			payload.tcp?.established ?? null,
			payload.tcp?.time_wait ?? null,
			payload.tcp?.orphan ?? null,
		);
}

const RAW_SELECT_SQL = `SELECT ts, cpu_usage_pct, cpu_iowait, cpu_steal, cpu_load1, cpu_load5, cpu_load15,
       cpu_count, mem_total, mem_available, mem_used_pct,
       swap_total, swap_used, swap_used_pct,
       net_rx_bytes as net_rx_bytes_avg, NULL as net_rx_bytes_max,
       net_tx_bytes as net_tx_bytes_avg, NULL as net_tx_bytes_max,
       net_rx_errors, net_tx_errors,
       uptime_seconds,
       psi_cpu_some_avg60, psi_mem_some_avg60, psi_io_some_avg60,
       disk_read_iops, disk_write_iops, disk_io_util_pct,
       tcp_established, tcp_time_wait, tcp_orphan
     FROM metrics_raw
     WHERE host_id = ? AND ts >= ? AND ts <= ?
     ORDER BY ts ASC`;

const HOURLY_SELECT_SQL = `SELECT hour_ts as ts, cpu_usage_avg as cpu_usage_pct, cpu_iowait_avg as cpu_iowait,
         cpu_steal_avg as cpu_steal, cpu_load1_avg as cpu_load1, cpu_load5_avg as cpu_load5,
         cpu_load15_avg as cpu_load15, NULL as cpu_count,
         mem_total, mem_available_min as mem_available, mem_used_pct_avg as mem_used_pct,
         swap_total, swap_used_max as swap_used, swap_used_pct_avg as swap_used_pct,
         net_rx_bytes_avg, net_rx_bytes_max, net_tx_bytes_avg, net_tx_bytes_max,
         net_rx_errors, net_tx_errors,
         uptime_min as uptime_seconds, sample_count,
         psi_cpu_some_avg60_avg as psi_cpu_some_avg60,
         psi_mem_some_avg60_avg as psi_mem_some_avg60,
         psi_io_some_avg60_avg as psi_io_some_avg60,
         disk_read_iops_avg as disk_read_iops,
         disk_write_iops_avg as disk_write_iops,
         disk_io_util_pct_avg as disk_io_util_pct,
         tcp_established_avg as tcp_established,
         tcp_time_wait_avg as tcp_time_wait,
         tcp_orphan_avg as tcp_orphan
       FROM metrics_hourly
       WHERE host_id = ? AND hour_ts >= ? AND hour_ts <= ?
       ORDER BY hour_ts ASC`;

const HOST_UPSERT_FIRST_SEEN_SQL = `INSERT INTO hosts (
  host_id, hostname, last_seen,
  top_processes_json, top_processes_ts,
  latest_disk_json, latest_uptime_seconds,
  latest_cpu_usage_pct, latest_mem_used_pct,
  latest_cpu_load1, latest_swap_used_pct,
  latest_net_rx_bytes, latest_net_tx_bytes
)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(host_id) DO UPDATE SET
  last_seen = excluded.last_seen,
  top_processes_json = COALESCE(excluded.top_processes_json, hosts.top_processes_json),
  top_processes_ts = COALESCE(excluded.top_processes_ts, hosts.top_processes_ts),
  latest_disk_json = excluded.latest_disk_json,
  latest_uptime_seconds = excluded.latest_uptime_seconds,
  latest_cpu_usage_pct = excluded.latest_cpu_usage_pct,
  latest_mem_used_pct = excluded.latest_mem_used_pct,
  latest_cpu_load1 = excluded.latest_cpu_load1,
  latest_swap_used_pct = excluded.latest_swap_used_pct,
  latest_net_rx_bytes = excluded.latest_net_rx_bytes,
  latest_net_tx_bytes = excluded.latest_net_tx_bytes`;

const HOST_TOUCH_LAST_SEEN_SQL = `UPDATE hosts
SET last_seen = ?,
    top_processes_json = COALESCE(?, top_processes_json),
    top_processes_ts = COALESCE(?, top_processes_ts),
    latest_disk_json = ?,
    latest_uptime_seconds = ?,
    latest_cpu_usage_pct = ?,
    latest_mem_used_pct = ?,
    latest_cpu_load1 = ?,
    latest_swap_used_pct = ?,
    latest_net_rx_bytes = ?,
    latest_net_tx_bytes = ?
WHERE host_id = ?`;

export class D1MetricsRepository implements MetricsRepository {
	private readonly db: D1Database;

	constructor(db: D1Database) {
		this.db = db;
	}

	async queryRaw(hostId: string, from: number, to: number): Promise<MetricsRawRow[]> {
		const result = await this.db
			.prepare(RAW_SELECT_SQL)
			.bind(hostId, from, to)
			.all<MetricsRawRow>();
		return result.results;
	}

	async queryHourly(hostId: string, from: number, to: number): Promise<MetricsHourlyRow[]> {
		const result = await this.db
			.prepare(HOURLY_SELECT_SQL)
			.bind(hostId, from, to)
			.all<MetricsHourlyRow>();
		return result.results;
	}

	async insertRawWithHostUpsert(
		hostId: string,
		hostname: string,
		payload: MetricsPayload,
		nowSeconds: number,
		mode: "first-seen" | "existing",
	): Promise<{ inserted: boolean }> {
		const net = summarizeNetwork(payload.net);
		const diskIo = summarizeDiskIo(payload.disk_io);
		const metricsStmt = buildInsertMetricsRawStatement(this.db, hostId, payload, net, diskIo);
		const topProcessesJson = payload.top_processes ? JSON.stringify(payload.top_processes) : null;
		const topProcessesTs = topProcessesJson != null ? payload.timestamp : null;
		const latestDiskJson = JSON.stringify(sanitizeDisks(payload.disk));

		const hostStmt =
			mode === "first-seen"
				? this.db
						.prepare(HOST_UPSERT_FIRST_SEEN_SQL)
						.bind(
							hostId,
							hostname,
							nowSeconds,
							topProcessesJson,
							topProcessesTs,
							latestDiskJson,
							payload.uptime_seconds,
							payload.cpu.usage_pct,
							payload.mem.used_pct,
							payload.cpu.load1,
							payload.swap.used_pct,
							net.rxBytes,
							net.txBytes,
						)
				: this.db
						.prepare(HOST_TOUCH_LAST_SEEN_SQL)
						.bind(
							nowSeconds,
							topProcessesJson,
							topProcessesTs,
							latestDiskJson,
							payload.uptime_seconds,
							payload.cpu.usage_pct,
							payload.mem.used_pct,
							payload.cpu.load1,
							payload.swap.used_pct,
							net.rxBytes,
							net.txBytes,
							hostId,
						);

		const batchResults = await this.db.batch([hostStmt, metricsStmt]);
		const inserted = (batchResults[1]?.meta?.changes ?? 0) > 0;
		return { inserted };
	}
}
