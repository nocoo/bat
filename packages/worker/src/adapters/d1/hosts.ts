// D1-backed HostsRepository. SQL lifted verbatim from
// `routes/{hosts,host-detail,monitoring,live,fleet-status}.ts` and
// `lib/resolve-host.ts`. Pure status / sparkline derivation stays in
// the routes (which still own the wire-DTO shape) or in `services/`.

import {
	type BillingFields,
	type ContractFields,
	type DeletedHostItem,
	hashHostId,
} from "@bat/shared";

import { publicAddressLiteral, resolvePublicAddresses } from "../../lib/public-address.js";
import type {
	AlertReadRow,
	HostDetailRow,
	HostInventoryUpdate,
	HostOverviewRow,
	HostSparklineRow,
	HostsRepository,
	HostStatusRow,
	HostTier2Inventory,
	MonitoringHostSnapshot,
} from "../../repos/types.js";

const HOST_OVERVIEW_COLUMNS =
	"host_id, hostname, os, kernel, arch, cpu_model, boot_time, last_seen, cpu_logical, cpu_physical, mem_total_bytes, virtualization, public_ip, public_ip_v4, public_ip_v6, probe_version, description, renews_at, cost_amount_cny, paid_at, bandwidth_mbps, traffic_quota_gb, traffic_reset_day, latest_disk_json, latest_uptime_seconds, latest_cpu_usage_pct, latest_mem_used_pct, latest_cpu_load1, latest_swap_used_pct, latest_net_rx_bytes, latest_net_tx_bytes";

const HOST_STATUS_COLUMNS = "host_id, hostname, last_seen, latest_uptime_seconds";

const HOST_DETAIL_COLUMNS =
	"host_id, hostname, os, kernel, arch, cpu_model, boot_time, last_seen, probe_version, cpu_logical, cpu_physical, mem_total_bytes, swap_total_bytes, virtualization, net_interfaces, disks, boot_mode, timezone, dns_resolvers, dns_search, public_ip, public_ip_v4, public_ip_v6, description, top_processes_json, top_processes_ts, latest_disk_json, latest_uptime_seconds, latest_cpu_usage_pct, latest_mem_used_pct, latest_cpu_load1, latest_swap_used_pct, latest_net_rx_bytes, latest_net_tx_bytes, cost_amount_cny, paid_at, renews_at, bandwidth_mbps, traffic_quota_gb, traffic_reset_day";

export class D1HostsRepository implements HostsRepository {
	private readonly db: D1Database;

	constructor(db: D1Database) {
		this.db = db;
	}

	async isDeleted(hostId: string): Promise<boolean> {
		return (
			(await this.db
				.prepare("SELECT 1 FROM deleted_hosts WHERE host_id = ?")
				.bind(hostId)
				.first()) !== null
		);
	}

	async listDeletedHosts(): Promise<DeletedHostItem[]> {
		const result = await this.db
			.prepare(
				"SELECT host_id, deleted_at FROM deleted_hosts ORDER BY deleted_at DESC, host_id ASC",
			)
			.all<DeletedHostItem>();
		return result.results;
	}

	async deleteHost(hostId: string, nowSeconds: number): Promise<void> {
		await this.db.batch([
			this.db
				.prepare(
					"INSERT INTO deleted_hosts(host_id, deleted_at) VALUES (?, ?) ON CONFLICT(host_id) DO NOTHING",
				)
				.bind(hostId, nowSeconds),
			this.db
				.prepare(
					`UPDATE tags SET owner_host_id = NULL WHERE owner_host_id = ? AND (
				EXISTS (SELECT 1 FROM host_tags WHERE tag_id = tags.id AND host_id != tags.owner_host_id)
				OR EXISTS (SELECT 1 FROM agent_tags JOIN agents ON agents.id = agent_tags.agent_id WHERE tag_id = tags.id AND (agents.host_id IS NULL OR agents.host_id != tags.owner_host_id))
				OR EXISTS (SELECT 1 FROM asset_tags JOIN assets ON assets.id = asset_tags.asset_id WHERE tag_id = tags.id AND (assets.host_id IS NULL OR assets.host_id != tags.owner_host_id))
			)`,
				)
				.bind(hostId),
			...[
				"metrics_raw",
				"metrics_hourly",
				"tier2_snapshots",
				"alert_states",
				"alert_pending",
				"agents",
				"assets",
			].map((table) => this.db.prepare(`DELETE FROM ${table} WHERE host_id = ?`).bind(hostId)),
			this.db.prepare("DELETE FROM workstation_connectivity WHERE server_id = ?").bind(hostId),
			this.db.prepare("DELETE FROM connect_requests WHERE server_id = ?").bind(hostId),
			this.db.prepare("DELETE FROM hosts WHERE host_id = ?").bind(hostId),
		]);
	}

	async registerHost(hostId: string): Promise<boolean> {
		const result = await this.db
			.prepare("DELETE FROM deleted_hosts WHERE host_id = ?")
			.bind(hostId)
			.run();
		return result.meta.changes > 0;
	}

	async probe(): Promise<void> {
		await this.db.prepare("SELECT 1 AS probe").first();
	}

	async listActiveHostIds(): Promise<{ host_id: string }[]> {
		const result = await this.db
			.prepare("SELECT host_id FROM hosts WHERE is_active = 1")
			.all<{ host_id: string }>();
		return result.results;
	}

	async findActiveHostIdByHid(hid: string): Promise<string | null> {
		const row = await this.db
			.prepare(
				`SELECT host_id FROM hosts
WHERE (host_id = ? OR hid = ?) AND is_active = 1
ORDER BY CASE WHEN host_id = ? THEN 0 ELSE 1 END
LIMIT 1`,
			)
			.bind(hid, hid, hid)
			.first<{ host_id: string }>();
		return row?.host_id ?? null;
	}

	async backfillHid(hostId: string, hid: string): Promise<void> {
		await this.db
			.prepare("UPDATE hosts SET hid = ? WHERE host_id = ? AND hid IS NULL")
			.bind(hid, hostId)
			.run();
	}

	async listAllHostIdsWithActive(): Promise<{ host_id: string; is_active: number }[]> {
		const result = await this.db
			.prepare("SELECT host_id, is_active FROM hosts")
			.all<{ host_id: string; is_active: number }>();
		return result.results;
	}

	async getActiveFlag(hostId: string): Promise<{ host_id: string; is_active: number } | null> {
		const row = await this.db
			.prepare("SELECT host_id, is_active FROM hosts WHERE host_id = ?")
			.bind(hostId)
			.first<{ host_id: string; is_active: number }>();
		return row ? { host_id: row.host_id, is_active: row.is_active } : null;
	}

	async listOverviewRows(): Promise<HostOverviewRow[]> {
		const result = await this.db
			.prepare(`SELECT ${HOST_OVERVIEW_COLUMNS} FROM hosts WHERE is_active = 1`)
			.all<HostOverviewRow>();
		return result.results.map((row) => ({ ...row, ...resolvePublicAddresses(row) }));
	}

	async listStatusRows(): Promise<HostStatusRow[]> {
		const result = await this.db
			.prepare(`SELECT ${HOST_STATUS_COLUMNS} FROM hosts WHERE is_active = 1`)
			.all<HostStatusRow>();
		return result.results;
	}

	async getDetailRow(hostId: string): Promise<HostDetailRow | null> {
		const row = await this.db
			.prepare(`SELECT ${HOST_DETAIL_COLUMNS} FROM hosts WHERE host_id = ? AND is_active = 1`)
			.bind(hostId)
			.first<HostDetailRow>();
		if (!row) {
			return null;
		}
		return { ...row, ...resolvePublicAddresses(row) };
	}

	async getStatusRow(hostId: string): Promise<HostStatusRow | null> {
		return this.db
			.prepare(`SELECT ${HOST_STATUS_COLUMNS} FROM hosts WHERE host_id = ? AND is_active = 1`)
			.bind(hostId)
			.first<HostStatusRow>();
	}

	async getMonitoringHostSnapshot(hostId: string): Promise<MonitoringHostSnapshot | null> {
		const row = await this.db
			.prepare(
				`SELECT host_id, hostname, last_seen, latest_uptime_seconds,
	(SELECT json_group_array(json_object(
		'host_id', host_id, 'severity', severity, 'rule_id', rule_id,
		'message', message, 'value', value, 'triggered_at', triggered_at
	)) FROM alert_states WHERE host_id = h.host_id) AS alerts_json,
	(SELECT json_group_array(port) FROM port_allowlist WHERE host_id = h.host_id) AS ports_json,
	(SELECT json_group_array(t.name) FROM host_tags ht JOIN tags t ON ht.tag_id = t.id WHERE ht.host_id = h.host_id) AS tags_json
FROM hosts h
WHERE h.host_id = ? AND h.is_active = 1`,
			)
			.bind(hostId)
			.first<
				HostStatusRow & {
					alerts_json: string | null;
					ports_json: string | null;
					tags_json: string | null;
				}
			>();
		if (!row) {
			return null;
		}
		const alerts = row.alerts_json ? (JSON.parse(row.alerts_json) as AlertReadRow[]) : [];
		const ports = row.ports_json ? (JSON.parse(row.ports_json) as number[]) : [];
		const tags = row.tags_json ? (JSON.parse(row.tags_json) as string[]) : [];
		return {
			host: {
				host_id: row.host_id,
				hostname: row.hostname,
				last_seen: row.last_seen,
				latest_uptime_seconds: row.latest_uptime_seconds,
			},
			alerts,
			allowedPorts: new Set(ports),
			tags,
		};
	}

	async listSparklineRowsSince(
		hostIds: string[],
		sinceSeconds: number,
	): Promise<HostSparklineRow[]> {
		if (hostIds.length === 0) {
			return [];
		}
		const placeholders = hostIds.map(() => "?").join(", ");
		const result = await this.db
			.prepare(
				`SELECT host_id, hour_ts as ts, cpu_usage_avg as cpu, mem_used_pct_avg as mem,
	cpu_load1_avg as load1,
	CASE WHEN net_rx_bytes_avg IS NOT NULL AND net_tx_bytes_avg IS NOT NULL
		THEN net_rx_bytes_avg + net_tx_bytes_avg ELSE NULL END as net
FROM metrics_hourly
WHERE host_id IN (${placeholders}) AND hour_ts >= ?
ORDER BY host_id, hour_ts ASC`,
			)
			.bind(...hostIds, sinceSeconds)
			.all<HostSparklineRow>();
		return result.results;
	}

	async upsertIdentity(params: {
		hostId: string;
		hostname: string;
		os: string;
		kernel: string;
		arch: string;
		cpuModel: string;
		bootTime: number;
		probeVersion: string | null;
		nowSeconds: number;
	}): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO hosts (host_id, hostname, os, kernel, arch, cpu_model, boot_time, last_seen, identity_updated_at, probe_version, hid)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(host_id) DO UPDATE SET
  hostname = excluded.hostname,
  os = excluded.os,
  kernel = excluded.kernel,
  arch = excluded.arch,
  cpu_model = excluded.cpu_model,
  boot_time = excluded.boot_time,
  last_seen = excluded.last_seen,
  identity_updated_at = excluded.identity_updated_at,
  probe_version = excluded.probe_version,
  hid = COALESCE(hosts.hid, excluded.hid)`,
			)
			.bind(
				params.hostId,
				params.hostname,
				params.os,
				params.kernel,
				params.arch,
				params.cpuModel,
				params.bootTime,
				params.nowSeconds,
				params.nowSeconds,
				params.probeVersion,
				hashHostId(params.hostId),
			)
			.run();
	}

	async updateInventory(hostId: string, fields: HostInventoryUpdate): Promise<void> {
		const clauses: string[] = [];
		const values: unknown[] = [];
		if ("cpu_logical" in fields) {
			clauses.push("cpu_logical = ?");
			values.push(fields.cpu_logical);
		}
		if ("cpu_physical" in fields) {
			clauses.push("cpu_physical = ?");
			values.push(fields.cpu_physical);
		}
		if ("mem_total_bytes" in fields) {
			clauses.push("mem_total_bytes = ?");
			values.push(fields.mem_total_bytes);
		}
		if ("swap_total_bytes" in fields) {
			clauses.push("swap_total_bytes = ?");
			values.push(fields.swap_total_bytes);
		}
		if ("virtualization" in fields) {
			clauses.push("virtualization = ?");
			values.push(fields.virtualization);
		}
		if ("net_interfaces" in fields) {
			clauses.push("net_interfaces = ?");
			values.push(JSON.stringify(fields.net_interfaces));
		}
		if ("disks" in fields) {
			clauses.push("disks = ?");
			values.push(JSON.stringify(fields.disks));
		}
		if ("boot_mode" in fields) {
			clauses.push("boot_mode = ?");
			values.push(fields.boot_mode);
		}
		// A per-family observation makes the stored families the source of truth:
		// `public_ip` is re-derived from them below, so a probe whose own preference
		// went stale can never contradict what was actually observed. A family the
		// payload does not mention keeps its stored value — and a stored legacy
		// address still fills the family it parses as.
		const derivesPreferred = "public_ip_v4" in fields || "public_ip_v6" in fields;
		if (derivesPreferred) {
			const current = await this.readPublicAddresses(hostId);
			const resolved = resolvePublicAddresses(current);
			// A family the payload does not mention keeps the stored value, and a
			// stored legacy address still fills the family it parses as. A family the
			// payload does mention is taken as-is, including an explicit null.
			const v4 =
				"public_ip_v4" in fields
					? publicAddressLiteral(fields.public_ip_v4, "v4")
					: resolved.public_ip_v4;
			const v6 =
				"public_ip_v6" in fields
					? publicAddressLiteral(fields.public_ip_v6, "v6")
					: resolved.public_ip_v6;
			clauses.push("public_ip_v4 = ?");
			values.push(v4);
			clauses.push("public_ip_v6 = ?");
			values.push(v6);
			clauses.push("public_ip = ?");
			values.push(v4 ?? v6);
		} else if ("public_ip" in fields) {
			clauses.push("public_ip = ?");
			values.push(fields.public_ip);
		}
		if (clauses.length === 0) {
			return;
		}
		await this.db
			.prepare(`UPDATE hosts SET ${clauses.join(", ")} WHERE host_id = ?`)
			.bind(...values, hostId)
			.run();
	}

	/** The stored address columns, for resolving a family before writing it. */
	private async readPublicAddresses(hostId: string): Promise<{
		public_ip: string | null;
		public_ip_v4: string | null;
		public_ip_v6: string | null;
	}> {
		const row = await this.db
			.prepare("SELECT public_ip, public_ip_v4, public_ip_v6 FROM hosts WHERE host_id = ?")
			.bind(hostId)
			.first<{
				public_ip: string | null;
				public_ip_v4: string | null;
				public_ip_v6: string | null;
			}>();
		return row ?? { public_ip: null, public_ip_v4: null, public_ip_v6: null };
	}

	async updateTier2Inventory(hostId: string, fields: HostTier2Inventory): Promise<void> {
		const clauses: string[] = [];
		const values: unknown[] = [];
		if ("timezone" in fields) {
			clauses.push("timezone = ?");
			values.push(fields.timezone);
		}
		if ("dns_resolvers" in fields) {
			clauses.push("dns_resolvers = ?");
			values.push(JSON.stringify(fields.dns_resolvers));
		}
		if ("dns_search" in fields) {
			clauses.push("dns_search = ?");
			values.push(JSON.stringify(fields.dns_search));
		}
		if (clauses.length === 0) {
			return;
		}
		await this.db
			.prepare(`UPDATE hosts SET ${clauses.join(", ")} WHERE host_id = ?`)
			.bind(...values, hostId)
			.run();
	}

	async updateDescription(hostId: string, description: string | null): Promise<void> {
		await this.db
			.prepare("UPDATE hosts SET description = ? WHERE host_id = ?")
			.bind(description, hostId)
			.run();
	}

	async updateBilling(hostId: string, fields: BillingFields & ContractFields): Promise<void> {
		await this.db
			.prepare(
				"UPDATE hosts SET cost_amount_cny = ?, paid_at = ?, renews_at = ?, bandwidth_mbps = ?, traffic_quota_gb = ?, traffic_reset_day = ? WHERE host_id = ?",
			)
			.bind(
				fields.cost_amount_cny,
				fields.paid_at,
				fields.renews_at,
				fields.bandwidth_mbps,
				fields.traffic_quota_gb,
				fields.traffic_reset_day,
				hostId,
			)
			.run();
	}

	async ensureExists(hostId: string, hostname: string, nowSeconds: number): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO hosts (host_id, hostname, last_seen, hid)
VALUES (?, ?, ?, ?)
ON CONFLICT(host_id) DO NOTHING`,
			)
			.bind(hostId, hostname, nowSeconds, hashHostId(hostId))
			.run();
	}

	async touchLastSeen(hostId: string, nowSeconds: number): Promise<void> {
		await this.db
			.prepare("UPDATE hosts SET last_seen = ? WHERE host_id = ?")
			.bind(nowSeconds, hostId)
			.run();
	}
}
