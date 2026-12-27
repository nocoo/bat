import { hashHostId } from "@bat/shared";

import type { HostsRepository } from "../repos/types.js";

const HID_RE = /^[0-9a-f]{8}$/;

export function isOpaqueHid(id: string): boolean {
	return HID_RE.test(id);
}

export async function resolveHostIdByHash(
	repo: HostsRepository,
	id: string,
): Promise<string | null> {
	if (!isOpaqueHid(id)) {
		return id;
	}
	const indexed = await repo.findActiveHostIdByHid(id);
	if (indexed) {
		return indexed;
	}
	// Fallback for rows seeded directly in SQL or before first post-migration ingest.
	const rows = await repo.listActiveHostIds();
	const exact = rows.find((row) => row.host_id === id);
	if (exact) {
		await repo.backfillHid(exact.host_id, hashHostId(exact.host_id));
		return exact.host_id;
	}
	for (const row of rows) {
		if (hashHostId(row.host_id) === id) {
			await repo.backfillHid(row.host_id, id);
			return row.host_id;
		}
	}
	return null;
}

export async function resolveHostRecord(
	repo: HostsRepository,
	id: string,
): Promise<{ host_id: string; is_active: number } | null> {
	if (!isOpaqueHid(id)) {
		return repo.getActiveFlag(id);
	}
	const exact = await repo.getActiveFlag(id);
	if (exact) return exact;
	const rows = await repo.listAllHostIdsWithActive();
	for (const row of rows) {
		if (hashHostId(row.host_id) === id) {
			return row;
		}
	}
	return null;
}
