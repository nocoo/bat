// Unit tests for pure range parsing helper in metrics route.
import { describe, expect, test } from "bun:test";

import { parseMetricsRange } from "./metrics.js";

describe("parseMetricsRange", () => {
	test("returns numeric from/to when both params are valid", () => {
		expect(parseMetricsRange("100", "200")).toEqual({ ok: true, from: 100, to: 200 });
	});

	test("rejects when either param is missing", () => {
		expect(parseMetricsRange(undefined, "200")).toMatchObject({ ok: false });
		expect(parseMetricsRange("100", undefined)).toMatchObject({ ok: false });
		expect(parseMetricsRange(undefined, undefined)).toMatchObject({ ok: false });
	});

	test("rejects when either param isn't a valid number", () => {
		expect(parseMetricsRange("abc", "200")).toMatchObject({ ok: false });
		expect(parseMetricsRange("100", "xyz")).toMatchObject({ ok: false });
	});

	test("accepts floats and negatives (range math can still compute)", () => {
		expect(parseMetricsRange("-10", "10.5")).toEqual({ ok: true, from: -10, to: 10.5 });
	});

	test("returns distinct error messages for missing vs non-numeric", () => {
		const missing = parseMetricsRange("", "");
		const nonNum = parseMetricsRange("a", "b");
		expect(missing.ok).toBe(false);
		expect(nonNum.ok).toBe(false);
		if (!(missing.ok || nonNum.ok)) {
			expect(missing.error).not.toBe(nonNum.error);
		}
	});
});
