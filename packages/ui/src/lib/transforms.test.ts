import { describe, expect, test } from "bun:test";

import type { MetricsDataPoint } from "@bat/shared";

import {
	formatBytes,
	formatBytesRate,
	formatDateTime,
	formatTime,
	formatUptime,
	getTimeFormatter,
	transformCpuData,
	transformDiskData,
	transformDiskIoData,
	transformMemData,
	transformNetData,
	transformPsiData,
	transformTcpData,
	transformTopProcessesData,
} from "./transforms";

const dp = (overrides: Partial<MetricsDataPoint>): MetricsDataPoint =>
	({ ts: 1, ...overrides }) as MetricsDataPoint;

describe("transformCpuData", () => {
	test("maps fields and defaults nullish to 0", () => {
		const out = transformCpuData([
			dp({ ts: 10, cpu_usage_pct: 12.5, cpu_iowait: 1, cpu_steal: 0.2 }),
			dp({ ts: 20 }),
		]);
		expect(out).toEqual([
			{ ts: 10, usage: 12.5, iowait: 1, steal: 0.2 },
			{ ts: 20, usage: 0, iowait: 0, steal: 0 },
		]);
	});
});

describe("transformMemData", () => {
	test("maps mem_used_pct, defaults to 0", () => {
		expect(transformMemData([dp({ ts: 5, mem_used_pct: 42 }), dp({ ts: 6 })])).toEqual([
			{ ts: 5, used_pct: 42 },
			{ ts: 6, used_pct: 0 },
		]);
	});
});

describe("transformNetData", () => {
	test("maps scalar averages and defaults nullish to 0", () => {
		const out = transformNetData([
			dp({ ts: 1, net_rx_bytes_avg: 100, net_tx_bytes_avg: 50 }),
			dp({ ts: 2 }),
		]);
		expect(out).toEqual([
			{ ts: 1, rx_rate: 100, tx_rate: 50 },
			{ ts: 2, rx_rate: 0, tx_rate: 0 },
		]);
	});
});

describe("transformDiskData", () => {
	test("parses latest_disk_json and groups same-device mounts", () => {
		const json = JSON.stringify([
			{
				mount: "/mnt/data-01",
				device: "/dev/vda1",
				fs_type: "ext4",
				used_pct: 80,
				total_bytes: 1000,
				avail_bytes: 200,
			},
			{
				mount: "/",
				device: "/dev/vda1",
				fs_type: "ext4",
				used_pct: 80,
				total_bytes: 1000,
				avail_bytes: 200,
			},
			{
				mount: "/home",
				device: "/dev/vda1",
				fs_type: "ext4",
				used_pct: 80,
				total_bytes: 1000,
				avail_bytes: 200,
			},
		]);
		expect(transformDiskData(json)).toEqual([
			{
				key: "device:/dev/vda1",
				mounts: ["/", "/home", "/mnt/data-01"],
				device: "/dev/vda1",
				fs_type: "ext4",
				used_pct: 80,
				total_bytes: 1000,
				avail_bytes: 200,
			},
		]);
	});

	test("keeps different devices separate even with identical sizes", () => {
		const json = JSON.stringify([
			{ mount: "/data", device: "/dev/vdb1", used_pct: 60, total_bytes: 1000, avail_bytes: 400 },
			{ mount: "/", device: "/dev/vda1", used_pct: 40, total_bytes: 1000, avail_bytes: 600 },
		]);
		expect(transformDiskData(json).map((disk) => disk.mounts)).toEqual([["/"], ["/data"]]);
	});

	test("falls back to unambiguous size pairs for legacy data", () => {
		const json = JSON.stringify([
			{ mount: "/", used_pct: 40, total_bytes: 1000, avail_bytes: 600 },
			{ mount: "/data", used_pct: 60, total_bytes: 2000, avail_bytes: 800 },
		]);
		expect(transformDiskData(json).map((disk) => disk.mounts)).toEqual([["/"], ["/data"]]);
	});

	test("merges legacy mounts that share the same size pair", () => {
		const json = JSON.stringify([
			{ mount: "/mnt/data-01", used_pct: 50, total_bytes: 1000, avail_bytes: 500 },
			{ mount: "/", used_pct: 50, total_bytes: 1000, avail_bytes: 500 },
			{ mount: "/home", used_pct: 50, total_bytes: 1000, avail_bytes: 500 },
		]);
		expect(transformDiskData(json).map((disk) => disk.mounts)).toEqual([
			["/", "/home", "/mnt/data-01"],
		]);
	});

	test("returns [] on null, empty, or invalid disk JSON", () => {
		expect(transformDiskData(null)).toEqual([]);
		expect(transformDiskData(undefined)).toEqual([]);
		expect(transformDiskData("")).toEqual([]);
		expect(transformDiskData("{")).toEqual([]);
	});
});

describe("formatTime / formatDateTime / getTimeFormatter", () => {
	const ts = Math.floor(new Date(2025, 5, 7, 9, 5).getTime() / 1000);

	test("formatTime is HH:MM zero-padded", () => {
		expect(formatTime(ts)).toBe("09:05");
	});

	test("formatDateTime is MM/DD HH:MM zero-padded", () => {
		expect(formatDateTime(ts)).toBe("06/07 09:05");
	});

	test("getTimeFormatter switches at >= 7 days", () => {
		expect(getTimeFormatter(86400).name).toBe("formatTime");
		expect(getTimeFormatter(604_800).name).toBe("formatDateTime");
	});
});

describe("formatBytesRate", () => {
	test("scales B/s → KB/s → MB/s → GB/s", () => {
		expect(formatBytesRate(500)).toBe("500 B/s");
		expect(formatBytesRate(2048)).toBe("2.0 KB/s");
		expect(formatBytesRate(5 * 1024 * 1024)).toBe("5.0 MB/s");
		expect(formatBytesRate(3 * 1024 * 1024 * 1024)).toBe("3.0 GB/s");
	});
});

describe("formatBytes", () => {
	test("scales B → KB → MB → GB → TB", () => {
		expect(formatBytes(0)).toBe("0 B");
		expect(formatBytes(2048)).toBe("2.0 KB");
		expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
		expect(formatBytes(2 * 1024 * 1024 * 1024)).toBe("2.0 GB");
		expect(formatBytes(3 * 1024 ** 4)).toBe("3.0 TB");
	});
});

describe("transformPsiData", () => {
	test("returns [] when no PSI present", () => {
		expect(transformPsiData([dp({ ts: 1 })])).toEqual([]);
	});

	test("maps avg60 with nullish → 0", () => {
		expect(
			transformPsiData([
				dp({ ts: 1, psi_cpu_some_avg60: 1.5, psi_mem_some_avg60: 0.5 }),
				dp({ ts: 2, psi_cpu_some_avg60: 0 }),
			]),
		).toEqual([
			{ ts: 1, cpu: 1.5, memory: 0.5, io: 0 },
			{ ts: 2, cpu: 0, memory: 0, io: 0 },
		]);
	});
});

describe("transformDiskIoData", () => {
	test("returns [] when no scalar disk I/O fields are present", () => {
		expect(transformDiskIoData([dp({ ts: 1 })])).toEqual([]);
	});

	test("maps scalar read/write IOPS and io_util_pct", () => {
		expect(
			transformDiskIoData([
				dp({ ts: 1, disk_read_iops: 11, disk_write_iops: 7, disk_io_util_pct: 60 }),
				dp({ ts: 2 }),
			]),
		).toEqual([
			{ ts: 1, read_iops: 11, write_iops: 7, io_util_pct: 60 },
			{ ts: 2, read_iops: 0, write_iops: 0, io_util_pct: 0 },
		]);
	});
});

describe("transformTcpData", () => {
	test("returns [] without TCP fields", () => {
		expect(transformTcpData([dp({ ts: 1 })])).toEqual([]);
	});

	test("maps tcp_* fields", () => {
		expect(
			transformTcpData([dp({ ts: 1, tcp_established: 100, tcp_time_wait: 5, tcp_orphan: 0 })]),
		).toEqual([{ ts: 1, established: 100, time_wait: 5, orphan: 0 }]);
	});
});

describe("transformTopProcessesData", () => {
	test("returns [] for null", () => {
		expect(transformTopProcessesData(null)).toEqual([]);
	});

	test("returns [] for empty string", () => {
		expect(transformTopProcessesData("")).toEqual([]);
	});

	test("parses a valid snapshot", () => {
		const json = JSON.stringify([{ pid: 1, name: "init", cpu_pct: 0.5, mem_rss: 100, mem_pct: 1 }]);
		const out = transformTopProcessesData(json);
		expect(out).toHaveLength(1);
		expect(out[0]?.pid).toBe(1);
		expect(out[0]?.cpu_pct).toBe(0.5);
		expect(out[0]?.processor).toBe(-1);
	});

	test("invalid JSON returns []", () => {
		expect(transformTopProcessesData("}")).toEqual([]);
	});
});

describe("formatUptime", () => {
	test("seconds / minutes / hours / days", () => {
		expect(formatUptime(30)).toBe("30s");
		expect(formatUptime(150)).toBe("2m");
		expect(formatUptime(3600)).toBe("1h");
		expect(formatUptime(3700)).toBe("1h 1m");
		expect(formatUptime(86_400)).toBe("1d");
		expect(formatUptime(90_000)).toBe("1d 1h");
	});
});
