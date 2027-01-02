import type {
	WorkstationAuthorizeInput,
	WorkstationAuthorizeResult,
	WorkstationRecord,
} from "@bat/shared";

import { environmentUrl } from "./environment";
// MVVM "Model" layer — thin fetch wrapper around the Worker /api/* routes.
//
// All HTTP verbs share a single `request` helper so error handling and
// JSON encoding live in exactly one place. Splitting GET params into a
// dedicated argument keeps callers honest about query strings vs. bodies
// and makes URL construction trivially testable.

export class ApiError extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.name = "ApiError";
		this.status = status;
	}
}

/** Append `params` to `path` as a query string. Pure / testable. */
export function buildUrl(path: string, params?: Record<string, string>): string {
	if (!params) {
		return path;
	}
	const qs = new URLSearchParams(params).toString();
	return qs ? `${path}?${qs}` : path;
}

interface RequestOptions {
	body?: unknown;
	params?: Record<string, string>;
	management?: boolean;
}

async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
	const hasBody = opts.body !== undefined;
	const headers: Record<string, string> = {};
	if (hasBody) headers["Content-Type"] = "application/json";
	if (opts.management) headers["X-Bat-Management"] = "1";
	const res = await fetch(environmentUrl(buildUrl(path, opts.params)), {
		method,
		headers: Object.keys(headers).length ? headers : undefined,
		body: hasBody ? JSON.stringify(opts.body) : undefined,
		...(opts.management
			? ({ credentials: "same-origin", cache: "no-store", redirect: "error" } as const)
			: {}),
	});
	if (!res.ok) {
		throw new ApiError(res.status, `API error: ${res.status}`);
	}
	if (res.status === 204) {
		return null as T;
	}
	return res.json() as Promise<T>;
}

export const getAPI = <T>(path: string, params?: Record<string, string>): Promise<T> =>
	request<T>("GET", path, { params });

export const postAPI = <T>(path: string, body?: unknown): Promise<T> =>
	request<T>("POST", path, { body });

export const putAPI = <T>(path: string, body?: unknown): Promise<T> =>
	request<T>("PUT", path, { body });

export const patchAPI = <T>(path: string, body?: unknown): Promise<T> =>
	request<T>("PATCH", path, { body });

export const deleteAPI = (path: string): Promise<void> => request<void>("DELETE", path);

export const deleteHostAPI = (id: string, confirmHostId: string): Promise<{ ok: true }> =>
	request("DELETE", `/api/hosts/${encodeURIComponent(id)}`, {
		body: { confirm_host_id: confirmHostId },
		management: true,
	});

export const registerHostAPI = (hostId: string): Promise<{ ok: true }> =>
	request("POST", `/api/hosts/${encodeURIComponent(hostId)}/register`, {
		body: { confirm_host_id: hostId },
		management: true,
	});

export const authorizeWorkstationAPI = (
	input: WorkstationAuthorizeInput,
): Promise<WorkstationAuthorizeResult> =>
	request("POST", "/api/workstation-auth/authorize", { body: input, management: true });

export const deleteWorkstationAPI = (id: string): Promise<{ ok: true }> =>
	request("DELETE", `/api/workstations/${encodeURIComponent(id)}`, { management: true });

export const approveWorkstationPairAPI = (
	pairingCode: string,
): Promise<{ ok: true; name: string; installation_id: string }> =>
	request("POST", "/api/workstations/pair", {
		body: { pairing_code: pairingCode },
		management: true,
	});

export const renameWorkstationAPI = (id: string, name: string): Promise<WorkstationRecord> =>
	request("PATCH", `/api/workstations/${encodeURIComponent(id)}`, {
		body: { name },
		management: true,
	});
