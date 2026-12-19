import { Database } from "bun:sqlite";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import {
	closeSync,
	cpSync,
	existsSync,
	mkdirSync,
	openSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import workerConfig from "../../packages/worker/cloudflare.config.ts";
import {
	exportJWK,
	generateKeyPair,
	SignJWT,
} from "../../packages/worker/node_modules/jose/dist/webapi/index.js";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const workerRoot = join(root, "packages/worker");
export const storageRoot = join(workerRoot, ".cloudflare/environments");
export const LOCAL_D1_ID = "00000000-0000-4000-8000-000000000001";
export const LOCAL_KV_ID = "00000000000000000000000000000001";
const cli = join(root, "node_modules/.bin/cf");
const viteCli = join(workerRoot, "node_modules/vite/bin/vite.js");
const remoteKeys = [
	"CLOUDFLARE_API_TOKEN",
	"CLOUDFLARE_ACCOUNT_ID",
	"CF_API_TOKEN",
	"CLOUDFLARE_API_KEY",
	"CLOUDFLARE_EMAIL",
	"CF_API_KEY",
	"CF_EMAIL",
	"CF_ACCOUNT_ID",
	"CF_ACCESS_CLIENT_SECRET",
	"CF_ACCESS_CLIENT_ID",
	"BAT_WRITE_KEY",
	"BAT_READ_KEY",
];
export function isolatedEnvironment(source = process.env) {
	const env = { ...source };
	for (const key of remoteKeys) delete env[key];
	return env;
}
export function assertTestEnvironment() {
	if (remoteKeys.some((key) => process.env[key]))
		throw new Error("E2E refuses production credentials");
}
function files(path) {
	return readdirSync(path, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? files(join(path, e.name)) : [join(path, e.name)],
	);
}
function findOwnedD1Database(path) {
	const dbs = files(join(path, "state")).filter(
		(p) => p.endsWith(".sqlite") && !p.endsWith("/metadata.sqlite") && p.includes("/d1/"),
	);
	if (dbs.length !== 1) throw new Error("Expected one owned D1 database");
	if (realpathSync(dbs[0]) !== resolve(dbs[0])) throw new Error("Symlink database rejected");
	return dbs[0];
}
function initTestMarker(path, mode, owner) {
	const db = new Database(findOwnedD1Database(path), { readwrite: true, create: false });
	try {
		db.exec("PRAGMA busy_timeout = 5000;");
		db.exec(
			`CREATE TABLE _test_marker(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO _test_marker VALUES ('env','${mode === "demo" ? "demo" : "test"}'),('owner','${owner}');`,
		);
	} finally {
		db.close();
	}
}
export function verifyOwnership(path, owner) {
	if (resolve(path) !== join(storageRoot, owner) || !/^(demo|e2e-[a-f0-9-]{36})$/.test(owner))
		throw new Error("Foreign storage path");
	if (realpathSync(path) !== resolve(path)) throw new Error("Symlink storage rejected");
	const manifest = JSON.parse(readFileSync(join(path, "owner.json"), "utf8"));
	if (manifest.owner !== owner || manifest.application !== "bat")
		throw new Error("Foreign storage owner");
	const db = new Database(findOwnedD1Database(path), { readwrite: true, create: false });
	try {
		db.exec("PRAGMA busy_timeout = 5000;");
		const marker = db.query("SELECT value FROM _test_marker WHERE key='owner'").get();
		const context = db.query("SELECT value FROM _test_marker WHERE key='env'").get();
		if (marker?.value !== owner || context?.value !== (owner === "demo" ? "demo" : "test"))
			throw new Error("D1 ownership marker mismatch");
	} finally {
		db.close();
	}
	return manifest;
}
export function removeOwned(path, owner) {
	if (existsSync(join(path, "running.lock")))
		throw new Error("Storage is running; stop its launcher before reset");
	verifyOwnership(path, owner);
	rmSync(path, { recursive: true });
}
const batProcessPattern = /launcher\.mjs|\/cf\b|vite|workerd/;
function processCommand(pid) {
	try {
		return execFileSync("ps", ["-p", String(pid), "-o", "command="], {
			encoding: "utf8",
		}).trim();
	} catch {
		return "";
	}
}
/** The caller and everything it spawned: its own worker tree is never foreign. */
function processTree(rootPid) {
	const listing = spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" })?.stdout ?? "";
	const parents = new Map();
	for (const line of listing.split("\n")) {
		const [pid, ppid] = line.trim().split(/\s+/).map(Number);
		if (Number.isInteger(pid) && Number.isInteger(ppid)) parents.set(pid, ppid);
	}
	const tree = new Set([rootPid]);
	let grew = true;
	while (grew) {
		grew = false;
		for (const [pid, ppid] of parents) {
			if (!tree.has(pid) && tree.has(ppid)) {
				tree.add(pid);
				grew = true;
			}
		}
	}
	return tree;
}
/**
 * A running.lock survives a hard launcher kill. Reusing a store whose
 * launcher or wrangler/workerd children still live would put two workers on
 * one D1 file, so the lock is stale only when its holder is gone and nothing
 * keeps the state directory open. The calling launcher owns the lock it wrote
 * itself, so its own pid is never a foreign holder.
 */
export function heldStore(path, selfPid = process.pid) {
	const ownTree = processTree(selfPid);
	const lock = join(path, "running.lock");
	if (existsSync(lock)) {
		const pid = Number.parseInt(readFileSync(lock, "utf8"), 10);
		if (Number.isInteger(pid) && !ownTree.has(pid)) {
			let alive = false;
			try {
				process.kill(pid, 0);
				alive = true;
			} catch {
				/* process does not exist or is inaccessible */
			}
			const command = alive ? processCommand(pid) : "";
			if (batProcessPattern.test(command)) return `pid ${pid} (${command})`;
		}
	}
	const state = join(path, "state");
	if (existsSync(state)) {
		// lsof exits 1 on macOS even with matches, so read stdout, not the code.
		const holders = (spawnSync("lsof", ["-t", "+D", state], { encoding: "utf8" })?.stdout ?? "")
			.split("\n")
			.map((value) => Number.parseInt(value, 10))
			.filter((value) => Number.isInteger(value) && !ownTree.has(value));
		if (holders.length > 0) return `processes ${holders.join(", ")} holding ${state}`;
	}
	return null;
}
export function productionConfig() {
	return workerConfig({ mode: "production", command: "build" }).worker;
}
export function localConfig(path, identity, owner, extraVars = {}) {
	// The instance owns a private copy of the built assets: `bun run build`
	// rewrites packages/worker/static, which kills a running worker that
	// serves it. The copy is refreshed on every instance creation so a new
	// version never reuses stale files.
	const assetsDirectory = join(path, "static");
	const sourceAssets = join(workerRoot, "static");
	if (!existsSync(sourceAssets))
		throw new Error("Built dashboard assets are missing; run `bun run build` first");
	rmSync(assetsDirectory, { recursive: true, force: true });
	cpSync(sourceAssets, assetsDirectory, { recursive: true });
	const vars = {
		ENVIRONMENT: "development",
		CONNECT_DEPLOYMENT_ID: owner,
		CF_ACCESS_TEAM_DOMAIN: "bat-fixture.invalid",
		CF_ACCESS_AUD: owner,
		CF_ACCESS_LOCAL_JWKS: JSON.stringify({ keys: [identity.publicKey] }),
		CONNECT_MANAGERS: "email:operator@example.test",
		// Browser suites share one operator; keep the per-minute management budget from flaking them.
		CONNECT_MANAGEMENT_RATE_LIMIT: "6000",
		// Workstation suites issue several reports per minute per key.
		WORKSTATION_RATE_LIMIT: "6000",
		BAT_WRITE_KEY: identity.writeKey,
		BAT_READ_KEY: identity.readKey,
		CONNECT_TOKEN_KEYS: JSON.stringify({
			active: "fixture",
			keys: { fixture: identity.connectKey },
		}),
		...extraVars,
	};
	const previousVars = process.env.BAT_RUNTIME_VARS_JSON;
	process.env.BAT_RUNTIME_VARS_JSON = JSON.stringify(vars);
	let worker;
	try {
		worker = workerConfig({ mode: "runtime", command: "dev" }).worker;
	} finally {
		if (previousVars === undefined) delete process.env.BAT_RUNTIME_VARS_JSON;
		else process.env.BAT_RUNTIME_VARS_JSON = previousVars;
	}
	const config = {
		...worker,
		assetsDirectory,
		vars,
	};
	if (JSON.stringify(config).includes('"remote":true')) throw new Error("Remote bindings rejected");
	writeFileSync(join(path, "runtime-config.json"), JSON.stringify(config, null, 2), {
		mode: 0o600,
	});
	return config;
}
async function execute(args, extraEnv = {}) {
	const child = spawn(cli, args, {
		cwd: workerRoot,
		env: { ...isolatedEnvironment(), CI: "1", ...extraEnv },
		stdio: ["ignore", "pipe", "pipe"],
	});
	let output = "";
	child.stdout.on("data", (c) => (output += c));
	child.stderr.on("data", (c) => (output += c));
	const code = await new Promise((ok, fail) => {
		child.once("error", fail);
		child.once("exit", ok);
	});
	if (code !== 0)
		throw new Error(`Local Cloudflare CLI command failed (${code}): ${output.slice(-2500)}`);
	return output;
}
async function stopWorker(child) {
	if (!child || child.exitCode !== null || child.signalCode !== null) return;
	// The worker runs in its own process group so one signal reaches the
	// wrangler process and its workerd children; killing only the node
	// process leaves orphaned workerd holders on the store and its ports.
	const signal = (name) => {
		try {
			process.kill(-child.pid, name);
		} catch {
			child.kill(name);
		}
	};
	const exited = new Promise((resolve) => child.once("exit", resolve));
	signal("SIGTERM");
	await Promise.race([exited, Bun.sleep(5000)]);
	if (child.exitCode === null && child.signalCode === null) {
		signal("SIGKILL");
		await Promise.race([exited, Bun.sleep(5000)]);
	}
	if (child.exitCode === null && child.signalCode === null)
		throw new Error("Worker did not stop; owned storage retained");
}
/**
 * The Demo catalog stores captured ages as absolute epochs. Instead of
 * re-seeding an aging store (which would discard dashboard edits), the launcher
 * rebases every stored timestamp onto the current clock: one uniform delta keeps
 * the captured relative ages, the seeded freshness scenarios and the chart
 * windows exactly as reviewed.
 */
export const DEMO_FIXTURE_VERSION = 5;

export const DEMO_TIME_COLUMNS = [
	["hosts", ["boot_time", "last_seen", "identity_updated_at", "created_at", "top_processes_ts"]],
	["metrics_raw", ["ts"]],
	["metrics_hourly", ["hour_ts"]],
	["tier2_snapshots", ["ts"]],
	["alert_states", ["triggered_at"]],
	["alert_pending", ["first_seen"]],
	["port_allowlist", ["created_at"]],
	[
		"workstations",
		["created_at", "last_seen_at", "latest_report_received_at", "latest_report_finished_at"],
	],
	["workstation_reports", ["received_at", "started_at", "finished_at"]],
	["workstation_connectivity", ["received_at"]],
	["agents", ["created_at", "last_seen_at"]],
	["assets", ["created_at", "updated_at"]],
	["events", ["created_at"]],
];

/**
 * Samples are denser than one minute, so a single `value + delta` update would
 * collide with rows it has not moved yet inside the (host_id, ts) unique keys.
 * Those columns move through their negation first, which no stored sample uses.
 */
export const DEMO_DENSE_COLUMNS = [
	["metrics_raw", "ts"],
	["metrics_hourly", "hour_ts"],
];

/** Rows newer than the current anchor are real dashboard edits; never move those. */
export function demoRebaseSql(from, to) {
	if (!Number.isInteger(from) || !Number.isInteger(to) || from <= 0 || to <= 0)
		throw new Error("demo rebase needs epoch seconds");
	const delta = to - from;
	if (delta < 0) throw new Error("demo rebase cannot move the clock backwards");
	if (delta === 0) return "";
	const dense = new Map(DEMO_DENSE_COLUMNS.map(([table, column]) => [`${table}.${column}`, true]));
	return DEMO_TIME_COLUMNS.flatMap(([table, columns]) =>
		columns.flatMap((column) =>
			dense.has(`${table}.${column}`)
				? [
						`UPDATE ${table} SET ${column}=-${column} WHERE ${column} IS NOT NULL AND ${column}<=${from};`,
						`UPDATE ${table} SET ${column}=${delta}-${column} WHERE ${column}<0;`,
					]
				: [
						`UPDATE ${table} SET ${column}=${column}+${delta} WHERE ${column} IS NOT NULL AND ${column}<=${from};`,
					],
		),
	).join("\n");
}

function demoManifest(path) {
	try {
		return JSON.parse(readFileSync(join(path, "owner.json"), "utf8"));
	} catch {
		return null;
	}
}

export async function createRuntime({
	mode = "e2e",
	dataset = "empty",
	anchor = Math.floor(Date.now() / 1000),
} = {}) {
	if (!["demo", "e2e"].includes(mode)) throw new Error("Invalid local mode");
	const owner = mode === "demo" ? "demo" : `e2e-${randomUUID()}`;
	const path = join(storageRoot, owner);
	if (mode === "demo" && existsSync(path) && !existsSync(join(path, "running.lock"))) {
		const manifest = demoManifest(path);
		if (manifest?.fixtureVersion !== DEMO_FIXTURE_VERSION) {
			verifyOwnership(path, owner);
			rmSync(path, { recursive: true });
		}
	}
	const fresh = !existsSync(path);
	mkdirSync(path, { recursive: true });
	const lock = join(path, "running.lock");
	const holder = heldStore(path);
	if (holder)
		throw new Error(`Storage ${owner} is still in use by ${holder}; stop it before reuse`);
	if (existsSync(lock)) rmSync(lock);
	closeSync(openSync(lock, "wx", 0o600));
	writeFileSync(lock, String(process.pid));
	let provider, child;
	try {
		let identity;
		if (fresh) {
			mkdirSync(path, { recursive: true });
			writeFileSync(
				join(path, "owner.json"),
				JSON.stringify({
					application: "bat",
					owner,
					anchor,
					dataset,
					fixtureVersion: DEMO_FIXTURE_VERSION,
					ready: false,
				}),
				{ mode: 0o600 },
			);
			const pair = await generateKeyPair("RS256", { extractable: true });
			identity = {
				publicKey: { ...(await exportJWK(pair.publicKey)), kid: owner, alg: "RS256" },
				privateKey: await exportJWK(pair.privateKey),
				writeKey: randomBytes(32).toString("hex"),
				readKey: randomBytes(32).toString("hex"),
				connectKey: randomBytes(32).toString("base64url"),
			};
			writeFileSync(join(path, "identity.json"), JSON.stringify(identity), { mode: 0o600 });
		} else {
			const manifest = verifyOwnership(path, owner);
			if (!manifest.ready)
				throw new Error(
					"Incomplete fixture initialization; inspect the retained store before explicit reset",
				);
			anchor = manifest.anchor;
			identity = JSON.parse(readFileSync(join(path, "identity.json"), "utf8"));
		}
		provider = Bun.serve({
			hostname: "127.0.0.1",
			port: 0,
			fetch: (request) =>
				new URL(request.url).pathname === "/profile"
					? Response.json({
							name: "Morgan Chen",
							avatar:
								"data:image/svg+xml," +
								encodeURIComponent(
									'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="48" fill="#365f70"/><text x="48" y="59" text-anchor="middle" fill="white" font-family="sans-serif" font-size="32">MC</text></svg>',
								),
						})
					: new Response("Not found", { status: 404 }),
		});
		const config = localConfig(path, identity, owner, {
			AUTHOR_PROFILE_URL: `http://127.0.0.1:${provider.port}/profile`,
		});
		const sql = async (statement) => {
			const db = new Database(findOwnedD1Database(path), { readwrite: true, create: false });
			try {
				db.exec("PRAGMA busy_timeout = 5000;");
				if (/^\s*SELECT\b/i.test(statement)) {
					return JSON.stringify(db.query(statement).all());
				}
				db.exec(statement);
				return "";
			} finally {
				db.close();
			}
		};
		if (!fresh) verifyOwnership(path, owner);
		await execute(
			[
				"d1",
				"migrations",
				"apply",
				LOCAL_D1_ID,
				"--local",
				"--persist-to",
				join(path, "state"),
				"--dir",
				join(workerRoot, "migrations"),
			],
			{ BAT_RUNTIME_VARS_JSON: JSON.stringify(config.vars) },
		);
		if (fresh) initTestMarker(path, mode, owner);
		verifyOwnership(path, owner);
		if (fresh && dataset !== "empty") {
			const { fixtureSql } = await import("./fixtures.mjs");
			await sql(fixtureSql(dataset, anchor));
		}
		const rebase = async (now = Math.floor(Date.now() / 1000)) => {
			if (mode !== "demo" || now <= anchor) return;
			await sql(demoRebaseSql(anchor, now));
			anchor = now;
			const manifest = verifyOwnership(path, owner);
			writeFileSync(join(path, "owner.json"), JSON.stringify({ ...manifest, anchor }), {
				mode: 0o600,
			});
		};
		if (mode === "demo" && !fresh) await rebase();
		const log = join(path, "worker.log"),
			fd = openSync(log, "w");
		child = spawn(
			"node",
			[viteCli, "dev", "--mode", "runtime", "--host", "127.0.0.1", "--port", "0", "--bypass-lock"],
			{
				cwd: workerRoot,
				env: {
					...isolatedEnvironment(),
					BAT_RUNTIME_VARS_JSON: JSON.stringify(config.vars),
					BAT_RUNTIME_PERSIST_PATH: join(path, "state"),
					BAT_RUNTIME_PUBLIC_DIR: config.assetsDirectory,
				},
				stdio: ["ignore", fd, fd],
				detached: true,
			},
		);
		closeSync(fd);
		let base,
			healthy = false;
		for (let i = 0; i < 120; i++) {
			if (child.exitCode !== null) throw new Error(`Worker exited; see ${log}`);
			// eslint-disable-next-line no-control-regex
			const cleanLog = readFileSync(log, "utf8").replace(/\x1b\[[0-9;]*m/g, "");
			const ready = cleanLog.matchAll(/Local:\s+http:\/\/(?:localhost|127\.0\.0\.1):(\d+)/g);
			const last = [...ready].at(-1);
			if (last) {
				base = `http://127.0.0.1:${last[1]}`;
				try {
					if ((await fetch(`${base}/api/live`, { signal: AbortSignal.timeout(2000) })).ok) {
						healthy = true;
						break;
					}
				} catch {
					/* worker not yet listening */
				}
			}
			await Bun.sleep(250);
		}
		if (!healthy) {
			child.kill();
			throw new Error(`Local Worker readiness timeout: ${log}`);
		}
		const { importJWK } =
			await import("../../packages/worker/node_modules/jose/dist/webapi/index.js");
		const key = await importJWK(identity.privateKey, "RS256");
		const token = async (email = "operator@example.test", options = {}) =>
			new SignJWT({ email, name: "Morgan Chen", ...options })
				.setProtectedHeader({ alg: "RS256", kid: owner })
				.setIssuer("https://bat-fixture.invalid")
				.setAudience(owner)
				.setIssuedAt()
				.setExpirationTime("2h")
				.sign(key);
		if (fresh && dataset === "demo") {
			const { seedScenarios } = await import("./fixtures.mjs");
			await seedScenarios(base, await token());
		}
		if (fresh) {
			const manifest = verifyOwnership(path, owner);
			writeFileSync(join(path, "owner.json"), JSON.stringify({ ...manifest, ready: true }), {
				mode: 0o600,
			});
		}
		let closed = false;
		return {
			path,
			owner,
			base,
			get anchor() {
				return anchor;
			},
			rebase,
			workerPid: child.pid,
			identity,
			token,
			sql,
			/** Synchronous teardown for signal handlers: Bun does not await async handlers. */
			killNow() {
				if (closed) return;
				closed = true;
				try {
					provider.stop(true);
				} catch {
					/* ignore shutdown errors */
				}
				for (const name of ["SIGTERM", "SIGKILL"]) {
					try {
						process.kill(-child.pid, name);
					} catch {
						try {
							child.kill(name);
						} catch {
							/* process already exited */
						}
					}
				}
				rmSync(lock, { force: true });
			},
			async close({ remove = mode === "e2e" } = {}) {
				if (closed) return;
				closed = true;
				verifyOwnership(path, owner);
				provider.stop(true);
				await stopWorker(child);
				rmSync(lock);
				if (remove) removeOwned(path, owner);
			},
		};
	} catch (error) {
		provider?.stop(true);
		await stopWorker(child);
		rmSync(lock, { force: true });
		if (mode === "e2e") {
			const evidence = join(workerRoot, ".cloudflare/environment-failures");
			mkdirSync(evidence, { recursive: true });
			const log = join(path, "worker.log");
			writeFileSync(
				join(evidence, `${owner}.log`),
				String(error) + (existsSync(log) ? `\n${readFileSync(log, "utf8")}` : ""),
				{ mode: 0o600 },
			);
			try {
				removeOwned(path, owner);
			} catch {
				throw new Error(`Startup failed; ownership could not be verified, retained ${path}`, {
					cause: error,
				});
			}
		}
		throw error;
	}
}
