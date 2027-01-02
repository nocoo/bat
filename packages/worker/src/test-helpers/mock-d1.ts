// Mock D1 database backed by bun:sqlite for tests
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const MIGRATION_PATH = resolve(__dirname, "../../migrations/0001_initial.sql");
const MIGRATION_TIER2_PATH = resolve(__dirname, "../../migrations/0003_tier2_tables.sql");
const MIGRATION_TIER3_PATH = resolve(__dirname, "../../migrations/0004_tier3_columns.sql");
const MIGRATION_INVENTORY_PATH = resolve(__dirname, "../../migrations/0005_host_inventory.sql");
const MIGRATION_PUBLIC_IP_PATH = resolve(__dirname, "../../migrations/0006_public_ip.sql");
const MIGRATION_PROBE_VERSION_PATH = resolve(__dirname, "../../migrations/0007_probe_version.sql");
const MIGRATION_SIGNAL_EXPANSION_PATH = resolve(
	__dirname,
	"../../migrations/0008_signal_expansion.sql",
);
const MIGRATION_SIGNAL_EXPANSION_HOURLY_PATH = resolve(
	__dirname,
	"../../migrations/0009_signal_expansion_hourly.sql",
);
const MIGRATION_SOFTWARE_COLUMN_PATH = resolve(
	__dirname,
	"../../migrations/0011_software_column.sql",
);
const MIGRATION_PORT_ALLOWLIST_PATH = resolve(
	__dirname,
	"../../migrations/0012_port_allowlist.sql",
);
const MIGRATION_HOST_EVENTS_PATH = resolve(__dirname, "../../migrations/0013_host_events.sql");
const MIGRATION_EVENTS_FK_SET_NULL_PATH = resolve(
	__dirname,
	"../../migrations/0014_events_fk_set_null.sql",
);
const MIGRATION_TOP_PROCESSES_PATH = resolve(__dirname, "../../migrations/0015_top_processes.sql");
const MIGRATION_WEBSITES_PATH = resolve(__dirname, "../../migrations/0016_websites.sql");
const MIGRATION_MAINTENANCE_PATH = resolve(
	__dirname,
	"../../migrations/0017_maintenance_window.sql",
);
const MIGRATION_TAGS_PATH = resolve(__dirname, "../../migrations/0010_tags.sql");
const MIGRATION_SETTINGS_PATH = resolve(__dirname, "../../migrations/0018_settings.sql");
const MIGRATION_AGENTS_PATH = resolve(__dirname, "../../migrations/0019_create_agents.sql");
const MIGRATION_ASSETS_PATH = resolve(__dirname, "../../migrations/0020_create_assets.sql");
const MIGRATION_BINDINGS_PATH = resolve(__dirname, "../../migrations/0021_create_bindings.sql");
const MIGRATION_AGENT_TAGS_PATH = resolve(__dirname, "../../migrations/0022_create_agent_tags.sql");
const MIGRATION_ASSET_TAGS_PATH = resolve(__dirname, "../../migrations/0023_create_asset_tags.sql");
const MIGRATION_CLI_TOKENS_PATH = resolve(__dirname, "../../migrations/0024_create_cli_tokens.sql");
const MIGRATION_HOST_DESCRIPTION_PATH = resolve(
	__dirname,
	"../../migrations/0025_host_description.sql",
);
const MIGRATION_TOP_PROCESSES_TO_HOSTS_PATH = resolve(
	__dirname,
	"../../migrations/0026_top_processes_to_hosts.sql",
);
const MIGRATION_DROP_TOP_PROCESSES_FROM_RAW_PATH = resolve(
	__dirname,
	"../../migrations/0027_drop_top_processes_from_raw.sql",
);

/**
 * D1PreparedStatement mock wrapping bun:sqlite Statement.
 * Mirrors the D1 interface: bind(), first(), all(), run(), raw().
 */
class MockD1PreparedStatement implements D1PreparedStatement {
	#db: Database;
	#sql: string;
	#bindings: unknown[] = [];

	// Expose SQL for batch() to determine query type
	readonly _sql: string;

	constructor(db: Database, sql: string) {
		this.#db = db;
		this.#sql = sql;
		this._sql = sql;
	}

	bind(...values: unknown[]): D1PreparedStatement {
		this.#bindings = values;
		return this;
	}

	async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
		const stmt = this.#db.prepare(this.#sql);
		const row = stmt.get(...this.#bindings) as Record<string, unknown> | null;
		if (!row) {
			return null;
		}
		if (colName) {
			return (row[colName] as T) ?? null;
		}
		return row as T;
	}

	async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
		const stmt = this.#db.prepare(this.#sql);
		const rows = stmt.all(...this.#bindings) as T[];
		return {
			results: rows,
			success: true,
			meta: {
				served_by: "mock-d1",
				duration: 0,
				changes: 0,
				last_row_id: 0,
				changed_db: false,
				size_after: 0,
				rows_read: rows.length,
				rows_written: 0,
			},
		};
	}

	async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
		const stmt = this.#db.prepare(this.#sql);
		const info = stmt.run(...this.#bindings);
		return {
			results: [] as T[],
			success: true,
			meta: {
				served_by: "mock-d1",
				duration: 0,
				changes: info.changes,
				last_row_id: Number(info.lastInsertRowid),
				changed_db: info.changes > 0,
				size_after: 0,
				rows_read: 0,
				rows_written: info.changes,
			},
		};
	}

	async raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[]> {
		const stmt = this.#db.prepare(this.#sql);
		const rows = stmt.values(...this.#bindings) as unknown[][];
		if (options?.columnNames) {
			return [stmt.columnNames as unknown as T, ...(rows as T[])];
		}
		return rows as T[];
	}

	executeBatch<T>(): D1Result<T> {
		const stmt = this.#db.prepare(this.#sql);
		const isReader = stmt.columnNames.length > 0;
		const rows = isReader ? (stmt.all(...this.#bindings) as T[]) : [];
		const changes = isReader ? 0 : stmt.run(...this.#bindings).changes;
		return {
			results: rows,
			success: true,
			meta: {
				served_by: "mock-d1",
				duration: 0,
				changes,
				last_row_id: 0,
				changed_db: changes > 0,
				size_after: 0,
				rows_read: rows.length,
				rows_written: changes,
			},
		};
	}
}

/**
 * Create an in-memory D1Database mock backed by bun:sqlite.
 * Applies the initial migration schema automatically.
 */
export function createMockD1(connectVersion: 28 | 29 = 29): D1Database {
	const db = new Database(":memory:");
	// WAL mode not needed for in-memory, but matches production
	db.exec("PRAGMA journal_mode = WAL");
	db.exec("PRAGMA foreign_keys = ON");

	// Apply migration schema
	const schema = readFileSync(MIGRATION_PATH, "utf-8");
	db.exec(schema);

	// Apply Tier 2 migration
	const tier2Schema = readFileSync(MIGRATION_TIER2_PATH, "utf-8");
	// Execute statements one by one (bun:sqlite doesn't support multi-statement exec)
	for (const stmt of tier2Schema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply Tier 3 migration
	const tier3Schema = readFileSync(MIGRATION_TIER3_PATH, "utf-8");
	for (const stmt of tier3Schema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply host inventory migration
	const inventorySchema = readFileSync(MIGRATION_INVENTORY_PATH, "utf-8");
	for (const stmt of inventorySchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply public_ip migration
	const publicIpSchema = readFileSync(MIGRATION_PUBLIC_IP_PATH, "utf-8");
	for (const stmt of publicIpSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply probe_version migration
	const probeVersionSchema = readFileSync(MIGRATION_PROBE_VERSION_PATH, "utf-8");
	for (const stmt of probeVersionSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply signal expansion migration (metrics_raw)
	const signalExpansionSchema = readFileSync(MIGRATION_SIGNAL_EXPANSION_PATH, "utf-8");
	for (const stmt of signalExpansionSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply signal expansion migration (metrics_hourly)
	const signalExpansionHourlySchema = readFileSync(MIGRATION_SIGNAL_EXPANSION_HOURLY_PATH, "utf-8");
	for (const stmt of signalExpansionHourlySchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply software column migration (tier2_snapshots)
	const softwareColumnSchema = readFileSync(MIGRATION_SOFTWARE_COLUMN_PATH, "utf-8");
	for (const stmt of softwareColumnSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply port allowlist migration
	const portAllowlistSchema = readFileSync(MIGRATION_PORT_ALLOWLIST_PATH, "utf-8");
	for (const stmt of portAllowlistSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply host events migration
	const hostEventsSchema = readFileSync(MIGRATION_HOST_EVENTS_PATH, "utf-8");
	for (const stmt of hostEventsSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply events FK set null migration
	const eventsFkSetNullSchema = readFileSync(MIGRATION_EVENTS_FK_SET_NULL_PATH, "utf-8");
	for (const stmt of eventsFkSetNullSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply top_processes migration
	const topProcessesSchema = readFileSync(MIGRATION_TOP_PROCESSES_PATH, "utf-8");
	for (const stmt of topProcessesSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply websites migration
	const websitesSchema = readFileSync(MIGRATION_WEBSITES_PATH, "utf-8");
	for (const stmt of websitesSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply maintenance window migration
	const maintenanceSchema = readFileSync(MIGRATION_MAINTENANCE_PATH, "utf-8");
	for (const stmt of maintenanceSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply tags migration
	const tagsSchema = readFileSync(MIGRATION_TAGS_PATH, "utf-8");
	for (const stmt of tagsSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply settings migration
	const settingsSchema = readFileSync(MIGRATION_SETTINGS_PATH, "utf-8");
	for (const stmt of settingsSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply agents migration
	const agentsSchema = readFileSync(MIGRATION_AGENTS_PATH, "utf-8");
	for (const stmt of agentsSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply assets migration
	const assetsSchema = readFileSync(MIGRATION_ASSETS_PATH, "utf-8");
	for (const stmt of assetsSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply bindings migration
	const bindingsSchema = readFileSync(MIGRATION_BINDINGS_PATH, "utf-8");
	for (const stmt of bindingsSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply agent_tags migration
	const agentTagsSchema = readFileSync(MIGRATION_AGENT_TAGS_PATH, "utf-8");
	for (const stmt of agentTagsSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply asset_tags migration
	const assetTagsSchema = readFileSync(MIGRATION_ASSET_TAGS_PATH, "utf-8");
	for (const stmt of assetTagsSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply cli_tokens migration
	const cliTokensSchema = readFileSync(MIGRATION_CLI_TOKENS_PATH, "utf-8");
	for (const stmt of cliTokensSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply host description migration
	const hostDescriptionSchema = readFileSync(MIGRATION_HOST_DESCRIPTION_PATH, "utf-8");
	for (const stmt of hostDescriptionSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply top_processes_to_hosts migration
	const topProcessesToHostsSchema = readFileSync(MIGRATION_TOP_PROCESSES_TO_HOSTS_PATH, "utf-8");
	for (const stmt of topProcessesToHostsSchema
		.split(";")
		.map((s) => s.trim())
		.filter(Boolean)) {
		db.exec(`${stmt};`);
	}

	// Apply drop_top_processes_from_raw migration.
	// This migration is hand-rolled CREATE/INSERT/DROP/RENAME, so it
	// contains comments and a multi-stmt body where ";" inside string
	// literals would confuse the naive .split(";") loop used above. Run
	// the entire file in one exec — bun:sqlite handles multi-stmt
	// scripts natively.
	const dropTopProcessesFromRawSchema = readFileSync(
		MIGRATION_DROP_TOP_PROCESSES_FROM_RAW_PATH,
		"utf-8",
	);
	db.exec(dropTopProcessesFromRawSchema);
	db.exec(readFileSync(resolve(__dirname, "../../migrations/0028_connect.sql"), "utf-8"));
	if (connectVersion === 29)
		db.exec(
			readFileSync(resolve(__dirname, "../../migrations/0029_connect_token_servers.sql"), "utf-8"),
		);

	if (connectVersion === 29)
		db.exec(readFileSync(resolve(__dirname, "../../migrations/0030_host_deletion.sql"), "utf-8"));
	// Workstation tables are independent of the Connect migration ladder.
	db.exec(readFileSync(resolve(__dirname, "../../migrations/0031_workstations.sql"), "utf-8"));
	db.exec(
		readFileSync(resolve(__dirname, "../../migrations/0032_connect_workstations.sql"), "utf-8"),
	);
	db.exec(
		readFileSync(resolve(__dirname, "../../migrations/0033_workstation_pairing.sql"), "utf-8"),
	);
	db.exec(
		readFileSync(resolve(__dirname, "../../migrations/0034_public_ip_families.sql"), "utf-8"),
	);
	db.exec(
		readFileSync(resolve(__dirname, "../../migrations/0035_drop_maintenance_window.sql"), "utf-8"),
	);
	db.exec(readFileSync(resolve(__dirname, "../../migrations/0036_host_billing.sql"), "utf-8"));
	db.exec(readFileSync(resolve(__dirname, "../../migrations/0037_host_contract.sql"), "utf-8"));
	db.exec(readFileSync(resolve(__dirname, "../../migrations/0038_retention_indexes.sql"), "utf-8"));
	if (connectVersion === 28) {
		db.exec(
			"CREATE TABLE IF NOT EXISTS deleted_hosts (host_id TEXT PRIMARY KEY, deleted_at INTEGER NOT NULL);",
		);
	}
	db.exec(readFileSync(resolve(__dirname, "../../migrations/0039_slim_storage.sql"), "utf-8"));
	db.exec(readFileSync(resolve(__dirname, "../../migrations/0040_host_hid_index.sql"), "utf-8"));
	db.exec(
		readFileSync(resolve(__dirname, "../../migrations/0041_connect_contract_trigger.sql"), "utf-8"),
	);
	return {
		prepare(sql: string): D1PreparedStatement {
			return new MockD1PreparedStatement(db, sql);
		},

		async exec(sql: string): Promise<D1ExecResult> {
			db.exec(sql);
			return {
				count: 1,
				duration: 0,
			};
		},

		async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
			return db.transaction(() =>
				statements.map((statement) => (statement as MockD1PreparedStatement).executeBatch<T>()),
			)();
		},

		async dump(): Promise<ArrayBuffer> {
			return new ArrayBuffer(0);
		},
	};
}
