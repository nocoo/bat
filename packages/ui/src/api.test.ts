import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import {
	ApiError,
	authorizeWorkstationAPI,
	buildUrl,
	deleteAPI,
	deleteHostAPI,
	deleteWorkstationAPI,
	getAPI,
	patchAPI,
	postAPI,
	putAPI,
	registerHostAPI,
} from "./api";

// Minimal fetch stub — records every call and returns a configurable Response.
interface Call {
	url: string;
	init: RequestInit | undefined;
}
let calls: Call[];
let nextResponse: () => Response;
const originalFetch = globalThis.fetch;

beforeEach(() => {
	calls = [];
	nextResponse = () =>
		new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	globalThis.fetch = ((url: any, init?: any) => {
		calls.push({ url: String(url), init });
		return Promise.resolve(nextResponse());
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	}) as any;
});

afterEach(() => {
	globalThis.fetch = originalFetch;
});

describe("buildUrl", () => {
	test("returns the path unchanged when no params", () => {
		expect(buildUrl("/api/x")).toBe("/api/x");
	});

	test("returns the path unchanged for empty params", () => {
		expect(buildUrl("/api/x", {})).toBe("/api/x");
	});

	test("appends a query string from params", () => {
		expect(buildUrl("/api/x", { a: "1", b: "2" })).toBe("/api/x?a=1&b=2");
	});

	test("URL-encodes param values", () => {
		expect(buildUrl("/api/x", { q: "a b&c" })).toBe("/api/x?q=a+b%26c");
	});
});

describe("ApiError", () => {
	test("carries status and message", () => {
		const e = new ApiError(418, "teapot");
		expect(e).toBeInstanceOf(Error);
		expect(e.name).toBe("ApiError");
		expect(e.status).toBe(418);
		expect(e.message).toBe("teapot");
	});
});

describe("getAPI", () => {
	test("issues a GET with no body or content-type", async () => {
		nextResponse = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
		const data = await getAPI<{ ok: boolean }>("/api/me");
		expect(data).toEqual({ ok: true });
		expect(calls).toHaveLength(1);
		expect(calls[0]?.url).toBe("/api/me");
		expect(calls[0]?.init?.method).toBe("GET");
		expect(calls[0]?.init?.body).toBeUndefined();
	});

	test("encodes query params", async () => {
		await getAPI("/api/events", { limit: "30", offset: "60" });
		expect(calls[0]?.url).toBe("/api/events?limit=30&offset=60");
	});

	test("throws ApiError on non-2xx", async () => {
		nextResponse = () => new Response("nope", { status: 500 });
		await expect(getAPI("/api/x")).rejects.toBeInstanceOf(ApiError);
	});
});

describe("postAPI / putAPI", () => {
	test("POST sends JSON body and content-type", async () => {
		await postAPI("/api/tags", { name: "prod" });
		expect(calls[0]?.init?.method).toBe("POST");
		expect(calls[0]?.init?.body).toBe(JSON.stringify({ name: "prod" }));
		const headers = calls[0]?.init?.headers as Record<string, string> | undefined;
		expect(headers?.["Content-Type"]).toBe("application/json");
	});

	test("POST without body omits the content-type header", async () => {
		await postAPI("/api/webhooks/1/regenerate");
		expect(calls[0]?.init?.body).toBeUndefined();
		expect(calls[0]?.init?.headers).toBeUndefined();
	});

	test("PUT sends JSON body", async () => {
		await putAPI("/api/tags/1", { color: 3 });
		expect(calls[0]?.init?.method).toBe("PUT");
		expect(calls[0]?.init?.body).toBe(JSON.stringify({ color: 3 }));
	});

	test("PATCH sends the edited description as JSON", async () => {
		await patchAPI("/api/hosts/host/description", { description: "Catalog service" });
		expect(calls[0]?.init?.method).toBe("PATCH");
		expect(calls[0]?.init?.body).toBe(JSON.stringify({ description: "Catalog service" }));
	});
});

describe("deleteAPI", () => {
	test("issues a DELETE and resolves on 204", async () => {
		nextResponse = () => new Response(null, { status: 204 });
		await expect(deleteAPI("/api/tags/1")).resolves.toBeNull();
		expect(calls[0]?.init?.method).toBe("DELETE");
	});

	test("throws ApiError on non-2xx", async () => {
		nextResponse = () => new Response("forbidden", { status: 403 });
		await expect(deleteAPI("/api/tags/1")).rejects.toBeInstanceOf(ApiError);
	});
});

describe("deleteHostAPI", () => {
	test("uses browser management headers, same-origin credentials and an exact raw ID body", async () => {
		nextResponse = () => Response.json({ ok: true });
		await expect(deleteHostAPI("a1b2c3d4", "Exact HOST/id")).resolves.toEqual({ ok: true });
		expect(calls[0]).toEqual({
			url: "/api/hosts/a1b2c3d4",
			init: {
				method: "DELETE",
				headers: { "Content-Type": "application/json", "X-Bat-Management": "1" },
				body: JSON.stringify({ confirm_host_id: "Exact HOST/id" }),
				credentials: "same-origin",
				cache: "no-store",
				redirect: "error",
			},
		});
	});

	test("encodes a raw ID in the route but does not trim the confirmation", async () => {
		await deleteHostAPI("host/with space", "host/with space ");
		expect(calls[0]?.url).toBe("/api/hosts/host%2Fwith%20space");
		expect(calls[0]?.init?.body).toBe(JSON.stringify({ confirm_host_id: "host/with space " }));
	});

	test("does not retry a rejected management request", async () => {
		nextResponse = () => new Response("forbidden", { status: 403 });
		await expect(deleteHostAPI("host", "host")).rejects.toMatchObject({ status: 403 });
		expect(calls).toHaveLength(1);
	});
});

describe("registerHostAPI", () => {
	test("uses browser management headers and exact host_id confirmation", async () => {
		nextResponse = () => Response.json({ ok: true });
		await expect(registerHostAPI("jp5.nocoo.cloud")).resolves.toEqual({ ok: true });
		expect(calls[0]).toEqual({
			url: "/api/hosts/jp5.nocoo.cloud/register",
			init: {
				method: "POST",
				headers: { "Content-Type": "application/json", "X-Bat-Management": "1" },
				body: JSON.stringify({ confirm_host_id: "jp5.nocoo.cloud" }),
				credentials: "same-origin",
				cache: "no-store",
				redirect: "error",
			},
		});
	});
});

describe("workstation browser APIs", () => {
	test("authorize posts the PKCE consent body with the same-origin management header", async () => {
		nextResponse = () =>
			Response.json({ redirect_url: "http://127.0.0.1:8787/callback?code=x" }, { status: 201 });
		const input = {
			installation_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
			code_challenge: "B".repeat(43),
			code_challenge_method: "S256" as const,
			state: "state-0123456789abcdef",
			callback: "http://127.0.0.1:8787/callback",
			name: "Field laptop",
		};
		await expect(authorizeWorkstationAPI(input)).resolves.toMatchObject({
			redirect_url: expect.any(String),
		});
		expect(calls[0]).toEqual({
			url: "/api/workstation-auth/authorize",
			init: {
				method: "POST",
				headers: { "Content-Type": "application/json", "X-Bat-Management": "1" },
				body: JSON.stringify(input),
				credentials: "same-origin",
				cache: "no-store",
				redirect: "error",
			},
		});
	});

	test("delete encodes the workstation ID and requires management confirmation", async () => {
		nextResponse = () => Response.json({ ok: true });
		await expect(deleteWorkstationAPI("workstation/id")).resolves.toEqual({ ok: true });
		expect(calls[0]).toEqual({
			url: "/api/workstations/workstation%2Fid",
			init: {
				method: "DELETE",
				headers: { "X-Bat-Management": "1" },
				credentials: "same-origin",
				cache: "no-store",
				redirect: "error",
			},
		});
	});
});
