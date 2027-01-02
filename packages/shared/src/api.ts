// @bat/shared — API route constants, request/response types
// Source of truth: docs/03-data-structures.md § Response DTOs + API Route Constants

import type { AlertSeverity } from "./alerts.js";
import type { BillingFields, ContractFields } from "./billing.js";
import type { BlockDeviceDTO, NetInterfaceDTO } from "./identity.js";

// --- Host ID hashing ---

/**
 * FNV-1a 32-bit hash → 8-char hex string.
 * Used to derive an opaque `hid` from raw `host_id` so that hostnames /
 * domain names are not exposed in dashboard URLs or browser history.
 */
export function hashHostId(hostId: string): string {
	let h = 0x811c9dc5; // FNV offset basis
	for (let i = 0; i < hostId.length; i++) {
		h ^= hostId.charCodeAt(i);
		h = Math.imul(h, 0x01000193); // FNV prime
	}
	return (h >>> 0).toString(16).padStart(8, "0");
}

// --- Route constants ---

export const API_ROUTES = {
	INGEST: "/api/ingest",
	IDENTITY: "/api/identity",
	TIER2_INGEST: "/api/tier2",
	HOSTS: "/api/hosts",
	DELETED_HOSTS: "/api/hosts/deleted",
	HOST_METRICS: "/api/hosts/:id/metrics",
	HOST_DETAIL: "/api/hosts/:id",
	HOST_BILLING: "/api/hosts/:id/billing",
	HOST_CONTRACT: "/api/hosts/:id/contract",
	HOST_TIER2: "/api/hosts/:id/tier2",
	ALERTS: "/api/alerts",
	LIVE: "/api/live",
	FLEET_STATUS: "/api/fleet/status",
	EVENTS: "/api/events",
	WEBHOOKS: "/api/webhooks",
	WEBHOOK_DETAIL: "/api/webhooks/:id",
	WEBHOOK_REGENERATE: "/api/webhooks/:id/regenerate",
	SETTINGS: "/api/settings",
} as const;

// --- Response DTOs ---

export type HostStatus = "healthy" | "warning" | "critical" | "offline";

/** Sparkline data point — one hour of aggregated data */
export interface SparklinePoint {
	ts: number; // unix seconds (hour boundary)
	v: number; // value (0–100 pct)
}

/** GET /api/hosts → HostOverviewItem[] */
export interface HostOverviewItem {
	hid: string; // opaque hash of host_id for URL routing
	host_id: string;
	hostname: string;
	os: string | null;
	kernel: string | null;
	arch: string | null;
	cpu_model: string | null;
	boot_time: number | null;
	status: HostStatus;
	cpu_usage_pct: number | null;
	mem_used_pct: number | null;
	uptime_seconds: number | null;
	last_seen: number; // unix seconds (Worker time)
	alert_count: number;
	// Host inventory scalar fields (for list-page subtitle)
	cpu_logical: number | null;
	cpu_physical: number | null;
	mem_total_bytes: number | null;
	virtualization: string | null;
	public_ip: string | null;
	// Extended overview fields
	probe_version: string | null;
	cpu_load1: number | null;
	swap_used_pct: number | null;
	disk_root_used_pct: number | null;
	/** Size of the root mount's filesystem in bytes. Null when the probe
	 *  reported no root filesystem. */
	disk_root_total_bytes: number | null;
	/** Free-text note about the host (at most 200 characters). Null when the
	 *  host carries none — the list then shows no description affordance. */
	description: string | null;
	net_rx_rate: number | null; // bytes/sec aggregate
	net_tx_rate: number | null; // bytes/sec aggregate
	cpu_sparkline: SparklinePoint[] | null; // 24h hourly CPU usage
	mem_sparkline: SparklinePoint[] | null; // 24h hourly Memory usage
	net_sparkline: SparklinePoint[] | null; // 24h hourly Network usage (normalized 0–100)
	load_sparkline: SparklinePoint[] | null; // 24h hourly load average (1m)
	/** Next payment / expiry date (`YYYY-MM-DD`). Null when the host carries
	 *  no billing data — the list renders no countdown for it. */
	renews_at: string | null;
	/** Amount paid for the current period, in yuan. Null when unset. The list
	 *  carries it so the fleet cost summary can derive the daily rate without
	 *  fetching every host detail. */
	cost_amount_cny: number | null;
	/** Last payment date (`YYYY-MM-DD`). Null when unset. */
	paid_at: string | null;
	/** Port bandwidth as entered, in Mbps. Null when unset — independent of
	 *  the billing trio. */
	bandwidth_mbps: number | null;
	/** Monthly traffic allowance, in GB. Null when unset. */
	traffic_quota_gb: number | null;
	/** Calendar day of month the traffic counter resets (1–31). Null when
	 *  unset. */
	traffic_reset_day: number | null;
}

/** GET /api/hosts/:id → HostDetailItem */
export interface HostDetailItem extends HostOverviewItem {
	description: string | null;
	/** Amount paid for the current period, in yuan. Null when unset. */
	cost_amount_cny: number | null;
	/** Last payment date (`YYYY-MM-DD`). Null when unset. */
	paid_at: string | null;
	/** Next payment / expiry date (`YYYY-MM-DD`). Null when unset. */
	renews_at: string | null;
	probe_version: string | null;
	/** Public IPv4 literal, null when the host never reported one. */
	public_ip_v4: string | null;
	/** Public IPv6 literal, null when the host never reported one. */
	public_ip_v6: string | null;
	swap_total_bytes: number | null;
	boot_mode: string | null;
	timezone: string | null;
	dns_resolvers: string[] | null;
	dns_search: string[] | null;
	net_interfaces: NetInterfaceDTO[] | null;
	disks: BlockDeviceDTO[] | null;
	/** Latest top-processes snapshot the probe reported. Null until the
	 *  first ingest. Refreshed at most every 5min in step with the
	 *  hosts.last_seen flush throttle — sufficient for the "processes"
	 *  panel which only renders the most recent point. */
	top_processes_json: string | null;
	/** Probe timestamp (unix seconds) when the snapshot was taken. */
	top_processes_ts: number | null;
	/** Latest sanitized disk mounts snapshot mirrored onto hosts. */
	latest_disk_json: string | null;
}

export type MetricsResolution = "raw" | "hourly";

/** GET /api/hosts/:id/metrics → MetricsQueryResponse */
export interface MetricsQueryResponse {
	host_id: string;
	resolution: MetricsResolution;
	from: number;
	to: number;
	data: MetricsDataPoint[];
}

export interface MetricsDataPoint {
	ts: number;
	cpu_usage_pct: number | null;
	cpu_iowait: number | null;
	cpu_steal: number | null;
	cpu_load1: number | null;
	cpu_load5: number | null;
	cpu_load15: number | null;
	cpu_count: number | null;
	mem_total: number | null;
	mem_available: number | null;
	mem_used_pct: number | null;
	swap_total: number | null;
	swap_used: number | null;
	swap_used_pct: number | null;
	net_rx_bytes_avg: number | null;
	net_rx_bytes_max: number | null;
	net_tx_bytes_avg: number | null;
	net_tx_bytes_max: number | null;
	net_rx_errors: number | null;
	net_tx_errors: number | null;
	uptime_seconds: number | null;
	sample_count?: number; // hourly only
	psi_cpu_some_avg60: number | null;
	psi_mem_some_avg60: number | null;
	psi_io_some_avg60: number | null;
	disk_read_iops: number | null;
	disk_write_iops: number | null;
	disk_io_util_pct: number | null;
	tcp_established: number | null;
	tcp_time_wait: number | null;
	tcp_orphan: number | null;
}

/** GET /api/alerts → AlertItem[] */
export interface AlertItem {
	hid: string; // opaque hash of host_id for URL routing
	host_id: string;
	hostname: string;
	rule_id: string;
	severity: AlertSeverity;
	value: number | null;
	triggered_at: number; // unix seconds (Worker time)
	message: string | null;
}

// --- Tag types (Dashboard → D1 direct, docs/11-host-tags.md) ---

/** Full tag info — returned by GET /api/tags (management page). */
export interface TagItem {
	id: number;
	name: string;
	color: number; // palette index 0..9
	host_count: number; // populated for tag list
}

/** Lightweight tag reference — embedded in host cards. */
export interface HostTag {
	id: number;
	name: string;
	color: number;
}

/** Tag name max length (1-32 chars, any script including CJK) */
export const TAG_MAX_LENGTH = 32;

/** Maximum tags per host */
export const MAX_TAGS_PER_HOST = 10;

/** Number of color palette slots */
export const TAG_COLOR_COUNT = 10;

// --- Port allowlist types (Dashboard → D1 direct) ---

/** A per-host allowed port entry — returned by GET /api/hosts/:id/allowed-ports. */
export interface AllowedPort {
	port: number;
	reason: string;
	created_at: number;
}

/** Maximum allowed-port entries per host */
export const MAX_ALLOWED_PORTS_PER_HOST = 50;

/** Deleted host tombstone entry returned by GET /api/hosts/deleted. */
export interface DeletedHostItem {
	host_id: string;
	deleted_at: number;
}

/** Combined billing + network contract DTO returned by /billing and /contract. */
export type HostContractDTO = BillingFields & ContractFields;
