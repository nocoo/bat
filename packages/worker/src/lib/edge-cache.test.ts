import { describe, expect, test } from "bun:test";

import {
	invalidateEdgeCache,
	monitoringHostCacheKey,
	tryReadEdgeCache,
	writeEdgeCache,
} from "./edge-cache";

function makeMemoryCache() {
	const store = new Map<string, { body: string; headers: Record<string, string> }>();
	const calls = { matches: 0, puts: 0, deletes: 0 };
	const cache = {
		match: async (req: RequestInfo | URL) => {
			calls.matches++;
			const key = req instanceof Request ? req.url : String(req);
			const entry = store.get(key);
			if (!entry) return undefined;
			return new Response(entry.body, { status: 200, headers: entry.headers });
		},
		put: async (req: RequestInfo | URL, res: Response) => {
			calls.puts++;
			const key = req instanceof Request ? req.url : String(req);
			store.set(key, {
				body: await res.text(),
				headers: Object.fromEntries(res.headers.entries()),
			});
		},
		delete: async (req: RequestInfo | URL) => {
			calls.deletes++;
			const key = req instanceof Request ? req.url : String(req);
			return store.delete(key);
		},
	} as unknown as Cache;
	return { store, calls, cache };
}

describe("edge-cache", () => {
	test("monitoringHostCacheKey URL-encodes the host param", () => {
		expect(monitoringHostCacheKey("jp1.nocoo.cloud")).toBe("monitoring-host/jp1.nocoo.cloud");
		expect(monitoringHostCacheKey("a/b")).toBe("monitoring-host/a%2Fb");
	});

	test("returns null and no-ops gracefully when no Cache API is present", async () => {
		const opts = { key: monitoringHostCacheKey("h1"), ttlSeconds: 90 };
		expect(await tryReadEdgeCache(opts)).toBeNull();
		await expect(writeEdgeCache(Response.json({ ok: true }), opts)).resolves.toBeUndefined();
		await expect(invalidateEdgeCache([opts.key])).resolves.toBeUndefined();
	});

	test("write stores public max-age entry and read serves private no-store hit", async () => {
		const { store, calls, cache } = makeMemoryCache();
		const opts = { key: monitoringHostCacheKey("h1"), ttlSeconds: 90 };

		expect(await tryReadEdgeCache(opts, cache)).toBeNull();

		const origin = new Response(JSON.stringify({ status: "ok", host_id: "h1" }), {
			status: 200,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "private, no-store",
			},
		});
		await writeEdgeCache(origin, opts, cache);
		expect(calls.puts).toBe(1);
		// Original response body remains unread and consumable by caller
		expect(await origin.json()).toEqual({ status: "ok", host_id: "h1" });

		const stored = store.get("https://cache.bat.internal/v1/monitoring-host/h1");
		expect(stored?.headers["cache-control"]).toBe("public, max-age=90");

		const hit = await tryReadEdgeCache(opts, cache);
		expect(hit).not.toBeNull();
		expect(hit?.headers.get("X-Bat-Cache")).toBe("hit");
		expect(hit?.headers.get("Cache-Control")).toBe("private, no-store");
		expect(await hit?.json()).toEqual({ status: "ok", host_id: "h1" });
	});

	test("skips caching non-200 responses", async () => {
		const { calls, cache } = makeMemoryCache();
		await writeEdgeCache(
			new Response("not found", { status: 404 }),
			{ key: monitoringHostCacheKey("missing"), ttlSeconds: 90 },
			cache,
		);
		expect(calls.puts).toBe(0);
	});

	test("invalidateEdgeCache removes cached keys and skips empty list", async () => {
		const { store, calls, cache } = makeMemoryCache();
		const k1 = monitoringHostCacheKey("h1");
		const k2 = monitoringHostCacheKey("deadbeef");
		await writeEdgeCache(Response.json({ ok: true }), { key: k1, ttlSeconds: 90 }, cache);
		await writeEdgeCache(Response.json({ ok: true }), { key: k2, ttlSeconds: 90 }, cache);
		expect(store.size).toBe(2);

		await invalidateEdgeCache([], cache);
		expect(calls.deletes).toBe(0);

		await invalidateEdgeCache([k1, k2], cache);
		expect(calls.deletes).toBe(2);
		expect(store.size).toBe(0);
	});

	test("swallows Cache API errors on read, write, and delete", async () => {
		const failingCache = {
			match: async () => {
				throw new Error("cache down");
			},
			put: async () => {
				throw new Error("cache down");
			},
			delete: async () => {
				throw new Error("cache down");
			},
		} as unknown as Cache;
		const opts = { key: monitoringHostCacheKey("h1"), ttlSeconds: 90 };

		expect(await tryReadEdgeCache(opts, failingCache)).toBeNull();
		await expect(
			writeEdgeCache(Response.json({ ok: true }), opts, failingCache),
		).resolves.toBeUndefined();
		await expect(invalidateEdgeCache([opts.key], failingCache)).resolves.toBeUndefined();
	});
});
