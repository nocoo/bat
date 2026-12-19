// Unit tests for pure scalar aggregation helpers: aggregateNetwork + aggregateDiskIo.
import { describe, expect, test } from "bun:test";

import { aggregateDiskIo, aggregateNetwork, type RawRow } from "./aggregation.js";

const row = (overrides: Partial<RawRow>): RawRow =>
	({
		net_rx_bytes: null,
		net_tx_bytes: null,
		net_rx_errors: null,
		net_tx_errors: null,
		disk_read_iops: null,
		disk_write_iops: null,
		disk_io_util_pct: null,
		...overrides,
	}) as RawRow;

describe("aggregateNetwork", () => {
	test("computes avg/max rates and sums errors across samples", () => {
		const rows = [
			row({ net_rx_bytes: 300, net_tx_bytes: 150, net_rx_errors: 1, net_tx_errors: 2 }),
			row({ net_rx_bytes: 400, net_tx_bytes: 200, net_rx_errors: 3, net_tx_errors: 4 }),
		];
		const out = aggregateNetwork(rows);
		expect(out).toEqual({
			rxBytesAvg: 350,
			rxBytesMax: 400,
			txBytesAvg: 175,
			txBytesMax: 200,
			rxErrors: 4,
			txErrors: 6,
		});
	});

	test("returns zeros when there are no rows or null values", () => {
		expect(aggregateNetwork([])).toEqual({
			rxBytesAvg: 0,
			rxBytesMax: 0,
			txBytesAvg: 0,
			txBytesMax: 0,
			rxErrors: 0,
			txErrors: 0,
		});
		expect(aggregateNetwork([row({})])).toEqual({
			rxBytesAvg: 0,
			rxBytesMax: 0,
			txBytesAvg: 0,
			txBytesMax: 0,
			rxErrors: 0,
			txErrors: 0,
		});
	});
});

describe("aggregateDiskIo", () => {
	test("returns nulls when all samples have null disk_io columns", () => {
		expect(aggregateDiskIo([row({}), row({})])).toEqual({
			readIopsAvg: null,
			writeIopsAvg: null,
			ioUtilPctAvg: null,
			ioUtilPctMax: null,
		});
	});

	test("computes avg IOPS and avg/max io_util_pct ignoring nulls", () => {
		const rows = [
			row({ disk_read_iops: 10, disk_write_iops: 4, disk_io_util_pct: 20 }),
			row({}),
			row({ disk_read_iops: 30, disk_write_iops: 8, disk_io_util_pct: 80 }),
		];
		expect(aggregateDiskIo(rows)).toEqual({
			readIopsAvg: 20,
			writeIopsAvg: 6,
			ioUtilPctAvg: 50,
			ioUtilPctMax: 80,
		});
	});
});
