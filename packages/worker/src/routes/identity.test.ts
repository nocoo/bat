import { beforeEach, describe, expect, test } from "bun:test";

import type { IdentityPayload } from "@bat/shared";
import { Hono } from "hono";

import { createD1Repositories } from "../adapters/d1/factory";
import { createMockD1 } from "../test-helpers/mock-d1";
import type { AppEnv } from "../types";
import { identityRoute } from "./identity";

const WRITE_KEY = "test-write-key";

function makePayload(overrides?: Partial<IdentityPayload>): IdentityPayload {
	return {
		host_id: "host-001",
		hostname: "web-1",
		os: "Ubuntu 24.04",
		kernel: "6.8.0-generic",
		arch: "x86_64",
		cpu_model: "AMD EPYC 7763",
		uptime_seconds: 86400,
		boot_time: 1700000000,
		...overrides,
	};
}

function createApp(db: D1Database) {
	const app = new Hono<AppEnv>();
	app.use("*", async (c, next) => {
		c.env = { DB: db, BAT_WRITE_KEY: WRITE_KEY, BAT_READ_KEY: "rk" };
		c.set("repos", createD1Repositories(db));
		return next();
	});
	app.post("/api/identity", identityRoute);
	return app;
}

function post(app: Hono<AppEnv>, body: unknown) {
	return app.request(
		new Request("http://localhost/api/identity", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		}),
	);
}

describe("POST /api/identity", () => {
	let db: D1Database;
	let app: Hono<AppEnv>;

	beforeEach(() => {
		db = createMockD1();
		app = createApp(db);
	});

	test("rejects a malformed public address family before any write", async () => {
		for (const bad of [
			{ public_ip_v4: "2001:db8::2" },
			{ public_ip_v4: "not-an-ip" },
			{ public_ip_v4: { address: "203.0.113.10" } },
			{ public_ip_v4: ["203.0.113.10"] },
			{ public_ip_v6: "203.0.113.10" },
			{ public_ip_v6: "2001:db8:::1" },
			{ public_ip_v6: { address: "2001:db8::2" } },
			{ public_ip_v6: ["2001:db8::2"] },
		] as const) {
			const res = await post(app, { ...makePayload(), ...bad });
			expect(res.status).toBe(400);
		}

		const row = await db
			.prepare("SELECT host_id FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first();
		expect(row).toBeNull();
	});

	test("accepts valid family literals and null", async () => {
		const res = await post(app, {
			...makePayload(),
			public_ip: "203.0.113.10",
			public_ip_v4: "203.0.113.10",
			public_ip_v6: null,
		});
		expect(res.status).toBe(204);
	});

	test("valid identity → 204, host created", async () => {
		const res = await post(app, makePayload());
		expect(res.status).toBe(204);

		const row = await db
			.prepare("SELECT * FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row).not.toBeNull();
		expect(row?.hostname).toBe("web-1");
		expect(row?.os).toBe("Ubuntu 24.04");
		expect(row?.kernel).toBe("6.8.0-generic");
		expect(row?.arch).toBe("x86_64");
		expect(row?.cpu_model).toBe("AMD EPYC 7763");
		expect(row?.boot_time).toBe(1700000000);
		expect(row?.is_active).toBe(1);
		expect(typeof row?.last_seen).toBe("number");
		expect(typeof row?.identity_updated_at).toBe("number");
	});

	test("update existing → fields overwritten", async () => {
		// Create initial host
		await post(app, makePayload());

		// Update with new identity
		const updated = makePayload({
			hostname: "web-1-renamed",
			os: "Debian 13",
			kernel: "6.12.0-generic",
			arch: "aarch64",
			cpu_model: "Neoverse V2",
			boot_time: 1700100000,
		});
		const res = await post(app, updated);
		expect(res.status).toBe(204);

		const row = await db
			.prepare("SELECT * FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.hostname).toBe("web-1-renamed");
		expect(row?.os).toBe("Debian 13");
		expect(row?.kernel).toBe("6.12.0-generic");
		expect(row?.arch).toBe("aarch64");
		expect(row?.cpu_model).toBe("Neoverse V2");
		expect(row?.boot_time).toBe(1700100000);
		// is_active should be untouched
		expect(row?.is_active).toBe(1);
	});

	test("retired host → 403", async () => {
		// Insert a retired host
		const now = Math.floor(Date.now() / 1000);
		await db
			.prepare("INSERT INTO hosts (host_id, hostname, last_seen, is_active) VALUES (?, ?, ?, 0)")
			.bind("host-001", "old-host", now)
			.run();

		const res = await post(app, makePayload());
		expect(res.status).toBe(403);
		const body = (await res.json()) as { error: string };
		expect(body.error).toBe("host is retired");
	});

	test("invalid payload — missing required field → 400", async () => {
		const res = await post(app, { host_id: "h1" });
		expect(res.status).toBe(400);
		const body = (await res.json()) as { error: string };
		expect(body.error).toContain("Invalid");
	});

	test("invalid payload — wrong types → 400", async () => {
		const res = await post(app, makePayload({ boot_time: "not-a-number" as unknown as number }));
		expect(res.status).toBe(400);
	});

	test("invalid payload — empty host_id → 400", async () => {
		const res = await post(app, makePayload({ host_id: "" }));
		expect(res.status).toBe(400);
	});

	test("invalid JSON body → 400", async () => {
		const res = await app.request(
			new Request("http://localhost/api/identity", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: "not json",
			}),
		);
		expect(res.status).toBe(400);
		const body = (await res.json()) as { error: string };
		expect(body.error).toContain("Invalid JSON");
	});

	test("last_seen and identity_updated_at use Worker time, not Probe time", async () => {
		const beforeTs = Math.floor(Date.now() / 1000);
		await post(app, makePayload({ boot_time: 1000000000 }));
		const afterTs = Math.floor(Date.now() / 1000);

		const row = await db
			.prepare("SELECT last_seen, identity_updated_at FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<{ last_seen: number; identity_updated_at: number }>();

		expect(row?.last_seen).toBeGreaterThanOrEqual(beforeTs);
		expect(row?.last_seen).toBeLessThanOrEqual(afterTs);
		expect(row?.identity_updated_at).toBeGreaterThanOrEqual(beforeTs);
		expect(row?.identity_updated_at).toBeLessThanOrEqual(afterTs);
	});

	test("inventory fields merged when present in payload", async () => {
		const payload = {
			...makePayload(),
			cpu_logical: 8,
			cpu_physical: 4,
			mem_total_bytes: 8589934592,
			swap_total_bytes: 2147483648,
			virtualization: "kvm",
			net_interfaces: [
				{
					iface: "eth0",
					mac: "aa:bb:cc:dd:ee:ff",
					ipv4: ["10.0.1.5"],
					ipv6: [],
					speed_mbps: 1000,
				},
			],
			disks: [{ device: "sda", size_bytes: 500107862016, rotational: false }],
			boot_mode: "uefi",
		};

		const res = await post(app, payload);
		expect(res.status).toBe(204);

		const row = await db
			.prepare(
				"SELECT cpu_logical, cpu_physical, mem_total_bytes, swap_total_bytes, virtualization, net_interfaces, disks, boot_mode FROM hosts WHERE host_id = ?",
			)
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.cpu_logical).toBe(8);
		expect(row?.cpu_physical).toBe(4);
		expect(row?.mem_total_bytes).toBe(8589934592);
		expect(row?.swap_total_bytes).toBe(2147483648);
		expect(row?.virtualization).toBe("kvm");
		expect(JSON.parse(row?.net_interfaces as string)).toEqual(payload.net_interfaces);
		expect(JSON.parse(row?.disks as string)).toEqual(payload.disks);
		expect(row?.boot_mode).toBe("uefi");
	});

	test("inventory fields not touched when absent from payload", async () => {
		// First send with inventory
		await post(app, {
			...makePayload(),
			cpu_logical: 8,
			virtualization: "kvm",
		});

		// Second send without inventory fields
		await post(app, makePayload());

		const row = await db
			.prepare("SELECT cpu_logical, virtualization FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		// Should retain values from first send
		expect(row?.cpu_logical).toBe(8);
		expect(row?.virtualization).toBe("kvm");
	});

	test("inventory fields update partially (only present keys)", async () => {
		// First: full inventory
		await post(app, {
			...makePayload(),
			cpu_logical: 8,
			cpu_physical: 4,
			virtualization: "kvm",
			boot_mode: "uefi",
		});

		// Second: only update virtualization
		await post(app, {
			...makePayload(),
			virtualization: "bare-metal",
		});

		const row = await db
			.prepare(
				"SELECT cpu_logical, cpu_physical, virtualization, boot_mode FROM hosts WHERE host_id = ?",
			)
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.cpu_logical).toBe(8); // retained
		expect(row?.cpu_physical).toBe(4); // retained
		expect(row?.virtualization).toBe("bare-metal"); // updated
		expect(row?.boot_mode).toBe("uefi"); // retained
	});

	test("public_ip merged when present in payload", async () => {
		const res = await post(app, {
			...makePayload(),
			public_ip: "203.0.113.42",
		});
		expect(res.status).toBe(204);

		const row = await db
			.prepare("SELECT public_ip FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.public_ip).toBe("203.0.113.42");
	});

	test("public_ip_v4 and public_ip_v6 merged when present in payload", async () => {
		const res = await post(app, {
			...makePayload(),
			public_ip: "203.0.113.42",
			public_ip_v4: "203.0.113.42",
			public_ip_v6: "2001:db8::2",
		});
		expect(res.status).toBe(204);

		const row = await db
			.prepare("SELECT public_ip, public_ip_v4, public_ip_v6 FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.public_ip).toBe("203.0.113.42");
		expect(row?.public_ip_v4).toBe("203.0.113.42");
		expect(row?.public_ip_v6).toBe("2001:db8::2");
	});

	test("absent public_ip families leave the stored columns untouched", async () => {
		await post(app, {
			...makePayload(),
			public_ip: "203.0.113.42",
			public_ip_v4: "203.0.113.42",
			public_ip_v6: "2001:db8::2",
		});
		await post(app, { ...makePayload(), public_ip: "203.0.113.43" });

		const row = await db
			.prepare("SELECT public_ip, public_ip_v4, public_ip_v6 FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.public_ip).toBe("203.0.113.43");
		expect(row?.public_ip_v4).toBe("203.0.113.42");
		expect(row?.public_ip_v6).toBe("2001:db8::2");
	});

	test("a stale probe preference never contradicts the stored families", async () => {
		// Double stack observed first.
		await post(app, {
			...makePayload(),
			public_ip: "203.0.113.42",
			public_ip_v4: "203.0.113.42",
			public_ip_v6: "2001:db8::2",
		});
		// IPv4 becomes unreachable: only IPv6 is re-observed, while the probe keeps
		// sending its own preferred address.
		await post(app, {
			...makePayload(),
			public_ip: "2001:db8::9",
			public_ip_v6: "2001:db8::9",
		});

		const row = await db
			.prepare("SELECT public_ip, public_ip_v4, public_ip_v6 FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.public_ip).toBe("203.0.113.42");
		expect(row?.public_ip_v4).toBe("203.0.113.42");
		expect(row?.public_ip_v6).toBe("2001:db8::9");
	});

	test("probe_version stored in hosts table", async () => {
		const res = await post(app, {
			...makePayload(),
			probe_version: "0.5.1",
		});
		expect(res.status).toBe(204);

		const row = await db
			.prepare("SELECT probe_version FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.probe_version).toBe("0.5.1");
	});

	test("probe_version updated on subsequent identity send", async () => {
		await post(app, { ...makePayload(), probe_version: "0.5.0" });
		await post(app, { ...makePayload(), probe_version: "0.5.1" });

		const row = await db
			.prepare("SELECT probe_version FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.probe_version).toBe("0.5.1");
	});

	test("probe_version null when not sent (backward compat)", async () => {
		const res = await post(app, makePayload());
		expect(res.status).toBe(204);

		const row = await db
			.prepare("SELECT probe_version FROM hosts WHERE host_id = ?")
			.bind("host-001")
			.first<Record<string, unknown>>();

		expect(row?.probe_version).toBeNull();
	});
});
