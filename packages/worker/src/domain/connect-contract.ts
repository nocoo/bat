import {
	BAT_VERSION,
	CONNECT_API_ORIGIN,
	CONNECT_LIMITS,
	RETENTION_OPTIONS,
	TAG_COLOR_COUNT,
} from "@bat/shared";
import { dereference, type Schema as JsonSchema, validate } from "@cfworker/json-schema";

import DTO_SCHEMAS from "./connect-dtos.json";
import {
	CONNECT_OPERATIONS,
	CONNECT_UNSUPPORTED,
	type ConnectOperation,
} from "./connect-operations.js";
import { ConnectFault } from "./connect.js";

type Schema = Record<string, unknown>;
const string = { type: "string" };
const nullableString = { type: ["string", "null"] };
const metadata = {
	type: "object",
	maxProperties: 100,
	additionalProperties: true,
	description: "JSON object, at most 4096 UTF-8 bytes.",
};
const object = (properties: Record<string, Schema>, required: string[] = []): Schema => ({
	type: "object",
	properties,
	required,
});
const enumString = (...values: string[]): Schema => ({ type: "string", enum: values });
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const array = (items: Schema): Schema => ({ type: "array", items });
const integer = { type: "integer" };
const nullableNumber = { type: ["number", "null"] };
const nullableInteger = { type: ["integer", "null"] };
const serverIds = {
	...array({ ...string, minLength: 1, maxLength: 256 }),
	maxItems: CONNECT_LIMITS.serversPerToken,
	description:
		"Explicit canonical server IDs. Duplicates are normalized. [] grants no server access; it never means all servers.",
};
const workstationIds = {
	...array({ ...string, format: "uuid" }),
	maxItems: CONNECT_LIMITS.workstationsPerToken,
	uniqueItems: true,
	description:
		"Explicit workstation UUIDs. Duplicates are normalized. [] grants no workstation access; it never means all workstations. Workstation access is read-only and connectivity stays limited to serverIds.",
};
const tokenFields = {
	name: { ...string, minLength: 1, maxLength: 64 },
	scope: enumString("read", "write"),
	serverIds,
	workstationIds,
	expiresAt: {
		...nullableString,
		format: "date-time",
		default: null,
		description: "Omit or use null for no expiry.",
	},
};
const tagIds = object(
	{
		tag_ids: {
			type: "array",
			maxItems: 10,
			uniqueItems: true,
			items: { type: "integer", minimum: 1 },
		},
	},
	["tag_ids"],
);
const agentFields = {
	host_id: {
		...string,
		description: "If supplied, must exactly equal serverId. Reassignment/null is forbidden.",
	},
	nickname: { ...nullableString, maxLength: 64 },
	role: { ...nullableString, maxLength: 128 },
	runtime_app: { ...nullableString, maxLength: 64 },
	runtime_version: { ...nullableString, maxLength: 32 },
	status: enumString("running", "stopped", "missing", "unknown"),
	metadata,
};
const assetFields = {
	host_id: agentFields.host_id,
	name: { ...string, minLength: 1, maxLength: 128 },
	subtype: { ...nullableString, maxLength: 64 },
	provider: { ...nullableString, maxLength: 64 },
	status: enumString("active", "inactive", "missing", "unknown"),
	metadata,
};

const workstationReport = object(
	{
		report_id: string,
		started_at: integer,
		finished_at: integer,
		sample_window_ms: integer,
		cli_version: string,
		hostname: string,
		os: string,
		arch: string,
		uptime_seconds: integer,
		cpu: object({ model: string, count: integer, usage_pct: nullableNumber }, [
			"model",
			"count",
			"usage_pct",
		]),
		mem: object({ total_bytes: integer, available_bytes: integer, used_pct: { type: "number" } }, [
			"total_bytes",
			"available_bytes",
			"used_pct",
		]),
		disk: array(
			object(
				{
					mount: string,
					total_bytes: integer,
					available_bytes: integer,
					used_pct: { type: "number" },
				},
				["mount", "total_bytes", "available_bytes", "used_pct"],
			),
		),
		network: object(
			{
				interfaces: array(
					object(
						{
							name: string,
							addresses: array(
								object(
									{
										address: string,
										family: { type: "integer", enum: [4, 6] },
										internal: { type: "boolean" },
									},
									["address", "family", "internal"],
								),
							),
						},
						["name", "addresses"],
					),
				),
			},
			["interfaces"],
		),
		connectivity: array(
			object(
				{
					server_id: string,
					address: string,
					family: { type: "integer", enum: [4, 6] },
					sent: integer,
					received: integer,
					rtts_ms: { type: "array", items: nullableNumber, minItems: 3, maxItems: 3 },
					status: enumString(
						"reachable",
						"partial",
						"timeout",
						"unreachable",
						"error",
						"unsupported",
					),
				},
				["server_id", "address", "family", "sent", "received", "rtts_ms", "status"],
			),
		),
		collection_errors: array(string),
		targets_error: nullableString,
		received_at: integer,
	},
	[
		"report_id",
		"started_at",
		"finished_at",
		"sample_window_ms",
		"cli_version",
		"hostname",
		"os",
		"arch",
		"uptime_seconds",
		"cpu",
		"mem",
		"disk",
		"network",
		"connectivity",
		"collection_errors",
		"targets_error",
		"received_at",
	],
);

const workstationConnectivityPoint = object(
	{
		received_at: integer,
		received: integer,
		rtt_avg_ms: nullableNumber,
		rtt_min_ms: nullableNumber,
		rtt_max_ms: nullableNumber,
		status: enumString("reachable", "partial", "timeout", "unreachable", "error", "unsupported"),
	},
	["received_at", "received", "rtt_avg_ms", "rtt_min_ms", "rtt_max_ms", "status"],
);

export const CONNECT_SCHEMAS: Record<string, Schema> = {
	...DTO_SCHEMAS,
	WorkstationReport: workstationReport,
	WorkstationRecord: object(
		{
			id: string,
			owner: string,
			name: string,
			created_at: integer,
			last_seen_at: nullableInteger,
			public_ip: nullableString,
			disabled: { type: "boolean" },
			latest_report: { anyOf: [ref("WorkstationReport"), { type: "null" }] },
		},
		["id", "owner", "name", "created_at", "last_seen_at", "public_ip", "disabled", "latest_report"],
	),
	WorkstationMetricPoint: object(
		{
			received_at: integer,
			started_at: integer,
			finished_at: integer,
			cpu_usage_pct: nullableNumber,
			mem_used_pct: { type: "number" },
			mem_total_bytes: integer,
			mem_available_bytes: integer,
			uptime_seconds: integer,
		},
		[
			"received_at",
			"started_at",
			"finished_at",
			"cpu_usage_pct",
			"mem_used_pct",
			"mem_total_bytes",
			"mem_available_bytes",
			"uptime_seconds",
		],
	),
	WorkstationConnectivity: object(
		{
			server_id: string,
			address: string,
			family: { type: "integer", enum: [4, 6] },
			data: array(ref("WorkstationConnectivityPoint")),
		},
		["server_id", "address", "family", "data"],
	),
	WorkstationConnectivityPoint: workstationConnectivityPoint,
	ConnectToken: object(
		{
			...tokenFields,
			serverIds: { ...serverIds, uniqueItems: true },
			workstationIds: { ...workstationIds, uniqueItems: true },
			serverId: {
				...string,
				deprecated: true,
				description: "Singleton compatibility only; use serverIds.",
			},
			id: string,
			prefix: string,
			createdAt: string,
			lastUsedAt: nullableString,
			revokedAt: nullableString,
			version: { type: "integer", minimum: 1 },
		},
		[
			"id",
			"name",
			"scope",
			"serverIds",
			"workstationIds",
			"prefix",
			"createdAt",
			"lastUsedAt",
			"expiresAt",
			"revokedAt",
			"version",
		],
	),
	ConnectTokenCreate: {
		...object(tokenFields, ["name", "scope", "serverIds"]),
		additionalProperties: false,
	},
	ConnectTokenUpdate: { ...object(tokenFields), minProperties: 1, additionalProperties: false },
	ConnectConfirmation: object({ action: enumString("reveal", "rotate", "revoke") }, ["action"]),
	ConnectSensitiveAction: object({ challenge: string, confirmation: string }, [
		"challenge",
		"confirmation",
	]),
	AgentCreate: object(
		{
			...agentFields,
			source_key: { ...string, minLength: 1, maxLength: 128 },
			match_key: { ...string, minLength: 1, maxLength: 256 },
		},
		["source_key", "match_key"],
	),
	AgentUpdate: object(agentFields),
	AssetCreate: object(
		{
			...assetFields,
			type: enumString("cloud_service", "domain", "container", "cli_tool", "mcp_service"),
		},
		["type", "name"],
	),
	AssetUpdate: object(assetFields),
	TagIds: tagIds,
	TagCreate: object(
		{
			name: { ...string, minLength: 1, maxLength: 32 },
			color: { type: "integer", minimum: 0, maximum: TAG_COLOR_COUNT - 1 },
		},
		["name"],
	),
	TagUpdate: object({
		name: { ...string, minLength: 1, maxLength: 32 },
		color: { type: "integer", minimum: 0, maximum: TAG_COLOR_COUNT - 1 },
	}),
	TagAssignment: object({ tag_id: { type: "integer", minimum: 1 } }, ["tag_id"]),
	Description: object({ description: { type: ["string", "null"], maxLength: 200 } }, [
		"description",
	]),
	ContractReplace: object({
		cost_amount_cny: { type: ["number", "null"], minimum: 0 },
		paid_at: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
		renews_at: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
		bandwidth_mbps: { type: ["integer", "null"], minimum: 1, maximum: 1_000_000 },
		traffic_quota_gb: { type: ["integer", "null"], minimum: 1, maximum: 1_000_000 },
		traffic_reset_day: { type: ["integer", "null"], minimum: 1, maximum: 31 },
	}),
	ContractPatch: {
		...object({
			cost_amount_cny: { type: ["number", "null"], minimum: 0 },
			paid_at: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
			renews_at: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
			bandwidth_mbps: { type: ["integer", "null"], minimum: 1, maximum: 1_000_000 },
			traffic_quota_gb: { type: ["integer", "null"], minimum: 1, maximum: 1_000_000 },
			traffic_reset_day: { type: ["integer", "null"], minimum: 1, maximum: 31 },
		}),
		minProperties: 1,
	},
	Port: object(
		{
			port: { type: "integer", minimum: 1, maximum: 65535 },
			reason: { ...string, maxLength: 200 },
		},
		["port"],
	),
	Binding: object({ agent_id: string, asset_id: string }, ["agent_id", "asset_id"]),
	Webhook: object({ host_id: agentFields.host_id }, ["host_id"]),
	Event: object(
		{
			title: { ...string, minLength: 1, maxLength: 200 },
			body: {
				type: "object",
				additionalProperties: true,
				description: "At most 16 KiB serialized JSON.",
			},
			tags: { type: "array", maxItems: 10, items: { ...string, minLength: 1, maxLength: 50 } },
		},
		["title", "body"],
	),
	Heartbeat: object(
		{
			source_key: { ...string, minLength: 1, maxLength: 128 },
			agents: {
				type: "array",
				maxItems: 100,
				items: object(
					{
						match_key: { ...string, minLength: 1, maxLength: 256 },
						status: enumString("running", "stopped"),
						runtime_app: nullableString,
						runtime_version: nullableString,
					},
					["match_key", "status"],
				),
			},
		},
		["source_key", "agents"],
	),
	Identity: {
		...DTO_SCHEMAS.IdentityPayload,
		properties: { ...DTO_SCHEMAS.IdentityPayload.properties, host_id: agentFields.host_id },
	},
	Metrics: {
		...DTO_SCHEMAS.MetricsPayload,
		properties: { ...DTO_SCHEMAS.MetricsPayload.properties, host_id: agentFields.host_id },
	},
	Tier2: {
		...DTO_SCHEMAS.Tier2Payload,
		properties: { ...DTO_SCHEMAS.Tier2Payload.properties, host_id: agentFields.host_id },
	},
	Error: object(
		{
			error: object(
				{ code: string, message: string, requestId: { type: "string", format: "uuid" } },
				["code", "message", "requestId"],
			),
		},
		["error"],
	),
	Envelope: object(
		{
			data: {},
			requestId: { type: "string", format: "uuid" },
			serverId: string,
			page: object({ limit: { type: "integer" }, nextCursor: nullableString }, [
				"limit",
				"nextCursor",
			]),
		},
		["data", "requestId"],
	),
	Capabilities: object(
		{
			serverId: {
				...string,
				deprecated: true,
				description: "Present only for one effective server; use serverIds.",
			},
			apiVersion: { const: "v1" },
			productVersion: string,
			serverIds: {
				...array(string),
				uniqueItems: true,
				description: "Currently authorized active servers. Empty means no server access.",
			},
			scope: enumString("read", "write"),
			permissions: array(enumString("read", "write")),
			baseUrl: string,
			openapi: string,
			authorization: string,
			operations: array(
				object(
					{
						id: string,
						method: string,
						path: string,
						summary: string,
						requiredScope: string,
						supported: { type: "boolean" },
						allowed: { type: "boolean" },
					},
					["id", "method", "path", "summary", "requiredScope", "supported", "allowed"],
				),
			),
			unsupported: array(object({ feature: string, reason: string }, ["feature", "reason"])),
			limits: { type: "object" },
			concurrency: string,
			idempotency: string,
			requestId: string,
		},
		[
			"apiVersion",
			"productVersion",
			"serverIds",
			"scope",
			"permissions",
			"operations",
			"unsupported",
			"limits",
			"requestId",
		],
	),
	OpenApi: object(
		{
			openapi: { const: "3.1.0" },
			info: { type: "object" },
			paths: { type: "object" },
			components: { type: "object" },
		},
		["openapi", "info", "paths", "components"],
	),
	MonitoringHost: object(
		{
			status: { const: "ok" },
			host_id: string,
			hostname: string,
			tier: ref("HostStatus"),
			last_seen: { type: "number" },
			uptime_seconds: { type: ["number", "null"] },
			alert_count: { type: "integer" },
			alerts: array(
				object(
					{
						rule_id: string,
						severity: string,
						value: { type: ["number", "null"] },
						message: nullableString,
						triggered_at: { type: "number" },
					},
					["rule_id", "severity", "value", "message", "triggered_at"],
				),
			),
			tags: array(string),
		},
		[
			"status",
			"host_id",
			"hostname",
			"tier",
			"last_seen",
			"uptime_seconds",
			"alert_count",
			"alerts",
			"tags",
		],
	),
	RequestStatus: object(
		{
			state: enumString("pending", "complete"),
			status: { type: ["integer", "null"] },
			originalRequestId: string,
			responseAvailable: { type: "boolean" },
			createdAt: string,
		},
		["state", "status", "originalRequestId", "responseAvailable", "createdAt"],
	),
	Settings: object({ retention_days: { enum: RETENTION_OPTIONS } }, ["retention_days"]),
	Setup: object({ worker_url: string }, ["worker_url"]),
	WebhookCredential: object({ token: string }, ["token"]),
	BindingCreated: object({ agent_id: string, asset_id: string }, ["agent_id", "asset_id"]),
};

for (const name of [
	"AgentCreate",
	"AgentUpdate",
	"AssetCreate",
	"AssetUpdate",
	"TagIds",
	"TagCreate",
	"TagUpdate",
	"TagAssignment",
	"Description",
	"ContractReplace",
	"ContractPatch",
	"Port",
	"Binding",
	"Webhook",
	"Event",
	"Heartbeat",
	"Identity",
	"Metrics",
	"Tier2",
]) {
	(CONNECT_SCHEMAS[name] as Schema).additionalProperties = false;
}
const schemaLookup = dereference({ components: { schemas: CONNECT_SCHEMAS } });

export function validateConnectInput(name: string, body: unknown): void {
	const schema = CONNECT_SCHEMAS[name];
	if (!schema || !validate(body, schema as JsonSchema, "2020-12", schemaLookup).valid)
		throw new ConnectFault(
			400,
			"invalid_payload",
			`Payload does not match ${name}. See openapi.json for required fields and types.`,
		);
}

const responseTypes: Record<string, string> = {
	"capabilities.get": "Capabilities",
	"contract.get": "OpenApi",
	"servers.list": "HostOverviewItem",
	"workstations.list": "WorkstationRecord",
	"workstation.get": "WorkstationRecord",
	"workstation.metrics": "WorkstationMetricPoint",
	"workstation.connectivity": "WorkstationConnectivity",
	"server.get": "HostDetailItem",
	"server.contract.get": "HostContract",
	"server.contract.replace": "HostContract",
	"server.contract.update": "HostContract",
	"metrics.list": "MetricsQueryResponse",
	"tier2.get": "Tier2Snapshot",
	"alerts.list": "AlertItem",
	"events.list": "EventItem",
	"status.get": "HealthResponse",
	"monitoring.get": "MonitoringHost",
	"monitoring.groups": "MonitoringGroup",
	"monitoring.alerts": "MonitoringAlertItem",
	"tags.list": "TagItem",
	"tags.create": "TagItem",
	"tags.update": "HostTag",
	"hostTags.list": "HostTag",
	"hostTags.add": "HostTag",
	"hostTags.replace": "HostTag",
	"ports.list": "AllowedPort",
	"ports.add": "AllowedPort",
	"webhooks.list": "WebhookConfig",
	"webhooks.create": "WebhookConfig",
	"webhooks.rotate": "WebhookCredential",
	"agents.list": "AgentItem",
	"agents.create": "AgentItem",
	"agents.heartbeat": "AgentHeartbeatResponse",
	"agents.get": "AgentItem",
	"agents.update": "AgentItem",
	"agents.tags": "AgentItem",
	"assets.map": "AssetMapResponse",
	"assets.overview": "AssetsOverview",
	"assets.list": "AssetItem",
	"assets.create": "AssetItem",
	"assets.get": "AssetItem",
	"assets.update": "AssetItem",
	"assets.tags": "AssetItem",
	"bindings.list": "BindingItem",
	"bindings.create": "BindingCreated",
	"settings.get": "Settings",
	"setup.get": "Setup",
	"audit.list": "ConnectAudit",
	"requests.get": "RequestStatus",
};

const pageEnvelope = (data: Schema): Schema =>
	object({ data, requestId: string, workstationIds: array(string) }, [
		"data",
		"requestId",
		"workstationIds",
	]);

export function connectResponseSchema(operation: ConnectOperation): Schema {
	if (operation.id === "capabilities.get" || operation.id === "contract.get")
		return ref(responseTypes[operation.id] as string);
	if (operation.id === "workstations.list")
		return object(
			{
				data: array(ref("WorkstationRecord")),
				page: object(
					{ limit: { type: "integer", minimum: 1, maximum: 100 }, nextCursor: nullableString },
					["limit", "nextCursor"],
				),
				requestId: string,
				serverIds: array(string),
				workstationIds: array(string),
			},
			["data", "page", "requestId", "serverIds", "workstationIds"],
		);
	if (operation.id === "workstation.get") return pageEnvelope(ref("WorkstationRecord"));
	if (operation.id === "workstation.metrics")
		return object(
			{
				data: array(ref("WorkstationMetricPoint")),
				page: object(
					{
						limit: { type: "integer", minimum: 1, maximum: 100 },
						offset: { type: "integer", minimum: 0 },
						next_offset: nullableInteger,
					},
					["limit", "offset", "next_offset"],
				),
				requestId: string,
				workstationIds: array(string),
			},
			["data", "page", "requestId", "workstationIds"],
		);
	if (operation.id === "workstation.connectivity")
		return object(
			{
				targets: array(ref("WorkstationConnectivity")),
				limit: { type: "integer", minimum: 1, maximum: 100 },
				requestId: string,
				workstationIds: array(string),
			},
			["targets", "limit", "requestId", "workstationIds"],
		);
	let data = ref(responseTypes[operation.id] ?? "Envelope");

	if (operation.list || operation.id === "hostTags.replace") data = array(data);
	const properties: Record<string, Schema> = { data, requestId: string, serverId: string };
	const required = ["data", "requestId", "serverId"];
	if (operation.id === "servers.list") {
		properties.serverId = {
			...string,
			deprecated: true,
			description: "Singleton compatibility only; use serverIds.",
		};
		properties.serverIds = array(string);
		required[2] = "serverIds";
	}
	if (operation.list) {
		properties.page = object(
			{ limit: { type: "integer", minimum: 1, maximum: 100 }, nextCursor: nullableString },
			["limit", "nextCursor"],
		);
		required.push("page");
	}
	return object(properties, required);
}

export function connectOpenApi() {
	const paths: Record<string, Record<string, unknown>> = {};
	for (const operation of CONNECT_OPERATIONS) {
		const path = operation.path.replace(/:([A-Za-z]+)/g, "{$1}");
		const writing = operation.method !== "GET";
		const parameters: Record<string, unknown>[] = [...operation.path.matchAll(/:([A-Za-z]+)/g)].map(
			(match) => ({ name: match[1], in: "path", required: true, schema: string }),
		);
		if (operation.list)
			parameters.push(
				{
					name: "limit",
					in: "query",
					schema: {
						type: "integer",
						minimum: 1,
						maximum: CONNECT_LIMITS.pageMax,
						default: CONNECT_LIMITS.pageDefault,
					},
				},
				{
					name: "cursor",
					in: "query",
					schema: string,
					description:
						"Opaque cursor bound to the server, operation and query. Collections use stable ID order; audit is newest first.",
				},
			);
		if (operation.id === "metrics.list")
			parameters.push(
				{ name: "from", in: "query", required: true, schema: { type: "integer", minimum: 0 } },
				{ name: "to", in: "query", required: true, schema: { type: "integer", minimum: 0 } },
			);
		if (operation.id === "workstation.metrics" || operation.id === "workstation.connectivity")
			parameters.push(
				{ name: "from", in: "query", required: true, schema: { type: "integer", minimum: 0 } },
				{ name: "to", in: "query", required: true, schema: { type: "integer", minimum: 0 } },
				{
					name: "limit",
					in: "query",
					schema: { type: "integer", minimum: 1, maximum: 100, default: 100 },
				},
			);
		if (operation.id === "workstation.metrics")
			parameters.push({ name: "offset", in: "query", schema: { type: "integer", minimum: 0 } });
		if (operation.id === "monitoring.alerts")
			parameters.push(
				{ name: "severity", in: "query", schema: enumString("critical", "warning", "info") },
				{
					name: "tag",
					in: "query",
					style: "form",
					explode: true,
					schema: array(string),
					description: "Repeat tag for AND filtering.",
				},
			);
		if (writing && !operation.unsupported)
			parameters.push(
				{
					name: "Idempotency-Key",
					in: "header",
					required: true,
					schema: { type: "string", pattern: "^[A-Za-z0-9_-]{8,128}$" },
					description:
						"Persist and reuse for retries of the same request. Responses retained 7 days; key tombstones are retained. Pending outcomes must be inspected, never retried with a new key.",
				},
				{
					name: "If-Match",
					in: "header",
					required: true,
					schema: string,
					description:
						"Configuration ETag from a GET on the target server; stale writes return 412. Shared by all keys authorizing that server. Includes browser and CLI control changes, excludes probe samples.",
				},
			);
		if (operation.dangerous)
			parameters.push({
				name: "X-Bat-Confirm",
				in: "header",
				required: true,
				schema: string,
				description:
					"Must exactly equal the canonical serverId. Explicitly acknowledges the operation and its documented cascades.",
			});
		const entry: Record<string, unknown> = {
			operationId: operation.id,
			summary: operation.summary,
			security: [{ ConnectBearer: [] }],
			parameters,
			"x-required-scope": writing ? "write" : "read",
			"x-supported": !operation.unsupported,
			responses: {
				"200": {
					description:
						"Success (server-scoped GET responses carry that server's configuration ETag)",
					content: { "application/json": { schema: connectResponseSchema(operation) } },
				},
				"201": {
					description: "Resource created",
					content: { "application/json": { schema: connectResponseSchema(operation) } },
				},
				"204": { description: "Mutation completed; empty body with X-Request-Id and ETag headers" },
				default: {
					description:
						"Structured error. 400 invalid input; 401 invalid/revoked/expired token; 403 scope/server/product denial; 404 unavailable resource; 409 idempotency conflict/unknown outcome; 412 stale version; 413 size limit; 415 media type; 422 product limit; 428 required precondition; 429 rate limit (Retry-After); 501 unsupported; 503 dependency unavailable; 504 timeout (mutation outcome may be unknown).",
					content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
				},
			},
		};
		if (operation.body)
			entry.requestBody = {
				required: true,
				content: {
					"application/json": { schema: { $ref: `#/components/schemas/${operation.body}` } },
				},
			};
		paths[path] ??= {};
		(paths[path] as Record<string, unknown>)[operation.method.toLowerCase()] = entry;
	}
	return {
		openapi: "3.1.0",
		info: {
			title: "Bat Connect API",
			version: BAT_VERSION,
			description:
				"Many-to-many key/server and key/workstation authorization. A key selects an explicit server set and an explicit workstation set; each can have multiple keys. Empty means no access for that kind. Authorization, issuer grants and host activity are checked on every request. Each resource path remains confined to its selected server, even when the key authorizes others. write includes read. HEAD is supported for every GET. All responses are no-store. No browser CORS; cookies and legacy keys never authenticate v1. Runtime observation payloads retain Bat's existing extensible DTO fields.",
		},
		servers: [{ url: CONNECT_API_ORIGIN }],
		paths,
		components: {
			securitySchemes: {
				ConnectBearer: {
					type: "http",
					scheme: "bearer",
					bearerFormat: "batc_<256-bit random secret>",
				},
			},
			schemas: CONNECT_SCHEMAS,
		},
		"x-limits": CONNECT_LIMITS,
		"x-unsupported": CONNECT_UNSUPPORTED,
		"x-management-openapi": "https://bat.hexly.ai/api/connect/openapi.json",
	};
}

/** Browser management has its own Access-protected contract and authority. */
export function connectManagementOpenApi() {
	const paths: Record<string, Record<string, unknown>> = {};
	const tokenEnvelope = object({ data: ref("ConnectToken"), requestId: string }, [
		"data",
		"requestId",
	]);
	const endpoints = [
		{
			path: "/servers",
			method: "get",
			summary: "List servers this manager may select",
			response: object(
				{
					data: array(object({ id: string, name: string }, ["id", "name"])),
					apiBaseUrl: string,
					requestId: string,
				},
				["data", "apiBaseUrl", "requestId"],
			),
		},
		{
			path: "/tokens",
			method: "get",
			summary: "List keys the manager may manage in full",
			response: object({ data: array(ref("ConnectToken")), requestId: string }, [
				"data",
				"requestId",
			]),
		},
		{
			path: "/tokens",
			method: "post",
			summary: "Create a key with an explicit server set",
			body: "ConnectTokenCreate",
			response: tokenEnvelope,
		},
		{
			path: "/tokens/{tokenId}",
			method: "get",
			summary: "Read key metadata and its ETag",
			response: tokenEnvelope,
		},
		{
			path: "/tokens/{tokenId}",
			method: "patch",
			summary: "Atomically edit the server set, name, scope or expiry without rotating the key",
			body: "ConnectTokenUpdate",
			response: tokenEnvelope,
		},
		{
			path: "/tokens/{tokenId}/challenge",
			method: "post",
			summary: "Issue a single-use confirmation bound to this key version and action",
			body: "ConnectConfirmation",
			response: object({ challenge: string, expiresAt: string, requestId: string }, [
				"challenge",
				"expiresAt",
				"requestId",
			]),
		},
		{
			path: "/tokens/{tokenId}/reveal",
			method: "post",
			summary: "Reveal the same key again after a fresh confirmation; never cached",
			body: "ConnectSensitiveAction",
			response: object({ token: string, hideAfterSeconds: { const: 30 }, requestId: string }, [
				"token",
				"hideAfterSeconds",
				"requestId",
			]),
		},
		{
			path: "/tokens/{tokenId}/rotate",
			method: "post",
			summary: "Replace the secret immediately while retaining the server set, scope and expiry",
			body: "ConnectSensitiveAction",
			response: tokenEnvelope,
		},
		{
			path: "/tokens/{tokenId}/revoke",
			method: "post",
			summary: "Permanently revoke the key for every authorized server",
			body: "ConnectSensitiveAction",
			response: tokenEnvelope,
		},
		{
			path: "/tokens/{tokenId}/audit",
			method: "get",
			summary: "Read the key's audit trail, filtered to the manager's current server authority",
			response: object({ data: array(ref("ConnectAudit")), requestId: string }, [
				"data",
				"requestId",
			]),
		},
	];
	for (const endpoint of endpoints) {
		const writing = endpoint.method !== "get";
		const parameters: Record<string, unknown>[] = [];
		if (endpoint.path.includes("{tokenId}")) {
			parameters.push({ name: "tokenId", in: "path", required: true, schema: string });
			if (writing)
				parameters.push({
					name: "If-Match",
					in: "header",
					required: true,
					schema: string,
					description:
						'Strong ETag "<tokenId>:<version>". Stale edits/challenges/actions return 412.',
				});
		}
		if (writing)
			parameters.push(
				{ name: "Origin", in: "header", required: true, schema: { const: "https://bat.hexly.ai" } },
				{ name: "X-Bat-Management", in: "header", required: true, schema: { const: "1" } },
			);
		const path = `/api/connect${endpoint.path}`;
		paths[path] ??= {};
		(paths[path] as Record<string, unknown>)[endpoint.method] = {
			summary: endpoint.summary,
			security: [{ CloudflareAccess: [] }],
			parameters,
			...(endpoint.body
				? {
						requestBody: {
							required: true,
							content: { "application/json": { schema: ref(endpoint.body) } },
						},
					}
				: {}),
			responses: {
				[endpoint.path === "/tokens" && writing ? "201" : "200"]: {
					description: "Success; all responses are no-store",
					content: { "application/json": { schema: endpoint.response } },
				},
				default: {
					description:
						"400 invalid input; 403 insufficient product authority; 404 unavailable key; 409 revoked; 412 stale version; 422 token quota; 428 missing If-Match; 429 rate limit; 503 encryption/audit unavailable",
					content: { "application/json": { schema: ref("Error") } },
				},
			},
		};
	}
	return {
		openapi: "3.1.0",
		info: {
			title: "Bat Connect Key Management",
			version: BAT_VERSION,
			description:
				"Requires verified Cloudflare Access plus product authority over every configured server and workstation. Keys may also carry an explicit workstationIds set for read-only workstation access, and a workstation-only key is valid with serverIds: []. Existing keys stay server-only until explicitly edited; workstation additions must also be within the issuer's authority. Empty keys require their owner or a global manager. All selected servers and workstations must be active and authorized. Expiry defaults to never. Changes take effect on the next Bearer request. Bearer tokens cannot call management endpoints. Legacy /servers/{serverId}/tokens routes remain compatible and server-only, with singleton creation when serverIds is omitted; scope/expiry/workstation edits use canonical routes.",
		},
		servers: [{ url: "https://bat.hexly.ai" }],
		paths,
		components: {
			securitySchemes: {
				CloudflareAccess: {
					type: "apiKey",
					in: "header",
					name: "Cf-Access-Jwt-Assertion",
					description:
						"Verified Access assertion, supplied by the Access edge for an authorized browser session.",
				},
			},
			schemas: CONNECT_SCHEMAS,
		},
	};
}
