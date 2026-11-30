// GET /api/hosts/:id/metrics — query metrics with auto resolution
// :id accepts either raw host_id or opaque hid (8-char hash)
import type { MetricsQueryResponse } from "@bat/shared";
import { AUTO_RESOLUTION_THRESHOLD_SECONDS } from "@bat/shared";
import type { Context } from "hono";
import { resolveHostIdByHash } from "../lib/resolve-host.js";
import type { AppEnv } from "../types.js";

export type MetricsRangeResult =
	| { ok: true; from: number; to: number }
	| { ok: false; error: string };

export function parseMetricsRange(
	fromStr: string | undefined,
	toStr: string | undefined,
): MetricsRangeResult {
	if (!(fromStr && toStr)) {
		return { ok: false, error: "Missing required query params: from, to" };
	}
	const from = Number(fromStr);
	const to = Number(toStr);
	if (Number.isNaN(from) || Number.isNaN(to)) {
		return { ok: false, error: "from and to must be valid numbers" };
	}
	return { ok: true, from, to };
}

export async function hostMetricsRoute(c: Context<AppEnv, "/api/hosts/:id/metrics">) {
	const idParam = c.var.connectServerId ?? c.req.param("id");
	const parsedRange = parseMetricsRange(c.req.query("from"), c.req.query("to"));
	if (!parsedRange.ok) {
		return c.json({ error: parsedRange.error }, 400);
	}
	const { from, to } = parsedRange;

	const repos = c.var.repos;
	const hostId = await resolveHostIdByHash(repos.hosts, idParam, c.env.BAT_KV);
	if (!hostId) {
		return c.json({ error: "Host not found" }, 404);
	}

	const useHourly = to - from > AUTO_RESOLUTION_THRESHOLD_SECONDS;
	const data = useHourly
		? await repos.metrics.queryHourly(hostId, from, to)
		: await repos.metrics.queryRaw(hostId, from, to);

	const response: MetricsQueryResponse = {
		host_id: hostId,
		resolution: useHourly ? "hourly" : "raw",
		from,
		to,
		data,
	};
	return c.json(response);
}
