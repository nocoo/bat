// GET /api/live — public liveness check (no auth required)
import { BAT_VERSION, type LiveResponse } from "@bat/shared";
import type { Context } from "hono";

import type { AppEnv, Bindings } from "../types.js";

const bootedAt = Date.now();
export const LIVE_TIMEOUT_MS = 2_000;

async function withDeadline<T>(promise: Promise<T>, deadline: number): Promise<T> {
	const remaining = deadline - Date.now();
	if (remaining <= 0) throw new Error("live_timeout");
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([
			promise,
			new Promise<never>((_, reject) => {
				timer = setTimeout(() => reject(new Error("live_timeout")), remaining);
			}),
		]);
	} finally {
		if (timer !== undefined) clearTimeout(timer);
	}
}

export async function handleLiveRequest(
	env: Partial<Pick<Bindings, "DB">> | undefined,
	timeoutMs = LIVE_TIMEOUT_MS,
): Promise<Response> {
	const timestamp = new Date().toISOString();
	const uptime = Math.round((Date.now() - bootedAt) / 1000);
	const deadline = Date.now() + timeoutMs;
	let connected = false;

	if (!env?.DB) {
		console.error("live_check_missing_binding", "DB");
	} else {
		try {
			const row = await withDeadline(
				env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>(),
				deadline,
			);
			if (row?.ok !== 1) throw new Error("unexpected_result");
			connected = true;
		} catch (err) {
			console.error("live_check_db_failed", err instanceof Error ? err.message : String(err));
		}
	}

	const response: LiveResponse = {
		status: connected ? "ok" : "down",
		version: BAT_VERSION,
		component: "worker",
		timestamp,
		uptime,
		checks: { db: connected ? "ok" : "error" },
		database: { connected },
	};

	return Response.json(response, {
		status: connected ? 200 : 503,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
			"x-content-type-options": "nosniff",
			"x-robots-tag": "noindex",
		},
	});
}

export function liveRoute(c: Context<AppEnv>): Promise<Response> {
	return handleLiveRequest(c.env);
}
