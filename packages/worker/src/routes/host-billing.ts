// Billing and network contract CRUD routes for a host:
// - GET/PATCH/DELETE /api/hosts/:id/billing
// - GET/PUT/PATCH/DELETE /api/hosts/:id/contract
import {
	EMPTY_HOST_CONTRACT,
	extractHostContract,
	validateBillingInput,
	validateContractPatch,
	validateContractReplace,
} from "@bat/shared";
import type { Context } from "hono";

import { resolveHostRecord } from "../lib/resolve-host.js";
import type { AppEnv } from "../types.js";

type HostBillingParam = "/api/hosts/:id/billing" | "/api/hosts/:id/contract";

async function resolveActiveHost(c: Context<AppEnv, HostBillingParam>) {
	const idParam = c.var.connectServerId ?? c.req.param("id");
	const host = await resolveHostRecord(c.var.repos.hosts, idParam);
	if (!host) return { error: c.json({ error: "Host not found" }, 404) } as const;
	if (!host.is_active) return { error: c.json({ error: "Host is retired" }, 403) } as const;
	return { hostId: host.host_id } as const;
}

export async function hostContractGetRoute(c: Context<AppEnv, HostBillingParam>) {
	const resolved = await resolveActiveHost(c);
	if ("error" in resolved) return resolved.error;
	const detail = await c.var.repos.hosts.getDetailRow(resolved.hostId);
	if (!detail) return c.json({ error: "Host not found" }, 404);
	return c.json(extractHostContract(detail));
}

export const hostBillingGetRoute = hostContractGetRoute;

export async function hostBillingPatchRoute(c: Context<AppEnv, "/api/hosts/:id/billing">) {
	const resolved = await resolveActiveHost(c);
	if ("error" in resolved) return resolved.error;

	const body = await c.req.json().catch(() => null);
	const parsed = validateBillingInput(body);
	if (!parsed.ok) {
		return c.json({ error: parsed.error }, 400);
	}

	await c.var.repos.hosts.updateBilling(resolved.hostId, parsed.value);

	return c.body(null, 204);
}

export async function hostContractPutRoute(c: Context<AppEnv, "/api/hosts/:id/contract">) {
	const resolved = await resolveActiveHost(c);
	if ("error" in resolved) return resolved.error;

	const body = await c.req.json().catch(() => null);
	const parsed = validateContractReplace(body);
	if (!parsed.ok) {
		return c.json({ error: parsed.error }, 400);
	}

	await c.var.repos.hosts.updateBilling(resolved.hostId, parsed.value);
	return c.json(parsed.value);
}

export async function hostContractPatchRoute(c: Context<AppEnv, "/api/hosts/:id/contract">) {
	const resolved = await resolveActiveHost(c);
	if ("error" in resolved) return resolved.error;

	const detail = await c.var.repos.hosts.getDetailRow(resolved.hostId);
	if (!detail) return c.json({ error: "Host not found" }, 404);

	const body = await c.req.json().catch(() => null);
	const parsed = validateContractPatch(body, extractHostContract(detail));
	if (!parsed.ok) {
		return c.json({ error: parsed.error }, 400);
	}

	await c.var.repos.hosts.updateBilling(resolved.hostId, parsed.value);
	return c.json(parsed.value);
}

export async function hostContractDeleteRoute(c: Context<AppEnv, HostBillingParam>) {
	const resolved = await resolveActiveHost(c);
	if ("error" in resolved) return resolved.error;

	await c.var.repos.hosts.updateBilling(resolved.hostId, EMPTY_HOST_CONTRACT);
	return c.body(null, 204);
}

export const hostBillingDeleteRoute = hostContractDeleteRoute;
