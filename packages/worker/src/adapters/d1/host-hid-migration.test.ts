import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const MIGRATION = "0040_host_hid_index.sql";
const migrationsDir = fileURLToPath(new URL("../../../migrations/", import.meta.url));

function migrateBefore(stopAt: string): Database {
	const db = new Database(":memory:");
	db.exec("PRAGMA foreign_keys = ON;");
	for (const file of readdirSync(migrationsDir).sort()) {
		if (!file.endsWith(".sql") || file >= stopAt) break;
		db.exec(readFileSync(join(migrationsDir, file), "utf8"));
	}
	return db;
}

describe("0040 host hid index migration", () => {
	test("adds hid column and index without dropping existing hosts", () => {
		const db = migrateBefore(MIGRATION);
		db.prepare("INSERT INTO hosts (host_id, hostname, last_seen) VALUES (?, ?, ?)").run(
			"jp1.nocoo.cloud",
			"jp1",
			1_700_000_000,
		);

		db.exec(readFileSync(join(migrationsDir, MIGRATION), "utf8"));

		expect(
			db.prepare("SELECT name FROM _migrations WHERE name = '0040_host_hid_index'").get(),
		).toEqual({ name: "0040_host_hid_index" });

		const columns = db.prepare("PRAGMA table_info(hosts)").all() as { name: string }[];
		expect(columns.some((c) => c.name === "hid")).toBe(true);

		const indexes = db.prepare("PRAGMA index_list(hosts)").all() as { name: string }[];
		expect(indexes.some((i) => i.name === "idx_hosts_hid")).toBe(true);

		const row = db
			.prepare("SELECT host_id, hid FROM hosts WHERE host_id = ?")
			.get("jp1.nocoo.cloud") as { host_id: string; hid: string | null };
		expect(row).toEqual({ host_id: "jp1.nocoo.cloud", hid: null });
	});
});
