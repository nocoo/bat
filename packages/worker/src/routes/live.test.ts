import { afterEach, describe, expect, test, vi } from "bun:test";

import { BAT_VERSION, type LiveResponse } from "@bat/shared";
import { Hono } from "hono";

import type { AppEnv } from "../types";
import { handleLiveRequest, liveRoute } from "./live";

function makeDb(first: () => Promise<unknown>): D1Database {
	return {
		prepare: vi.fn(() => ({ first })),
	} as unknown as D1Database;
}

function createApp(db?: D1Database) {
	const app = new Hono<AppEnv>();
	app.use("*", async (c, next) => {
		c.env = { DB: db } as unknown as AppEnv["Bindings"];
		await next();
	});
	app.get("/api/live", liveRoute);
	return app;
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("GET /api/live", () => {
	test("returns 200 with full contract, headers, and no success console logs", async () => {
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
		const db = makeDb(async () => ({ ok: 1 }));
		const app = createApp(db);

		const res = await app.request(new Request("http://localhost/api/live"));

		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
		expect(res.headers.get("cache-control")).toBe("no-store");
		expect(res.headers.get("x-robots-tag")).toBe("noindex");
		expect(res.headers.get("x-content-type-options")).toBe("nosniff");
		const body = (await res.json()) as LiveResponse;
		expect(body.status).toBe("ok");
		expect(body.version).toBe(BAT_VERSION);
		expect(body.component).toBe("worker");
		expect(typeof body.timestamp).toBe("string");
		expect(typeof body.uptime).toBe("number");
		expect(body.checks).toEqual({ db: "ok" });
		expect(body.database).toEqual({ connected: true });
		expect(db.prepare).toHaveBeenCalledWith("SELECT 1 AS ok");
		expect(logSpy).not.toHaveBeenCalled();
		expect(infoSpy).not.toHaveBeenCalled();
	});

	test("returns 503 down without leaking raw error details when DB probe fails", async () => {
		const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const db = makeDb(() => Promise.reject(new Error("connection refused: secret-host")));
		const res = await handleLiveRequest({ DB: db });

		expect(res.status).toBe(503);
		expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
		expect(res.headers.get("cache-control")).toBe("no-store");
		expect(res.headers.get("x-robots-tag")).toBe("noindex");
		const text = await res.text();
		expect(text).not.toContain("secret-host");
		expect(text).not.toContain("connection refused");
		const body = JSON.parse(text) as LiveResponse;
		expect(body.status).toBe("down");
		expect(body.checks).toEqual({ db: "error" });
		expect(body.database).toEqual({ connected: false });
		expect(errSpy).toHaveBeenCalledWith("live_check_db_failed", "connection refused: secret-host");
	});

	test("returns 503 down when DB binding is missing", async () => {
		const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const res = await handleLiveRequest({});

		expect(res.status).toBe(503);
		const body = (await res.json()) as LiveResponse;
		expect(body.status).toBe("down");
		expect(body.checks).toEqual({ db: "error" });
		expect(body.database).toEqual({ connected: false });
		expect(errSpy).toHaveBeenCalledWith("live_check_missing_binding", "DB");
	});

	test("returns 503 down when DB returns unexpected probe result", async () => {
		const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const db = makeDb(async () => ({ ok: 0 }));
		const res = await handleLiveRequest({ DB: db });

		expect(res.status).toBe(503);
		const body = (await res.json()) as LiveResponse;
		expect(body.status).toBe("down");
		expect(body.checks).toEqual({ db: "error" });
		expect(errSpy).toHaveBeenCalledWith("live_check_db_failed", "unexpected_result");
	});

	test("returns 503 down when DB probe exceeds deadline", async () => {
		const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const db = makeDb(() => new Promise(() => {}));
		const res = await handleLiveRequest({ DB: db }, 15);

		expect(res.status).toBe(503);
		const body = (await res.json()) as LiveResponse;
		expect(body.status).toBe("down");
		expect(body.checks).toEqual({ db: "error" });
		expect(errSpy).toHaveBeenCalledWith("live_check_db_failed", "live_timeout");
	});

	test("returns 503 immediately when deadline is already non-positive", async () => {
		const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const db = makeDb(async () => ({ ok: 1 }));
		const res = await handleLiveRequest({ DB: db }, 0);

		expect(res.status).toBe(503);
		expect(errSpy).toHaveBeenCalledWith("live_check_db_failed", "live_timeout");
	});
});
