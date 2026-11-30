import { describe, expect, test } from "vitest";
import {
	extractRootDiskPct,
	extractRootDiskTotalBytes,
	isDockerOverlayMount,
	isVirtualNetInterface,
	safeParse,
	sanitizeDisks,
	summarizeDiskIo,
	summarizeNetwork,
} from "./json-helpers";

describe("safeParse", () => {
	test("returns null on null/empty input", () => {
		expect(safeParse(null)).toBeNull();
		expect(safeParse("")).toBeNull();
	});

	test("returns null on malformed JSON", () => {
		expect(safeParse<unknown>("{")).toBeNull();
		expect(safeParse<unknown>("not json")).toBeNull();
	});

	test("returns the parsed value on valid JSON", () => {
		expect(safeParse<{ a: number }>('{"a":1}')).toEqual({ a: 1 });
		expect(safeParse<number[]>("[1,2,3]")).toEqual([1, 2, 3]);
	});
});

describe("extractRootDiskPct", () => {
	test("returns null when input is null/invalid", () => {
		expect(extractRootDiskPct(null)).toBeNull();
		expect(extractRootDiskPct("garbage")).toBeNull();
	});

	test("returns null when there is no root mount", () => {
		expect(extractRootDiskPct(JSON.stringify([{ mount: "/data", used_pct: 50 }]))).toBeNull();
	});

	test("returns the root mount's used_pct", () => {
		expect(
			extractRootDiskPct(
				JSON.stringify([
					{ mount: "/data", used_pct: 50 },
					{ mount: "/", used_pct: 73 },
				]),
			),
		).toBe(73);
	});

	test("returns null when used_pct is missing on root", () => {
		expect(extractRootDiskPct(JSON.stringify([{ mount: "/" }]))).toBeNull();
	});

	test("returns null when the payload is not a list", () => {
		expect(extractRootDiskPct(JSON.stringify({ mount: "/" }))).toBeNull();
	});
});

describe("extractRootDiskTotalBytes", () => {
	test("returns null when input is null/invalid", () => {
		expect(extractRootDiskTotalBytes(null)).toBeNull();
		expect(extractRootDiskTotalBytes("garbage")).toBeNull();
	});

	test("returns null when the payload is not a list", () => {
		expect(extractRootDiskTotalBytes(JSON.stringify({ mount: "/" }))).toBeNull();
	});

	test("returns null when there is no root mount", () => {
		expect(
			extractRootDiskTotalBytes(JSON.stringify([{ mount: "/data", total_bytes: 50 }])),
		).toBeNull();
	});

	test("returns the root mount's total_bytes", () => {
		expect(
			extractRootDiskTotalBytes(
				JSON.stringify([
					{ mount: "/data", total_bytes: 1024 },
					{ mount: "/", total_bytes: 53687091200 },
				]),
			),
		).toBe(53687091200);
	});

	test("returns null when total_bytes is missing on root", () => {
		expect(extractRootDiskTotalBytes(JSON.stringify([{ mount: "/" }]))).toBeNull();
	});
});

describe("isVirtualNetInterface & summarizeNetwork", () => {
	test("identifies lo, docker0, br-*, and veth* as virtual interfaces", () => {
		expect(isVirtualNetInterface("lo")).toBe(true);
		expect(isVirtualNetInterface("docker0")).toBe(true);
		expect(isVirtualNetInterface("br-96a9ea011dbf")).toBe(true);
		expect(isVirtualNetInterface("veth137fafa")).toBe(true);
		expect(isVirtualNetInterface("eth0")).toBe(false);
		expect(isVirtualNetInterface("ens3")).toBe(false);
	});

	test("sums only physical interfaces and excludes virtual ones", () => {
		const out = summarizeNetwork([
			{ iface: "eth0", rx_bytes_rate: 100, tx_bytes_rate: 50, rx_errors: 1, tx_errors: 0 },
			{ iface: "eth1", rx_bytes_rate: 25, tx_bytes_rate: 5, rx_errors: 0, tx_errors: 2 },
			{ iface: "lo", rx_bytes_rate: 999, tx_bytes_rate: 999, rx_errors: 9, tx_errors: 9 },
			{ iface: "docker0", rx_bytes_rate: 500, tx_bytes_rate: 500, rx_errors: 0, tx_errors: 0 },
			{ iface: "br-abc", rx_bytes_rate: 500, tx_bytes_rate: 500, rx_errors: 0, tx_errors: 0 },
			{ iface: "veth01", rx_bytes_rate: 500, tx_bytes_rate: 500, rx_errors: 0, tx_errors: 0 },
		]);
		expect(out).toEqual({ rxBytes: 125, txBytes: 55, rxErrors: 1, txErrors: 2 });
	});

	test("supports legacy interface/rx_bytes keys", () => {
		const legacy = [
			{ interface: "eth0", rx_bytes: 1000, tx_bytes: 500, rx_errors: 0, tx_errors: 0 },
		];
		// biome-ignore lint/suspicious/noExplicitAny: legacy payload fixture
		expect(summarizeNetwork(legacy as any)).toEqual({
			rxBytes: 1000,
			txBytes: 500,
			rxErrors: 0,
			txErrors: 0,
		});
	});
});

describe("isDockerOverlayMount & sanitizeDisks", () => {
	test("identifies Docker overlay mounts by fs_type or path", () => {
		expect(
			isDockerOverlayMount({ mount: "/var/lib/docker/overlay2/abc/merged", fs_type: "overlay" }),
		).toBe(true);
		expect(isDockerOverlayMount({ mount: "/data/docker/rootfs/overlayfs/deadbeef" })).toBe(true);
		expect(isDockerOverlayMount({ mount: "/", fs_type: "ext4" })).toBe(false);
	});

	test("drops overlay mounts and deduplicates bind mounts keeping shortest path", () => {
		const cleaned = sanitizeDisks([
			{ mount: "/home", total_bytes: 20000, avail_bytes: 10000, used_pct: 50, inodes_total: 1000 },
			{ mount: "/", total_bytes: 20000, avail_bytes: 10000, used_pct: 50, inodes_total: 1000 },
			{ mount: "/data", device: "/dev/vdb1", total_bytes: 40000, avail_bytes: 30000, used_pct: 25 },
			{
				mount: "/data/docker/rootfs/overlayfs/abc123",
				total_bytes: 40000,
				avail_bytes: 30000,
				used_pct: 25,
			},
		]);
		expect(cleaned.map((d) => d.mount)).toEqual(["/", "/data"]);
	});
});

describe("summarizeDiskIo", () => {
	test("returns nulls when absent or empty", () => {
		expect(summarizeDiskIo(undefined)).toEqual({
			readIops: null,
			writeIops: null,
			ioUtilPct: null,
		});
		expect(summarizeDiskIo([])).toEqual({ readIops: null, writeIops: null, ioUtilPct: null });
	});

	test("sums IOPS and takes max io_util_pct across devices", () => {
		expect(
			summarizeDiskIo([
				{
					device: "vda",
					read_iops: 10,
					write_iops: 5,
					read_bytes_sec: 0,
					write_bytes_sec: 0,
					io_util_pct: 40,
				},
				{
					device: "vdb",
					read_iops: 2,
					write_iops: 3,
					read_bytes_sec: 0,
					write_bytes_sec: 0,
					io_util_pct: 75,
				},
			]),
		).toEqual({ readIops: 12, writeIops: 8, ioUtilPct: 75 });
	});
});
