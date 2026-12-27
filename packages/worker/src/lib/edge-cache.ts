// Cloudflare Edge Cache API (`caches.default`) wrapper for non-Access machine routes.
//
// `bat-ingest.worker.hexly.ai` is a zoned Workers Custom Domain without
// Cloudflare Access, so `caches.default` is available at zero KV cost and
// ~1ms per-PoP latency. Callers must already have passed `apiKeyAuth`
// (static BAT_READ_KEY) and must NOT carry a per-server Connect token.

const CACHE_ORIGIN = "https://cache.bat.internal/v1/";

export interface EdgeCacheOptions {
	key: string;
	ttlSeconds: number;
}

export function monitoringHostCacheKey(idParam: string): string {
	return `monitoring-host/${encodeURIComponent(idParam)}`;
}

function cacheRequest(key: string): Request {
	return new Request(`${CACHE_ORIGIN}${key}`, { method: "GET" });
}

function resolveCache(cache?: Cache): Cache | null {
	if (cache) {
		return cache;
	}
	if (typeof caches !== "undefined" && "default" in caches) {
		return (caches as unknown as { default: Cache }).default;
	}
	return null;
}

export async function tryReadEdgeCache(
	opts: EdgeCacheOptions,
	cache?: Cache,
): Promise<Response | null> {
	const store = resolveCache(cache);
	if (!store) {
		return null;
	}
	try {
		const matched = await store.match(cacheRequest(opts.key));
		if (!matched) {
			return null;
		}
		return new Response(matched.body, {
			status: 200,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "private, no-store",
				"X-Bat-Cache": "hit",
			},
		});
	} catch {
		return null;
	}
}

export async function writeEdgeCache(
	response: Response,
	opts: EdgeCacheOptions,
	cache?: Cache,
): Promise<void> {
	if (response.status !== 200) {
		return;
	}
	const store = resolveCache(cache);
	if (!store) {
		return;
	}
	try {
		const body = await response.clone().text();
		// Edge Cache API ignores responses carrying `private` or `no-store`.
		// Store a public max-age entry inside `caches.default` while keeping
		// the HTTP response returned to clients `private, no-store`.
		const cacheable = new Response(body, {
			status: 200,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": `public, max-age=${opts.ttlSeconds}`,
			},
		});
		await store.put(cacheRequest(opts.key), cacheable);
	} catch {
		// best-effort — cache outage never breaks the response
	}
}

export async function invalidateEdgeCache(keys: string[], cache?: Cache): Promise<void> {
	const store = resolveCache(cache);
	if (!store || keys.length === 0) {
		return;
	}
	try {
		await Promise.all(keys.map((key) => store.delete(cacheRequest(key))));
	} catch {
		// best-effort — TTL bounds worst-case staleness
	}
}
