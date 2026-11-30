// Pure aggregation helpers used by the hourly metrics aggregator. No I/O —
// all functions take in-memory scalar raw rows and return aggregated values.

export function avg(values: number[]): number {
	if (values.length === 0) {
		return 0;
	}
	return values.reduce((a, b) => a + b, 0) / values.length;
}

export function max(values: number[]): number {
	if (values.length === 0) {
		return 0;
	}
	return Math.max(...values);
}

export function min(values: number[]): number {
	if (values.length === 0) {
		return 0;
	}
	return Math.min(...values);
}

export function avgNullable(values: (number | null)[]): number | null {
	const valid = values.filter((v): v is number => v != null);
	if (valid.length === 0) {
		return null;
	}
	return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export function maxNullable(values: (number | null)[]): number | null {
	const valid = values.filter((v): v is number => v != null);
	if (valid.length === 0) {
		return null;
	}
	return Math.max(...valid);
}

export function sumNullable(values: (number | null)[]): number | null {
	const valid = values.filter((v): v is number => v != null);
	if (valid.length === 0) {
		return null;
	}
	return valid.reduce((a, b) => a + b, 0);
}

/** Subset of slimmed metrics_raw row used by the hourly aggregator. */
export interface RawRow {
	cpu_usage_pct: number;
	cpu_iowait: number;
	cpu_steal: number;
	cpu_load1: number;
	cpu_load5: number;
	cpu_load15: number;
	mem_total: number;
	mem_available: number;
	mem_used_pct: number;
	swap_total: number;
	swap_used: number;
	swap_used_pct: number;
	net_rx_bytes: number | null;
	net_tx_bytes: number | null;
	net_rx_errors: number | null;
	net_tx_errors: number | null;
	uptime_seconds: number;
	psi_cpu_some_avg60: number | null;
	psi_mem_some_avg60: number | null;
	psi_io_some_avg60: number | null;
	disk_read_iops: number | null;
	disk_write_iops: number | null;
	disk_io_util_pct: number | null;
	tcp_established: number | null;
	tcp_time_wait: number | null;
	tcp_orphan: number | null;
}

export interface NetAggResult {
	rxBytesAvg: number;
	rxBytesMax: number;
	txBytesAvg: number;
	txBytesMax: number;
	rxErrors: number;
	txErrors: number;
}

export function aggregateNetwork(rows: RawRow[]): NetAggResult {
	const rxTotals = rows.map((r) => r.net_rx_bytes ?? 0);
	const txTotals = rows.map((r) => r.net_tx_bytes ?? 0);
	let rxErrors = 0;
	let txErrors = 0;
	for (const row of rows) {
		rxErrors += row.net_rx_errors ?? 0;
		txErrors += row.net_tx_errors ?? 0;
	}
	return {
		rxBytesAvg: avg(rxTotals),
		rxBytesMax: max(rxTotals),
		txBytesAvg: avg(txTotals),
		txBytesMax: max(txTotals),
		rxErrors,
		txErrors,
	};
}

export interface DiskIoAggResult {
	readIopsAvg: number | null;
	writeIopsAvg: number | null;
	ioUtilPctAvg: number | null;
	ioUtilPctMax: number | null;
}

export function aggregateDiskIo(rows: RawRow[]): DiskIoAggResult {
	return {
		readIopsAvg: avgNullable(rows.map((r) => r.disk_read_iops)),
		writeIopsAvg: avgNullable(rows.map((r) => r.disk_write_iops)),
		ioUtilPctAvg: avgNullable(rows.map((r) => r.disk_io_util_pct)),
		ioUtilPctMax: maxNullable(rows.map((r) => r.disk_io_util_pct)),
	};
}
