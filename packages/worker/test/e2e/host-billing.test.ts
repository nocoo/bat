// L2 — PATCH /api/hosts/:id/billing → manual per-host billing inputs

import { describe, expect, test } from "bun:test";

import type { HostDetailItem, HostOverviewItem } from "@bat/shared";
import { hashHostId } from "@bat/shared";

import { BASE, makeIdentityPayload, readHeaders, writeHeaders } from "./helpers";

const HID = "e2e-host-billing";

async function registerHost() {
	const res = await fetch(`${BASE}/api/identity`, {
		method: "POST",
		headers: writeHeaders(),
		body: JSON.stringify(makeIdentityPayload(HID)),
	});
	expect(res.status).toBe(204);
}

async function patchBilling(body: unknown, key?: "read" | "write") {
	return fetch(`${BASE}/api/hosts/${hashHostId(HID)}/billing`, {
		method: "PATCH",
		headers: key === "read" ? readHeaders() : writeHeaders(),
		body: JSON.stringify(body),
	});
}

describe("L2: host billing", () => {
	test("PATCH /api/hosts/:id/billing → stores the triple and serves it", async () => {
		await registerHost();

		const res = await patchBilling({
			cost_amount_cny: 365,
			paid_at: "2026-01-01",
			renews_at: "2027-01-01",
		});
		expect(res.status).toBe(204);

		const detailRes = await fetch(`${BASE}/api/hosts/${hashHostId(HID)}`, {
			headers: readHeaders(),
		});
		expect(detailRes.status).toBe(200);
		const detail = (await detailRes.json()) as HostDetailItem;
		expect(detail.cost_amount_cny).toBe(365);
		expect(detail.paid_at).toBe("2026-01-01");
		expect(detail.renews_at).toBe("2027-01-01");

		const hostsRes = await fetch(`${BASE}/api/hosts`, { headers: readHeaders() });
		const hosts = (await hostsRes.json()) as HostOverviewItem[];
		expect(hosts.find((host) => host.host_id === HID)?.renews_at).toBe("2027-01-01");
	});

	test("PATCH /api/hosts/:id/billing → clears the triple when every field is null", async () => {
		await registerHost();
		await patchBilling({
			cost_amount_cny: 365,
			paid_at: "2026-01-01",
			renews_at: "2027-01-01",
		});

		const res = await patchBilling({
			cost_amount_cny: null,
			paid_at: null,
			renews_at: null,
		});
		expect(res.status).toBe(204);

		const detail = (await (
			await fetch(`${BASE}/api/hosts/${hashHostId(HID)}`, { headers: readHeaders() })
		).json()) as HostDetailItem;
		expect(detail.cost_amount_cny).toBeNull();
		expect(detail.paid_at).toBeNull();
		expect(detail.renews_at).toBeNull();
	});

	test("PATCH /api/hosts/:id/billing → 400 on an invalid triple", async () => {
		await registerHost();

		const mixed = await patchBilling({
			cost_amount_cny: 365,
			paid_at: "2026-01-01",
			renews_at: null,
		});
		expect(mixed.status).toBe(400);
		expect(((await mixed.json()) as { error: string }).error).toContain(
			"all be set or all be null",
		);

		const negative = await patchBilling({
			cost_amount_cny: -1,
			paid_at: "2026-01-01",
			renews_at: "2027-01-01",
		});
		expect(negative.status).toBe(400);

		const badDate = await patchBilling({
			cost_amount_cny: 365,
			paid_at: "2026-02-30",
			renews_at: "2027-01-01",
		});
		expect(badDate.status).toBe(400);

		const reversed = await patchBilling({
			cost_amount_cny: 365,
			paid_at: "2026-01-01",
			renews_at: "2025-12-31",
		});
		expect(reversed.status).toBe(400);
		expect(((await reversed.json()) as { error: string }).error).toContain(
			"renews_at must be after paid_at",
		);
	});

	test("PATCH /api/hosts/:id/billing → stores the contract fields independently", async () => {
		await registerHost();

		const res = await patchBilling({
			cost_amount_cny: null,
			paid_at: null,
			renews_at: null,
			bandwidth_mbps: 2500,
			traffic_quota_gb: 500,
			traffic_reset_day: 1,
		});
		expect(res.status).toBe(204);

		const detail = (await (
			await fetch(`${BASE}/api/hosts/${hashHostId(HID)}`, { headers: readHeaders() })
		).json()) as HostDetailItem;
		expect(detail.cost_amount_cny).toBeNull();
		expect(detail.bandwidth_mbps).toBe(2500);
		expect(detail.traffic_quota_gb).toBe(500);
		expect(detail.traffic_reset_day).toBe(1);

		const hosts = (await (
			await fetch(`${BASE}/api/hosts`, { headers: readHeaders() })
		).json()) as HostOverviewItem[];
		const mine = hosts.find((host) => host.host_id === HID);
		expect(mine?.bandwidth_mbps).toBe(2500);
		expect(mine?.traffic_reset_day).toBe(1);
	});

	test("PATCH /api/hosts/:id/billing → 400 on an invalid contract field", async () => {
		await registerHost();

		for (const [key, value] of [
			["bandwidth_mbps", 0],
			["bandwidth_mbps", 100.5],
			["bandwidth_mbps", 1_000_001],
			["bandwidth_mbps", "500"],
			["traffic_quota_gb", -1],
			["traffic_reset_day", 0],
			["traffic_reset_day", 32],
			["traffic_reset_day", "1"],
		] as const) {
			const res = await patchBilling({
				cost_amount_cny: null,
				paid_at: null,
				renews_at: null,
				[key]: value,
			});
			expect(res.status).toBe(400);
			expect(((await res.json()) as { error: string }).error).toContain(key);
		}
	});

	test("PATCH /api/hosts/:id/billing → 404 on an unknown host", async () => {
		const res = await fetch(`${BASE}/api/hosts/nonexistent-billing-host/billing`, {
			method: "PATCH",
			headers: writeHeaders(),
			body: JSON.stringify({
				cost_amount_cny: 365,
				paid_at: "2026-01-01",
				renews_at: "2027-01-01",
			}),
		});
		expect(res.status).toBe(404);
	});

	test("PATCH /api/hosts/:id/billing → the read key cannot write", async () => {
		await registerHost();
		const res = await patchBilling(
			{
				cost_amount_cny: 365,
				paid_at: "2026-01-01",
				renews_at: "2027-01-01",
			},
			"read",
		);
		expect(res.status).toBe(403);
	});

	test("CRUD /api/hosts/:id/contract and GET/DELETE /api/hosts/:id/billing", async () => {
		await registerHost();
		const hid = hashHostId(HID);

		const putRes = await fetch(`${BASE}/api/hosts/${hid}/contract`, {
			method: "PUT",
			headers: writeHeaders(),
			body: JSON.stringify({
				cost_amount_cny: 365,
				paid_at: "2026-01-01",
				renews_at: "2027-01-01",
				bandwidth_mbps: 1000,
				traffic_quota_gb: 500,
				traffic_reset_day: 1,
			}),
		});
		expect(putRes.status).toBe(200);
		expect(await putRes.json()).toEqual({
			cost_amount_cny: 365,
			paid_at: "2026-01-01",
			renews_at: "2027-01-01",
			bandwidth_mbps: 1000,
			traffic_quota_gb: 500,
			traffic_reset_day: 1,
		});

		const patchRes = await fetch(`${BASE}/api/hosts/${hid}/contract`, {
			method: "PATCH",
			headers: writeHeaders(),
			body: JSON.stringify({ bandwidth_mbps: 2500 }),
		});
		expect(patchRes.status).toBe(200);
		expect(await patchRes.json()).toEqual({
			cost_amount_cny: 365,
			paid_at: "2026-01-01",
			renews_at: "2027-01-01",
			bandwidth_mbps: 2500,
			traffic_quota_gb: 500,
			traffic_reset_day: 1,
		});

		const getContractRes = await fetch(`${BASE}/api/hosts/${hid}/contract`, {
			headers: readHeaders(),
		});
		expect(getContractRes.status).toBe(200);
		expect(await getContractRes.json()).toMatchObject({ bandwidth_mbps: 2500 });

		const getBillingRes = await fetch(`${BASE}/api/hosts/${hid}/billing`, {
			headers: readHeaders(),
		});
		expect(getBillingRes.status).toBe(200);
		expect(await getBillingRes.json()).toMatchObject({ cost_amount_cny: 365 });

		const delContractRes = await fetch(`${BASE}/api/hosts/${hid}/contract`, {
			method: "DELETE",
			headers: writeHeaders(),
		});
		expect(delContractRes.status).toBe(204);

		const delBillingRes = await fetch(`${BASE}/api/hosts/${hid}/billing`, {
			method: "DELETE",
			headers: writeHeaders(),
		});
		expect(delBillingRes.status).toBe(204);
	});
});
