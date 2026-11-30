// Data transformation functions for charts
// Pure functions: MetricsDataPoint[] → chart-ready data
import type { MetricsDataPoint } from "@bat/shared";

// --- CPU Chart ---
export interface CpuChartPoint {
	ts: number;
	usage: number;
	iowait: number;
	steal: number;
}

export function transformCpuData(data: MetricsDataPoint[]): CpuChartPoint[] {
	return data.map((d) => ({
		ts: d.ts,
		usage: d.cpu_usage_pct ?? 0,
		iowait: d.cpu_iowait ?? 0,
		steal: d.cpu_steal ?? 0,
	}));
}

// --- Memory Chart ---
export interface MemChartPoint {
	ts: number;
	used_pct: number;
}

export function transformMemData(data: MetricsDataPoint[]): MemChartPoint[] {
	return data.map((d) => ({
		ts: d.ts,
		used_pct: d.mem_used_pct ?? 0,
	}));
}

// --- Network Chart ---
export interface NetChartPoint {
	ts: number;
	rx_rate: number;
	tx_rate: number;
}

export function transformNetData(data: MetricsDataPoint[]): NetChartPoint[] {
	return data.map((d) => ({
		ts: d.ts,
		rx_rate: d.net_rx_bytes_avg ?? 0,
		tx_rate: d.net_tx_bytes_avg ?? 0,
	}));
}

// --- Disk Usage ---
export interface DiskBarEntry {
	key: string;
	mounts: string[];
	device?: string;
	fs_type?: string;
	used_pct: number;
	total_bytes: number;
	avail_bytes: number;
}

interface DiskJsonEntry {
	mount: string;
	device?: string;
	fs_type?: string;
	used_pct: number;
	total_bytes: number;
	avail_bytes?: number;
	available_bytes?: number;
}

/**
 * Parse a serialized latest-disk snapshot (`hosts.latest_disk_json`) and group
 * mounts that identify the same filesystem.
 */
export function transformDiskData(diskJson: string | null | undefined): DiskBarEntry[] {
	if (!diskJson) {
		return [];
	}

	try {
		const entries = JSON.parse(diskJson) as DiskJsonEntry[];
		const normalized = entries
			.map((entry) => ({
				mount: entry.mount,
				device: entry.device?.trim() || undefined,
				fs_type: entry.fs_type?.trim() || undefined,
				used_pct: entry.used_pct ?? 0,
				total_bytes: entry.total_bytes ?? 0,
				avail_bytes: entry.avail_bytes ?? entry.available_bytes ?? 0,
			}))
			.sort((a, b) => a.mount.localeCompare(b.mount));

		const groups = new Map<string, DiskBarEntry>();

		for (const entry of normalized) {
			const key = entry.device
				? `device:${entry.device}`
				: `size:${entry.total_bytes}:${entry.avail_bytes}`;

			const existing = groups.get(key);
			if (existing) {
				if (!existing.mounts.includes(entry.mount)) {
					existing.mounts.push(entry.mount);
				}
				existing.mounts.sort((a, b) => a.localeCompare(b));
			} else {
				groups.set(key, {
					key,
					mounts: [entry.mount],
					device: entry.device,
					fs_type: entry.fs_type,
					used_pct: entry.used_pct,
					total_bytes: entry.total_bytes,
					avail_bytes: entry.avail_bytes,
				});
			}
		}

		return [...groups.values()].sort((a, b) => {
			const mountA = a.mounts[0] ?? "";
			const mountB = b.mounts[0] ?? "";
			return mountA.localeCompare(mountB);
		});
	} catch {
		return [];
	}
}

// --- Time Formatting ---

/** Threshold in seconds for switching from HH:MM to MM/DD HH:MM (7 days) */
const LONG_RANGE_THRESHOLD = 604800;

/** Format unix timestamp to HH:MM for chart axis labels */
export function formatTime(ts: number): string {
	const d = new Date(ts * 1000);
	return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
}

/** Format unix timestamp to MM/DD HH:MM for longer ranges */
export function formatDateTime(ts: number): string {
	const d = new Date(ts * 1000);
	const month = (d.getMonth() + 1).toString().padStart(2, "0");
	const day = d.getDate().toString().padStart(2, "0");
	const hours = d.getHours().toString().padStart(2, "0");
	const minutes = d.getMinutes().toString().padStart(2, "0");
	return `${month}/${day} ${hours}:${minutes}`;
}

/** Return the appropriate time formatter based on range duration */
export function getTimeFormatter(rangeSeconds: number): (ts: number) => string {
	return rangeSeconds >= LONG_RANGE_THRESHOLD ? formatDateTime : formatTime;
}

/** Format bytes/sec to human readable */
export function formatBytesRate(bytesPerSec: number): string {
	if (bytesPerSec < 1024) {
		return `${bytesPerSec.toFixed(0)} B/s`;
	}
	if (bytesPerSec < 1024 * 1024) {
		return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
	}
	if (bytesPerSec < 1024 * 1024 * 1024) {
		return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
	}
	return `${(bytesPerSec / (1024 * 1024 * 1024)).toFixed(1)} GB/s`;
}

/** Format bytes to human readable */
export function formatBytes(bytes: number): string {
	if (bytes < 1024) {
		return `${bytes} B`;
	}
	if (bytes < 1024 * 1024) {
		return `${(bytes / 1024).toFixed(1)} KB`;
	}
	if (bytes < 1024 * 1024 * 1024) {
		return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
	}
	if (bytes < 1024 * 1024 * 1024 * 1024) {
		return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
	}
	return `${(bytes / (1024 * 1024 * 1024 * 1024)).toFixed(1)} TB`;
}

// --- PSI Pressure Chart ---
export interface PsiChartPoint {
	ts: number;
	cpu: number;
	memory: number;
	io: number;
}

/** Transform PSI avg60 values for chart display. Returns empty if no PSI data present. */
export function transformPsiData(data: MetricsDataPoint[]): PsiChartPoint[] {
	const hasAny = data.some((d) => d.psi_cpu_some_avg60 != null);
	if (!hasAny) {
		return [];
	}

	return data.map((d) => ({
		ts: d.ts,
		cpu: d.psi_cpu_some_avg60 ?? 0,
		memory: d.psi_mem_some_avg60 ?? 0,
		io: d.psi_io_some_avg60 ?? 0,
	}));
}

// --- Disk I/O Chart ---
export interface DiskIoChartPoint {
	ts: number;
	read_iops: number;
	write_iops: number;
	io_util_pct: number;
}

export function transformDiskIoData(data: MetricsDataPoint[]): DiskIoChartPoint[] {
	const hasAny = data.some(
		(d) => d.disk_read_iops != null || d.disk_write_iops != null || d.disk_io_util_pct != null,
	);
	if (!hasAny) {
		return [];
	}

	return data.map((d) => ({
		ts: d.ts,
		read_iops: d.disk_read_iops ?? 0,
		write_iops: d.disk_write_iops ?? 0,
		io_util_pct: d.disk_io_util_pct ?? 0,
	}));
}

// --- TCP Chart ---
export interface TcpChartPoint {
	ts: number;
	established: number;
	time_wait: number;
	orphan: number;
}

/** Transform TCP connection state data. Returns empty if no TCP data present. */
export function transformTcpData(data: MetricsDataPoint[]): TcpChartPoint[] {
	const hasAny = data.some((d) => d.tcp_established != null);
	if (!hasAny) {
		return [];
	}

	return data.map((d) => ({
		ts: d.ts,
		established: d.tcp_established ?? 0,
		time_wait: d.tcp_time_wait ?? 0,
		orphan: d.tcp_orphan ?? 0,
	}));
}

// --- Top Processes Table ---
export interface TopProcessEntry {
	pid: number;
	name: string;
	cmd: string;
	state: string;
	ppid: number;
	user: string;
	cpu_pct: number | null;
	mem_rss: number;
	mem_pct: number;
	mem_virt: number;
	num_threads: number;
	uptime: number;
	majflt_rate: number | null;
	io_read_rate: number | null;
	io_write_rate: number | null;
	processor: number;
}

/**
 * Parse a serialized top-processes snapshot (the latest one stored on
 * `hosts.top_processes_json`). Returns [] for null, empty string, or
 * malformed JSON.
 */
export function transformTopProcessesData(json: string | null | undefined): TopProcessEntry[] {
	if (!json) {
		return [];
	}
	try {
		const raw = JSON.parse(json) as TopProcessEntry[];
		return raw.map((p) => ({
			pid: p.pid,
			name: p.name ?? "",
			cmd: p.cmd ?? "",
			state: p.state ?? "?",
			ppid: p.ppid ?? 0,
			user: p.user ?? "",
			cpu_pct: p.cpu_pct ?? null,
			mem_rss: p.mem_rss ?? 0,
			mem_pct: p.mem_pct ?? 0,
			mem_virt: p.mem_virt ?? 0,
			num_threads: p.num_threads ?? 0,
			uptime: p.uptime ?? 0,
			majflt_rate: p.majflt_rate ?? null,
			io_read_rate: p.io_read_rate ?? null,
			io_write_rate: p.io_write_rate ?? null,
			processor: p.processor ?? -1,
		}));
	} catch {
		return [];
	}
}

/** Format seconds into human-readable uptime (e.g. "2d 3h", "15m", "30s") */
export function formatUptime(seconds: number): string {
	if (seconds < 60) {
		return `${seconds}s`;
	}
	if (seconds < 3600) {
		return `${Math.floor(seconds / 60)}m`;
	}
	if (seconds < 86400) {
		const h = Math.floor(seconds / 3600);
		const m = Math.floor((seconds % 3600) / 60);
		return m > 0 ? `${h}h ${m}m` : `${h}h`;
	}
	const d = Math.floor(seconds / 86400);
	const h = Math.floor((seconds % 86400) / 3600);
	return h > 0 ? `${d}d ${h}h` : `${d}d`;
}
