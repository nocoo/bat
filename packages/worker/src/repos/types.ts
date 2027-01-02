// Domain repository contracts. Implementations live in `adapters/d1/`.
//
// Each repo's methods are filled in by its own atomic commit (C2–C11);
// this file declares the slots and bundles them as `Repositories` so
// `c.var.repos` and the cron `createD1Repositories(env.DB)` factory can
// be wired before any individual repo lands.
//
// Acceptance contract for the wider refactor (docs/20-d1-to-kv-migration.md
// v6 §3.4): once C11 ships, no SQL/`c.env.DB`/`db.prepare` reference exists
// outside `adapters/d1/**`. Routes/middleware/cron consume only these
// interfaces.

import type {
	AgentHeartbeatEntry,
	AgentHeartbeatResponse,
	AgentItem,
	AgentRow,
	AllowedPort,
	AssetItem,
	AssetMapResponse,
	AssetRow,
	AssetsOverview,
	BillingFields,
	BindingItem,
	CliTokenRow,
	CliTokenScope,
	ContractFields,
	DeletedHostItem,
	EventRow,
	HostTag,
	MetricsDataPoint,
	MetricsPayload,
	RetentionDays,
	Tier2Payload,
	Tier2Snapshot,
	WebhookConfigRow,
} from "@bat/shared";

import type { ConnectProductsRepository } from "./connect-products.js";
import type { ConnectRepository } from "./connect.js";
import type { WorkstationsRepository } from "./workstations.js";

/**
 * Host inventory + read/write surface. Powers the host overview/detail/
 * status routes, the four `/api/monitoring/*` endpoints, the `/api/live`
 * DB probe, `/api/fleet/status`, the `host_id` / `hid` cross-route
 * resolver, and the host-side write paths (`/api/identity` upsert,
 * tier2 ensure-exists + last_seen + slow-drift inventory,
 * `/api/hosts/:id/description` PATCH). The metrics raw insert is
 * batched with a host upsert via `MetricsRepository.insertRawWithHostUpsert`,
 * which composes both repos' SQL into a single `db.batch` for atomicity.
 */
export interface HostsRepository {
	isDeleted(hostId: string): Promise<boolean>;
	listDeletedHosts(): Promise<DeletedHostItem[]>;
	deleteHost(hostId: string, nowSeconds: number): Promise<void>;
	registerHost(hostId: string): Promise<boolean>;
	/** SELECT 1 — used by `/api/live` to confirm the binding is reachable. */
	probe(): Promise<void>;

	/** Active-host scan; fallback when `hid` has not been backfilled yet. */
	listActiveHostIds(): Promise<{ host_id: string }[]>;

	/** Indexed O(1) active-host lookup matching literal host_id or `hid`. */
	findActiveHostIdByHid(hid: string): Promise<string | null>;

	/** Populate the deterministic `hid` column on a legacy host row where it is NULL. */
	backfillHid(hostId: string, hid: string): Promise<void>;

	/** All-hosts scan (active + retired); used by routes that need to 403 a
	 *  known-but-retired host. */
	listAllHostIdsWithActive(): Promise<{ host_id: string; is_active: number }[]>;

	/** Look up a single host's `(host_id, is_active)` by raw host_id. */
	getActiveFlag(hostId: string): Promise<{ host_id: string; is_active: number } | null>;

	/** Active-host inventory used by `/api/hosts` list. */
	listOverviewRows(): Promise<HostOverviewRow[]>;

	/** Active-host inventory used by `/api/fleet/status` and the four
	 *  monitoring routes (only the small status-derivation columns). */
	listStatusRows(): Promise<HostStatusRow[]>;

	/** Single active host with the full inventory required by
	 *  `/api/hosts/:id`. Returns null when missing or retired. */
	getDetailRow(hostId: string): Promise<HostDetailRow | null>;

	/** Single active host with just the columns the monitoring host-detail
	 *  route needs. Returns null when missing or retired. */
	getStatusRow(hostId: string): Promise<HostStatusRow | null>;

	/** Single-query snapshot for `GET /api/monitoring/hosts/:id`: active host
	 *  row plus its alerts, allowlisted ports, and tag names. */
	getMonitoringHostSnapshot(hostId: string): Promise<MonitoringHostSnapshot | null>;

	/** 24h hourly sparkline rows for the hosts list. */
	listSparklineRowsSince(hostIds: string[], sinceSeconds: number): Promise<HostSparklineRow[]>;

	/** Upsert host identity (hostname/os/kernel/arch/cpu_model/boot_time +
	 *  last_seen + identity_updated_at + probe_version) used by `/api/identity`.
	 *  ON CONFLICT(host_id) refreshes all listed columns. */
	upsertIdentity(params: {
		hostId: string;
		hostname: string;
		os: string;
		kernel: string;
		arch: string;
		cpuModel: string;
		bootTime: number;
		probeVersion: string | null;
		nowSeconds: number;
	}): Promise<void>;
	/** Partial update of inventory columns. Caller passes only fields that
	 *  were present on the wire. Empty `fields` is a no-op. */
	updateInventory(hostId: string, fields: HostInventoryUpdate): Promise<void>;
	/** Partial update of tier-2 slow-drift inventory (timezone / dns_*).
	 *  Empty `fields` is a no-op. */
	updateTier2Inventory(hostId: string, fields: HostTier2Inventory): Promise<void>;
	/** Update the host's free-form description (or clear it with null). */
	updateDescription(hostId: string, description: string | null): Promise<void>;
	/** Replace the host's billing and contract inputs. The billing trio moves
	 *  together (all set or all null); the three contract fields are
	 *  independent of it and of each other. */
	updateBilling(hostId: string, fields: BillingFields & ContractFields): Promise<void>;
	/** Ensure a host row exists for FK targets (no last_seen bump if it
	 *  already does). Used by `/api/tier2` before its alert/inventory
	 *  writes. `nowSeconds` is only consumed on the first-seen path. */
	ensureExists(hostId: string, hostname: string, nowSeconds: number): Promise<void>;
	/** Refresh `last_seen` for an existing host. Used by `/api/tier2`
	 *  after a fresh snapshot is inserted. */
	touchLastSeen(hostId: string, nowSeconds: number): Promise<void>;
}

export interface MonitoringHostSnapshot {
	host: HostStatusRow;
	alerts: AlertReadRow[];
	allowedPorts: Set<number>;
	tags: string[];
}

/** Optional fields touched by `POST /api/identity` inventory merge. Each
 *  field corresponds to a wire-payload key; absence means "leave unchanged". */
export interface HostInventoryUpdate {
	cpu_logical?: number | null;
	cpu_physical?: number | null;
	mem_total_bytes?: number | null;
	swap_total_bytes?: number | null;
	virtualization?: string | null;
	net_interfaces?: unknown;
	disks?: unknown;
	boot_mode?: string | null;
	public_ip?: string | null;
	public_ip_v4?: string | null;
	public_ip_v6?: string | null;
}

/** Optional fields touched by `POST /api/tier2` slow-drift inventory merge. */
export interface HostTier2Inventory {
	timezone?: string | null;
	dns_resolvers?: unknown;
	dns_search?: unknown;
}

/** Subset of `hosts` columns required by the `/api/hosts` overview list. */
export interface HostOverviewRow {
	host_id: string;
	hostname: string;
	os: string | null;
	kernel: string | null;
	arch: string | null;
	cpu_model: string | null;
	boot_time: number | null;
	last_seen: number;
	cpu_logical: number | null;
	cpu_physical: number | null;
	mem_total_bytes: number | null;
	virtualization: string | null;
	public_ip: string | null;
	public_ip_v4: string | null;
	public_ip_v6: string | null;
	probe_version: string | null;
	/** Free-text note about the host (at most 200 characters). */
	description: string | null;
	/** Next payment / expiry date (`YYYY-MM-DD`). */
	renews_at: string | null;
	/** Amount paid for the current period, in yuan. */
	cost_amount_cny: number | null;
	/** Last payment date (`YYYY-MM-DD`). */
	paid_at: string | null;
	/** Port bandwidth as entered, in Mbps. Null when unset. */
	bandwidth_mbps: number | null;
	/** Monthly traffic allowance, in GB. Null when unset. */
	traffic_quota_gb: number | null;
	/** Calendar day of month the traffic counter resets (1-31). Null when
	 *  unset. */
	traffic_reset_day: number | null;
	latest_disk_json: string | null;
	latest_uptime_seconds: number | null;
	latest_cpu_usage_pct: number | null;
	latest_mem_used_pct: number | null;
	latest_cpu_load1: number | null;
	latest_swap_used_pct: number | null;
	latest_net_rx_bytes: number | null;
	latest_net_tx_bytes: number | null;
}

/** Subset used for status derivation (fleet + monitoring). */
export interface HostStatusRow {
	host_id: string;
	hostname: string;
	last_seen: number;
	latest_uptime_seconds: number | null;
}

/** Full row required by `/api/hosts/:id` detail. */
export interface HostDetailRow {
	host_id: string;
	hostname: string;
	os: string | null;
	kernel: string | null;
	arch: string | null;
	cpu_model: string | null;
	boot_time: number | null;
	last_seen: number;
	probe_version: string | null;
	cpu_logical: number | null;
	cpu_physical: number | null;
	mem_total_bytes: number | null;
	swap_total_bytes: number | null;
	virtualization: string | null;
	net_interfaces: string | null;
	disks: string | null;
	boot_mode: string | null;
	timezone: string | null;
	dns_resolvers: string | null;
	dns_search: string | null;
	public_ip: string | null;
	public_ip_v4: string | null;
	public_ip_v6: string | null;
	description: string | null;
	/** Amount paid for the current period, in yuan. */
	cost_amount_cny: number | null;
	/** Last payment date (`YYYY-MM-DD`). */
	paid_at: string | null;
	/** Next payment / expiry date (`YYYY-MM-DD`). */
	renews_at: string | null;
	/** Port bandwidth as entered, in Mbps. Null when unset. */
	bandwidth_mbps: number | null;
	/** Monthly traffic allowance, in GB. Null when unset. */
	traffic_quota_gb: number | null;
	/** Calendar day of month the traffic counter resets (1-31). Null when
	 *  unset. */
	traffic_reset_day: number | null;
	top_processes_json: string | null;
	top_processes_ts: number | null;
	latest_disk_json: string | null;
	latest_uptime_seconds: number | null;
	latest_cpu_usage_pct: number | null;
	latest_mem_used_pct: number | null;
	latest_cpu_load1: number | null;
	latest_swap_used_pct: number | null;
	latest_net_rx_bytes: number | null;
	latest_net_tx_bytes: number | null;
}

export interface HostSparklineRow {
	host_id: string;
	ts: number;
	cpu: number | null;
	mem: number | null;
	net: number | null;
	load1: number | null;
}

export interface AlertStateSnapshotRow {
	rule_id: string;
	severity: "critical" | "warning" | "info";
	value: number;
	message: string;
	triggered_at: number;
}

export interface AlertPendingSnapshotRow {
	rule_id: string;
	first_seen: number;
}

export interface PreloadedAlertState {
	states: AlertStateSnapshotRow[];
	pending: AlertPendingSnapshotRow[];
}

export type IngestActiveHostResult =
	| { matched: false }
	| {
			matched: true;
			inserted: boolean;
			alertStates: AlertStateSnapshotRow[];
			alertPending: AlertPendingSnapshotRow[];
	  };

/**
 * Metrics raw + hourly read/write. Powers `/api/hosts/:id/metrics` reads
 * (raw vs hourly auto-resolution) and `/api/ingest` writes (raw insert
 * batched with host upsert).
 */
export interface MetricsRepository {
	queryRaw(hostId: string, from: number, to: number): Promise<MetricsRawRow[]>;
	queryHourly(hostId: string, from: number, to: number): Promise<MetricsHourlyRow[]>;
	/** Fast-path single D1 batch for active hosts: updates host liveness/latest
	 *  metrics, inserts into metrics_raw only if active, and preloads alert
	 *  tables so healthy ingests complete in one D1 round-trip with zero KV. */
	ingestActiveHost(
		hostId: string,
		payload: MetricsPayload,
		nowSeconds: number,
	): Promise<IngestActiveHostResult>;
	insertRawWithHostUpsert(
		hostId: string,
		hostname: string,
		payload: MetricsPayload,
		nowSeconds: number,
		mode: "first-seen" | "existing",
	): Promise<{ inserted: boolean }>;
}

export type MetricsRawRow = MetricsDataPoint;
export type MetricsHourlyRow = MetricsDataPoint;
/**
 * Alert state read + reconciliation. Pure rule evaluators live in
 * `domain/alerts/{evaluate,tier2}.ts`; this repo only owns the D1 persistence
 * (alert_states + alert_pending) and the joined-with-hosts read for the list
 * route.
 */
export interface AlertsRepository {
	/** Active alerts joined with host inventory for the /api/alerts list route;
	 *  ordered by triggered_at desc. */
	listActiveJoinedHosts(): Promise<AlertActiveJoinedRow[]>;
	/** Evaluate tier-1 / signal-expansion / tier-3 rules and reconcile
	 *  alert_states + alert_pending in a single batch. No-op when nothing
	 *  changed. When `preloaded` is supplied (from `ingestActiveHost`), skips
	 *  redundant D1 reads. */
	evaluateAndApply(
		hostId: string,
		payload: MetricsPayload,
		now: number,
		preloaded?: PreloadedAlertState,
	): Promise<void>;
	/** Evaluate tier-2 rules (uses the host's per-host port allowlist) and
	 *  reconcile alert_states + alert_pending in a single batch. */
	evaluateAndApplyTier2(hostId: string, payload: Tier2Payload, now: number): Promise<void>;
	/** Clear all pending duration-rule timers for a host. */
	clearPendingForHost(hostId: string): Promise<void>;
	/** Read-model: alerts for the given hosts, used by hosts list, host
	 *  detail, fleet-status, and the monitoring routes. Empty input → empty
	 *  output without a DB call. */
	listForHosts(hostIds: string[]): Promise<AlertReadRow[]>;
	/** Per-host alert counts (`COUNT(*) GROUP BY host_id`) for the hosts
	 *  list. Hosts with zero alerts are absent from the returned map. */
	countByHost(hostIds: string[]): Promise<Map<string, number>>;
}

/** Subset of `alert_states` consumed by the read-model routes. `value` and
 *  `triggered_at` are always selected so the same SELECT serves the
 *  monitoring routes too; the hosts/host-detail/fleet-status callers ignore
 *  those fields. */
export interface AlertReadRow {
	host_id: string;
	severity: string;
	rule_id: string;
	message: string | null;
	value: number | null;
	triggered_at: number;
}

export interface AlertActiveJoinedRow {
	host_id: string;
	hostname: string;
	rule_id: string;
	severity: string;
	value: number | null;
	triggered_at: number;
	message: string | null;
}
/**
 * Webhook event ingest + read. Powers `POST /api/events` (token lookup,
 * IP validation, rate limit, event insert) and `GET /api/events`
 * (paginated list). Webhook config CRUD itself is owned by
 * `WebhooksRepository`.
 */
export interface EventsRepository {
	/** Look up an active webhook config by token. */
	findActiveWebhookByToken(token: string): Promise<WebhookConfigRow | null>;
	/** Read a host's stored public addresses for the ingest IP-match check.
	 *  Returns every address the host registered (preferred + per family).
	 *  Cross-domain read kept here to keep the ingest path's SQL inside
	 *  `adapters/d1/`. */
	getHostPublicIps(hostId: string): Promise<string[]>;
	/** Sliding-window rate limiter. Returns true when the call is within
	 *  the configured per-minute limit. */
	checkRateLimit(configId: number, rateLimit: number, nowSeconds: number): Promise<boolean>;
	/** Persist a new event row. */
	insertEvent(
		hostId: string,
		configId: number,
		title: string,
		body: string,
		tags: string[],
		sourceIp: string,
		nowSeconds: number,
	): Promise<void>;
	/** Total event count, optionally filtered by host_id. */
	count(hostId: string | undefined): Promise<number>;
	/** List events with hostname join, ordered by created_at desc. */
	list(hostId: string | undefined, limit: number, offset: number): Promise<EventRow[]>;
}

/**
 * Webhook config CRUD. Each method touches `webhook_configs`; FK existence
 * checks (host present) are handled inside the adapter so routes never
 * reach into other domains via raw SQL.
 */
export interface WebhooksRepository {
	/** List configs joined with hostname, ordered by created_at desc. */
	list(): Promise<(WebhookConfigRow & { hostname: string })[]>;

	/**
	 * Create a config for `hostId`. Result discriminator:
	 * - `{ ok: true, row }` on success.
	 * - `{ ok: "host_not_found" }` if the FK target host doesn't exist.
	 * - `{ ok: "duplicate" }` if a config already exists for this host
	 *   (UNIQUE constraint on host_id).
	 */
	create(
		hostId: string,
		nowSeconds: number,
	): Promise<{ ok: true; row: WebhookConfigRow } | { ok: "host_not_found" } | { ok: "duplicate" }>;

	/** Delete by id. Returns true on hit, false when missing. */
	delete(configId: number): Promise<boolean>;

	/** Rotate the token. Returns the new token, or null when id is missing. */
	regenerateToken(configId: number, nowSeconds: number): Promise<string | null>;
}

/**
 * Port allowlist CRUD. Host existence is enforced inside the adapter so
 * routes never run cross-domain SQL. Per-host routes accept raw `host_id`
 * (not the 8-char `hid` hash) by design — see `routes/allowed-ports.ts`.
 */
export interface PortAllowlistRepository {
	/** All ports across all hosts, grouped by host_id, ordered by host_id then port. */
	listAllByHost(): Promise<Record<string, number[]>>;

	/**
	 * List ports for a single host.
	 * - `{ ok: true, rows }` on success.
	 * - `{ ok: "host_not_found" }` if the host id doesn't exist.
	 */
	listForHost(
		hostId: string,
	): Promise<{ ok: true; rows: AllowedPort[] } | { ok: "host_not_found" }>;

	/**
	 * Add a port to a host's allowlist. Idempotent.
	 * - `{ ok: true, row, created }` on success; `created` distinguishes
	 *   "freshly inserted" from "already present".
	 * - `{ ok: "host_not_found" }` if the host id doesn't exist.
	 * - `{ ok: "limit_exceeded", max }` when the host already has the
	 *   maximum number of ports and the request is for a new port.
	 */
	addToHost(
		hostId: string,
		port: number,
		reason: string,
	): Promise<
		| { ok: true; row: AllowedPort; created: boolean }
		| { ok: "host_not_found" }
		| { ok: "limit_exceeded"; max: number }
	>;

	/** Remove a port from a host's allowlist. Returns true on hit, false on miss. */
	removeFromHost(hostId: string, port: number): Promise<boolean>;
	/** Read-model: ports for the given hosts, grouped by host_id, ordered by
	 *  `(host_id, port)`. Used by hosts list / host-detail / fleet-status /
	 *  monitoring for status derivation. Empty input → empty map without a
	 *  DB call. */
	listForHosts(hostIds: string[]): Promise<Map<string, Set<number>>>;
}
/**
 * Tags + host-tag edges. Host existence is enforced inside the adapter so
 * routes never run cross-domain SQL. Per-host routes accept raw `host_id`
 * (not the 8-char hid hash) by design — see `routes/tags.ts`.
 */
export interface TagsRepository {
	/** All tags with a derived host_count, ordered by name. */
	list(): Promise<Array<{ id: number; name: string; color: number; host_count: number }>>;

	/**
	 * Create a tag. Color rotates when null.
	 * - `{ ok: true, row }` on success.
	 * - `{ ok: "duplicate" }` on UNIQUE name conflict.
	 */
	create(
		name: string,
		color: number | null,
	): Promise<{ ok: true; row: { id: number; name: string; color: number } } | { ok: "duplicate" }>;

	/**
	 * Partial update (rename / recolor). Both fields optional but the
	 * caller must already have validated that at least one is provided.
	 * - `{ ok: true, row }` on success.
	 * - `{ ok: "not_found" }` if the id doesn't exist.
	 * - `{ ok: "duplicate" }` on UNIQUE name conflict.
	 */
	update(
		id: number,
		fields: { name?: string; color?: number },
	): Promise<
		| { ok: true; row: { id: number; name: string; color: number } }
		| { ok: "not_found" }
		| { ok: "duplicate" }
	>;

	/** Delete by id (cascades host_tags via FK). Returns true on hit, false on miss. */
	delete(id: number): Promise<boolean>;

	/** All host→tags mappings grouped by host_id, tags ordered by name. */
	byHostsAll(): Promise<Record<string, HostTag[]>>;

	/** Tags assigned to a single host, ordered by name. */
	listForHost(hostId: string): Promise<HostTag[]>;

	/**
	 * Add a tag to a host's tag set. Idempotent.
	 * - `{ ok: true, tag }` on success.
	 * - `{ ok: "host_not_found" }` if the host id doesn't exist.
	 * - `{ ok: "tag_not_found" }` if the tag id doesn't exist.
	 * - `{ ok: "limit_exceeded", max }` when the host already has the
	 *   maximum number of tags.
	 */
	addToHost(
		hostId: string,
		tagId: number,
	): Promise<
		| { ok: true; tag: HostTag }
		| { ok: "host_not_found" }
		| { ok: "tag_not_found" }
		| { ok: "limit_exceeded"; max: number }
	>;

	/**
	 * Replace a host's tag set (DELETE then INSERT semantics).
	 * - `{ ok: true, tags }` on success (returns updated list).
	 * - `{ ok: "host_not_found" }` if the host id doesn't exist.
	 * - `{ ok: "tags_not_found", missing }` if any tag id is unknown.
	 */
	replaceForHost(
		hostId: string,
		tagIds: number[],
	): Promise<
		| { ok: true; tags: HostTag[] }
		| { ok: "host_not_found" }
		| { ok: "tags_not_found"; missing: number[] }
	>;

	/** Remove an edge. Returns true on hit, false on miss. */
	removeFromHost(hostId: string, tagId: number): Promise<boolean>;
	/** Read-model: tag names for the given hosts, grouped by host_id, ordered
	 *  by name. Used by the monitoring routes. Empty input → empty map
	 *  without a DB call. */
	listNamesForHosts(hostIds: string[]): Promise<Map<string, string[]>>;
}

/** Settings KV-style store. `retention_days` is the only key in use today. */
export interface SettingsRepository {
	/** Read retention_days. Returns DEFAULT_RETENTION_DAYS on missing/bad/error. */
	getRetentionDays(): Promise<RetentionDays>;
	/** Upsert retention_days. */
	setRetentionDays(value: RetentionDays): Promise<void>;
}

/**
 * Agent CRUD + agent_tags edges + heartbeat. Atomic upsert via
 * INSERT ... ON CONFLICT(source_key, match_key) preserves race-safe
 * behaviour from the previous services/agents.ts. Host FK existence
 * is exposed so routes never inline a hosts SELECT.
 */
export interface AgentsRepository {
	/** All agents with hostname join + tags, ordered by created_at desc. */
	list(): Promise<AgentItem[]>;
	/** Single agent with hostname + tags, or null. */
	getById(id: string): Promise<AgentItem | null>;
	/** Hard delete. */
	delete(id: string): Promise<boolean>;
	/** Partial update; returns updated row or null. */
	update(
		id: string,
		fields: {
			host_id?: string | null | undefined;
			nickname?: string | null | undefined;
			role?: string | null | undefined;
			runtime_app?: string | null | undefined;
			runtime_version?: string | null | undefined;
			status?: string | undefined;
			metadata?: string | undefined;
		},
	): Promise<AgentRow | null>;
	/**
	 * Race-safe upsert keyed on `(source_key, match_key)`. Returns the
	 * agent id and a `created` flag (true when this call inserted the row).
	 */
	upsertBy(
		createParams: {
			source_key: string;
			match_key: string;
			host_id?: string | null;
			nickname?: string | null;
			role?: string | null;
			runtime_app?: string | null;
			runtime_version?: string | null;
			status?: string;
			metadata?: string;
		},
		updateFields: {
			host_id?: string | null | undefined;
			nickname?: string | null | undefined;
			role?: string | null | undefined;
			runtime_app?: string | null | undefined;
			runtime_version?: string | null | undefined;
			status?: string | undefined;
			metadata?: string | undefined;
		},
	): Promise<{ id: string; created: boolean }>;
	/** Replace agent_tags edges; missing returns the missing list. */
	replaceTags(
		agentId: string,
		tagIds: number[],
	): Promise<{ ok: true } | { ok: "tags_not_found"; missing: number[] }>;
	/** FK helper. */
	hostExists(hostId: string): Promise<boolean>;
	/**
	 * Apply a CLI heartbeat report keyed by `source_key`. Atomic batch:
	 * updates reported agents, ON-CONFLICT-creates new ones, marks
	 * unreported existing agents as `missing`.
	 *
	 * `opts.kv` enables a 5min D1 write throttle: when an entry's status and
	 * runtime fields are unchanged AND the last D1 flush was <5min ago, the
	 * UPDATE is omitted from the batch. KV failure is treated as "no
	 * snapshot" → flush always happens. The response counter `updated`
	 * still reflects the count of reported existing entries (not the
	 * count of D1 UPDATEs actually emitted) so the route's contract is
	 * stable across throttle decisions.
	 */
	processHeartbeat(
		sourceKey: string,
		agents: AgentHeartbeatEntry[],
		nowSeconds: number,
		opts?: { kv?: KVNamespace | undefined; throttleSeconds?: number },
	): Promise<AgentHeartbeatResponse>;
}
/**
 * Asset CRUD + asset_tags edges. Host FK existence is exposed as a
 * dedicated method so routes never inline a hosts SELECT.
 */
export interface AssetsRepository {
	/** All assets with hostname join + tags, ordered by created_at desc. */
	list(): Promise<AssetItem[]>;
	/** Single asset with hostname + tags, or null. */
	getById(id: string): Promise<AssetItem | null>;
	/**
	 * Create. The caller has already validated payload shape. Returns the
	 * raw inserted row (route re-reads through `getById` for the wire DTO).
	 */
	create(params: {
		id: string;
		host_id?: string | null;
		type: string;
		subtype?: string | null;
		name: string;
		provider?: string | null;
		status?: string;
		metadata?: string;
	}): Promise<AssetRow>;
	/**
	 * Partial update; bumps `updated_at`. Returns the updated row or null
	 * when the id doesn't exist. Falls back to the current row when no
	 * fields are provided (legacy behaviour preserved).
	 */
	update(
		id: string,
		fields: {
			host_id?: string | null | undefined;
			name?: string | undefined;
			subtype?: string | null | undefined;
			provider?: string | null | undefined;
			status?: string | undefined;
			metadata?: string | undefined;
		},
	): Promise<AssetRow | null>;
	/** Hard delete. Returns true on hit. */
	delete(id: string): Promise<boolean>;
	/**
	 * Replace asset_tags edges. Validates all tag ids exist; returns the
	 * missing list otherwise. Empty list clears the edge set.
	 */
	replaceTags(
		assetId: string,
		tagIds: number[],
	): Promise<{ ok: true } | { ok: "tags_not_found"; missing: number[] }>;
	/** FK helper: is this host_id present? Used by create/update validation. */
	hostExists(hostId: string): Promise<boolean>;
}
/**
 * Agent ↔ Asset bindings + the read-model views (`/assets/map`,
 * `/assets/overview`). FK existence helpers are exposed so routes
 * stay free of inline SQL.
 */
export interface BindingsRepository {
	/** All bindings with denormalized agent nickname + asset name/type. */
	list(): Promise<BindingItem[]>;
	/**
	 * Idempotent create. `{ created: true }` on insert, `{ created: false }`
	 * on UNIQUE conflict.
	 */
	create(agentId: string, assetId: string): Promise<{ created: boolean }>;
	/** Delete a binding. Returns true on hit. */
	delete(agentId: string, assetId: string): Promise<boolean>;
	/** Full graph view for visualisation. */
	getAssetMap(): Promise<AssetMapResponse>;
	/** Lightweight counters. */
	getOverview(): Promise<AssetsOverview>;
	/** FK helper: agent presence. */
	agentExists(agentId: string): Promise<boolean>;
	/** FK helper: asset presence. */
	assetExists(assetId: string): Promise<boolean>;
}
/**
 * Tier 2 snapshot insert + read. Snapshot inserts are idempotent on
 * `(host_id, ts)`. The latest read joins host inventory columns
 * (timezone / dns) into the returned snapshot.
 */
export interface Tier2Repository {
	/** Insert a new tier 2 snapshot; returns true on insert, false on duplicate. */
	insertSnapshot(hostId: string, payload: Tier2Payload): Promise<boolean>;
	/** Latest snapshot for a host, or null. */
	getLatestForHost(hostId: string): Promise<Tier2Snapshot | null>;
}
/**
 * CLI token CRUD + token verification. Tokens are stored as SHA-256
 * hashes; pure helpers for plaintext generation and hashing live in
 * `domain/cli-token.ts`.
 */
export interface CliTokensRepository {
	create(tokenHash: string, label: string, scope: CliTokenScope): Promise<CliTokenRow>;
	list(): Promise<CliTokenRow[]>;
	delete(id: number): Promise<boolean>;
	/** Look up the SHA-256 hash for a token by its numeric id, or null if no
	 *  such token exists. Used to populate the KV revoke sentinel before
	 *  deleting the row. */
	findHashById(id: number): Promise<string | null>;
	/**
	 * Look up a token by hash. On hit, also bumps `last_used_at` to the
	 * current unixepoch. Returns null on miss.
	 */
	findByHashAndTouch(tokenHash: string): Promise<CliTokenRow | null>;
}
/**
 * Hourly aggregation + retention purge. Used by the scheduled cron path.
 * Pure number-crunching helpers live in `domain/aggregation.ts`; this
 * repo owns reading raw rows, writing the hourly upsert, and running
 * the unified retention purge across `metrics_raw`, `metrics_hourly`,
 * `tier2_snapshots`, and `events`.
 */
export interface AggregationRepository {
	/** Aggregate raw metrics for all active hosts in the given hour and
	 *  upsert their `metrics_hourly` rows. No-op for hosts with zero
	 *  samples in the window. */
	aggregateHour(hourTs: number): Promise<void>;
	/** Delete rows older than `nowSeconds - retentionDays * 86400` from
	 *  metrics_raw / metrics_hourly / tier2_snapshots / events. */
	purgeOldData(
		nowSeconds: number,
		retentionDays: import("@bat/shared").RetentionDays,
	): Promise<void>;
	/** Scheduled cron entry point: reads `retention_days` from settings,
	 *  calls `purgeOldData`, then purges workstation report history with the
	 *  same window. */
	runScheduledMaintenance(nowSeconds: number): Promise<void>;
}

export interface Repositories {
	connect: ConnectRepository;
	connectProducts: ConnectProductsRepository;
	hosts: HostsRepository;
	metrics: MetricsRepository;
	alerts: AlertsRepository;
	events: EventsRepository;
	webhooks: WebhooksRepository;
	ports: PortAllowlistRepository;
	tags: TagsRepository;
	settings: SettingsRepository;
	agents: AgentsRepository;
	assets: AssetsRepository;
	bindings: BindingsRepository;
	tier2: Tier2Repository;
	cliTokens: CliTokensRepository;
	aggregation: AggregationRepository;
	workstations: WorkstationsRepository;
}
