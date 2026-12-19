// D1-backed AggregationRepository. Owns hourly-aggregation and retention-purge SQL.

import { RETENTION, type RetentionDays } from "@bat/shared";

import {
	aggregateDiskIo,
	aggregateNetwork,
	avg,
	avgNullable,
	max,
	min,
	type RawRow,
} from "../../domain/aggregation.js";
import type { AggregationRepository } from "../../repos/types.js";
import { D1SettingsRepository } from "./settings.js";
import { D1WorkstationsRepository } from "./workstations.js";

const RAW_COLUMNS_SELECT = `cpu_usage_pct, cpu_iowait, cpu_steal, cpu_load1, cpu_load5, cpu_load15,
       mem_total, mem_available, mem_used_pct,
       swap_total, swap_used, swap_used_pct,
       net_rx_bytes, net_tx_bytes, net_rx_errors, net_tx_errors,
       uptime_seconds,
       psi_cpu_some_avg60, psi_mem_some_avg60, psi_io_some_avg60,
       disk_read_iops, disk_write_iops, disk_io_util_pct,
       tcp_established, tcp_time_wait, tcp_orphan`;

const HOURLY_INSERT_SQL = `INSERT INTO metrics_hourly (
  host_id, hour_ts, sample_count,
  cpu_usage_avg, cpu_usage_max, cpu_iowait_avg, cpu_steal_avg,
  cpu_load1_avg, cpu_load5_avg, cpu_load15_avg,
  mem_total, mem_available_min, mem_used_pct_avg, mem_used_pct_max,
  swap_total, swap_used_max, swap_used_pct_avg, swap_used_pct_max,
  uptime_min,
  net_rx_bytes_avg, net_rx_bytes_max, net_tx_bytes_avg, net_tx_bytes_max,
  net_rx_errors, net_tx_errors,
  psi_cpu_some_avg60_avg, psi_mem_some_avg60_avg, psi_io_some_avg60_avg,
  disk_read_iops_avg, disk_write_iops_avg, disk_io_util_pct_avg, disk_io_util_pct_max,
  tcp_established_avg, tcp_time_wait_avg, tcp_orphan_avg
) VALUES (${new Array(35).fill("?").join(", ")})
ON CONFLICT(host_id, hour_ts) DO UPDATE SET
  sample_count = excluded.sample_count,
  cpu_usage_avg = excluded.cpu_usage_avg,
  cpu_usage_max = excluded.cpu_usage_max,
  cpu_iowait_avg = excluded.cpu_iowait_avg,
  cpu_steal_avg = excluded.cpu_steal_avg,
  cpu_load1_avg = excluded.cpu_load1_avg,
  cpu_load5_avg = excluded.cpu_load5_avg,
  cpu_load15_avg = excluded.cpu_load15_avg,
  mem_total = excluded.mem_total,
  mem_available_min = excluded.mem_available_min,
  mem_used_pct_avg = excluded.mem_used_pct_avg,
  mem_used_pct_max = excluded.mem_used_pct_max,
  swap_total = excluded.swap_total,
  swap_used_max = excluded.swap_used_max,
  swap_used_pct_avg = excluded.swap_used_pct_avg,
  swap_used_pct_max = excluded.swap_used_pct_max,
  uptime_min = excluded.uptime_min,
  net_rx_bytes_avg = excluded.net_rx_bytes_avg,
  net_rx_bytes_max = excluded.net_rx_bytes_max,
  net_tx_bytes_avg = excluded.net_tx_bytes_avg,
  net_tx_bytes_max = excluded.net_tx_bytes_max,
  net_rx_errors = excluded.net_rx_errors,
  net_tx_errors = excluded.net_tx_errors,
  psi_cpu_some_avg60_avg = excluded.psi_cpu_some_avg60_avg,
  psi_mem_some_avg60_avg = excluded.psi_mem_some_avg60_avg,
  psi_io_some_avg60_avg = excluded.psi_io_some_avg60_avg,
  disk_read_iops_avg = excluded.disk_read_iops_avg,
  disk_write_iops_avg = excluded.disk_write_iops_avg,
  disk_io_util_pct_avg = excluded.disk_io_util_pct_avg,
  disk_io_util_pct_max = excluded.disk_io_util_pct_max,
  tcp_established_avg = excluded.tcp_established_avg,
  tcp_time_wait_avg = excluded.tcp_time_wait_avg,
  tcp_orphan_avg = excluded.tcp_orphan_avg`;

export class D1AggregationRepository implements AggregationRepository {
	private readonly db: D1Database;

	constructor(db: D1Database) {
		this.db = db;
	}

	async aggregateHour(hourTs: number): Promise<void> {
		const hourEnd = hourTs + 3600;

		const hostsResult = await this.db
			.prepare(
				`SELECT h.host_id FROM hosts h
WHERE h.is_active = 1 AND EXISTS (
  SELECT 1 FROM metrics_raw mr
  WHERE mr.host_id = h.host_id AND mr.ts >= ? AND mr.ts < ?
)`,
			)
			.bind(hourTs, hourEnd)
			.all<{ host_id: string }>();

		for (const { host_id } of hostsResult.results) {
			await this.aggregateHostHour(host_id, hourTs, hourEnd);
		}
	}

	private async aggregateHostHour(hostId: string, hourTs: number, hourEnd: number): Promise<void> {
		const rawResult = await this.db
			.prepare(
				`SELECT ${RAW_COLUMNS_SELECT}
     FROM metrics_raw
     WHERE host_id = ? AND ts >= ? AND ts < ?
     ORDER BY ts ASC`,
			)
			.bind(hostId, hourTs, hourEnd)
			.all<RawRow>();

		const rows = rawResult.results;
		if (rows.length === 0) {
			return;
		}

		const n = rows.length;
		const lastRow = rows[rows.length - 1] as RawRow;
		const netAgg = aggregateNetwork(rows);
		const diskIoAgg = aggregateDiskIo(rows);

		await this.db
			.prepare(HOURLY_INSERT_SQL)
			.bind(
				hostId,
				hourTs,
				n,
				avg(rows.map((r) => r.cpu_usage_pct)),
				max(rows.map((r) => r.cpu_usage_pct)),
				avg(rows.map((r) => r.cpu_iowait)),
				avg(rows.map((r) => r.cpu_steal)),
				avg(rows.map((r) => r.cpu_load1)),
				avg(rows.map((r) => r.cpu_load5)),
				avg(rows.map((r) => r.cpu_load15)),
				lastRow.mem_total,
				min(rows.map((r) => r.mem_available)),
				avg(rows.map((r) => r.mem_used_pct)),
				max(rows.map((r) => r.mem_used_pct)),
				lastRow.swap_total,
				max(rows.map((r) => r.swap_used)),
				avg(rows.map((r) => r.swap_used_pct)),
				max(rows.map((r) => r.swap_used_pct)),
				min(rows.map((r) => r.uptime_seconds)),
				netAgg.rxBytesAvg,
				netAgg.rxBytesMax,
				netAgg.txBytesAvg,
				netAgg.txBytesMax,
				netAgg.rxErrors,
				netAgg.txErrors,
				avgNullable(rows.map((r) => r.psi_cpu_some_avg60)),
				avgNullable(rows.map((r) => r.psi_mem_some_avg60)),
				avgNullable(rows.map((r) => r.psi_io_some_avg60)),
				diskIoAgg.readIopsAvg,
				diskIoAgg.writeIopsAvg,
				diskIoAgg.ioUtilPctAvg,
				diskIoAgg.ioUtilPctMax,
				avgNullable(rows.map((r) => r.tcp_established)),
				avgNullable(rows.map((r) => r.tcp_time_wait)),
				avgNullable(rows.map((r) => r.tcp_orphan)),
			)
			.run();
	}

	async purgeOldData(nowSeconds: number, retentionDays: RetentionDays): Promise<void> {
		const cutoff = nowSeconds - retentionDays * 86400;
		const rawCutoff = nowSeconds - Math.min(retentionDays * 86400, RETENTION.RAW_HOURS * 3600);
		await this.db
			.prepare("DELETE FROM metrics_raw WHERE host_id IN (SELECT host_id FROM hosts) AND ts < ?")
			.bind(rawCutoff)
			.run();
		await this.db
			.prepare(
				"DELETE FROM metrics_hourly WHERE host_id IN (SELECT host_id FROM hosts) AND hour_ts < ?",
			)
			.bind(cutoff)
			.run();
		await this.db
			.prepare("DELETE FROM events WHERE host_id IN (SELECT host_id FROM hosts) AND created_at < ?")
			.bind(cutoff)
			.run();
	}

	async runScheduledMaintenance(nowSeconds: number): Promise<void> {
		const retentionDays = await new D1SettingsRepository(this.db).getRetentionDays();
		await this.purgeOldData(nowSeconds, retentionDays);
		await new D1WorkstationsRepository(this.db).purgeOlderThan(
			nowSeconds - retentionDays * 86_400,
			nowSeconds,
		);
	}
}
