// GET /api/alerts — list all active alerts with hostname
import type { AlertItem } from "@bat/shared";
import { hashHostId } from "@bat/shared";
import type { Context } from "hono";

import type { AppEnv } from "../types.js";

export async function alertsListRoute(c: Context<AppEnv>) {
	c.header("Cache-Control", "no-store");
	const rows = await c.var.repos.alerts.listActiveJoinedHosts();

	const items: AlertItem[] = [];
	for (const row of rows) {
		items.push({
			...row,
			hid: hashHostId(row.host_id),
			severity: row.severity as AlertItem["severity"],
		});
	}

	return c.json(items);
}
