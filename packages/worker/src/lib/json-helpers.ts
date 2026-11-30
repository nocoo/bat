import type { DiskIoMetric, DiskMetric, NetMetric } from "@bat/shared";

/**
 * Parse a JSON string defensively. Returns `null` on empty input or invalid
 * JSON instead of throwing.
 */
export function safeParse<T>(json: string | null): T | null {
	if (!json) {
		return null;
	}
	try {
		return JSON.parse(json) as T;
	} catch {
		return null;
	}
}

interface DiskJsonEntry {
	mount: string;
	used_pct: number;
	total_bytes?: number;
}

function parseDiskEntries(diskJson: string | null): DiskJsonEntry[] | null {
	const parsed = safeParse<unknown>(diskJson);
	if (!Array.isArray(parsed)) {
		return null;
	}
	return parsed as DiskJsonEntry[];
}

export function extractRootDiskPct(diskJson: string | null): number | null {
	const disks = parseDiskEntries(diskJson);
	if (!disks) {
		return null;
	}
	const root = disks.find((d) => d.mount === "/");
	return root?.used_pct ?? null;
}

export function extractRootDiskTotalBytes(diskJson: string | null): number | null {
	const disks = parseDiskEntries(diskJson);
	if (!disks) {
		return null;
	}
	const root = disks.find((d) => d.mount === "/");
	return root?.total_bytes ?? null;
}

export function isVirtualNetInterface(iface: string): boolean {
	return (
		iface === "lo" || iface === "docker0" || iface.startsWith("br-") || iface.startsWith("veth")
	);
}

export function isDockerOverlayMount(disk: Pick<DiskMetric, "mount" | "fs_type">): boolean {
	if (disk.fs_type === "overlay") {
		return true;
	}
	return (
		disk.mount.includes("/docker/rootfs/overlayfs/") || disk.mount.includes("/docker/overlay2/")
	);
}

/**
 * Filter Docker overlay mounts and deduplicate bind mounts pointing to the same
 * filesystem so `hosts.latest_disk_json` stays compact even for older probes.
 */
export function sanitizeDisks(disks: DiskMetric[]): DiskMetric[] {
	const kept = disks.filter((d) => !isDockerOverlayMount(d));
	const byKey = new Map<string, DiskMetric>();
	for (const disk of kept) {
		const device = disk.device?.trim();
		const key = device ? `device:${device}` : `size:${disk.total_bytes}:${disk.inodes_total ?? -1}`;
		const prev = byKey.get(key);
		if (!prev || disk.mount.length < prev.mount.length) {
			byKey.set(key, disk);
		}
	}
	return [...byKey.values()].sort((a, b) => a.mount.localeCompare(b.mount));
}

export interface NetScalarSummary {
	rxBytes: number;
	txBytes: number;
	rxErrors: number;
	txErrors: number;
}

/**
 * Aggregate non-virtual network interface rates/errors into scalar totals.
 * Handles both current wire fields (`iface`, `rx_bytes_rate`) and legacy test
 * payloads (`interface`, `rx_bytes`).
 */
export function summarizeNetwork(net: NetMetric[]): NetScalarSummary {
	let rxBytes = 0;
	let txBytes = 0;
	let rxErrors = 0;
	let txErrors = 0;
	for (const entry of net) {
		const raw = entry as unknown as Record<string, unknown>;
		const iface =
			typeof entry.iface === "string"
				? entry.iface
				: typeof raw.interface === "string"
					? raw.interface
					: "";
		if (isVirtualNetInterface(iface)) {
			continue;
		}
		const rx =
			typeof entry.rx_bytes_rate === "number"
				? entry.rx_bytes_rate
				: typeof raw.rx_bytes === "number"
					? raw.rx_bytes
					: 0;
		const tx =
			typeof entry.tx_bytes_rate === "number"
				? entry.tx_bytes_rate
				: typeof raw.tx_bytes === "number"
					? raw.tx_bytes
					: 0;
		rxBytes += rx;
		txBytes += tx;
		rxErrors += entry.rx_errors ?? 0;
		txErrors += entry.tx_errors ?? 0;
	}
	return { rxBytes, txBytes, rxErrors, txErrors };
}

export interface DiskIoScalarSummary {
	readIops: number | null;
	writeIops: number | null;
	ioUtilPct: number | null;
}

export function summarizeDiskIo(diskIo: DiskIoMetric[] | undefined): DiskIoScalarSummary {
	if (!diskIo || diskIo.length === 0) {
		return { readIops: null, writeIops: null, ioUtilPct: null };
	}
	let readIops = 0;
	let writeIops = 0;
	let ioUtilPct = 0;
	for (const entry of diskIo) {
		readIops += entry.read_iops ?? 0;
		writeIops += entry.write_iops ?? 0;
		ioUtilPct = Math.max(ioUtilPct, entry.io_util_pct ?? 0);
	}
	return { readIops, writeIops, ioUtilPct };
}
