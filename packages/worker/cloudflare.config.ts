import { bindings, defineConfig, exports, triggers } from "cf/config";

const PROD_D1_ID = "89d4d080-3f18-4a40-a118-9f97c5cce2ae";
const PROD_KV_ID = "57d8209ea2394f4cb76436a964b5618b";
const LOCAL_D1_ID = "00000000-0000-4000-8000-000000000001";
const LOCAL_KV_ID = "00000000000000000000000000000001";

const sharedWorker = {
	compatibilityDate: "2025-03-14",
	entrypoint: "src/entry.ts",
	workersDev: false,
	previewUrls: false,
	limits: {
		cpuMs: 1000,
	},
	observability: {
		enabled: false,
	},
	assets: {
		notFoundHandling: "single-page-application" as const,
		runWorkerFirst: true,
	},
	exports: {
		ConnectCoordinator: exports.durableObject({
			storage: "sqlite",
		}),
	},
};

const edgeLimiter = bindings.rateLimit({
	namespace: "702501",
	simple: {
		limit: 600,
		period: 60,
	},
});

function readLocalVars(): Record<string, ReturnType<typeof bindings.text>> {
	const raw = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
		?.env?.BAT_RUNTIME_VARS_JSON;
	if (!raw) {
		throw new Error("BAT_RUNTIME_VARS_JSON is required in local mode");
	}
	const parsed = JSON.parse(raw) as Record<string, string>;
	return Object.fromEntries(
		Object.entries(parsed).map(([key, value]) => [key, bindings.text(value)]),
	);
}

export default defineConfig((ctx) => {
	switch (ctx.mode) {
		case "runtime": {
			return {
				worker: {
					...sharedWorker,
					name: "bat-local",
					triggers: [],
					env: {
						...readLocalVars(),
						DB: bindings.d1({
							name: "bat-db",
							id: LOCAL_D1_ID,
						}),
						BAT_KV: bindings.kv({
							id: LOCAL_KV_ID,
						}),
						CONNECT_COORDINATOR: bindings.durableObject({
							worker: "bat-local",
							exportName: "ConnectCoordinator",
						}),
						CONNECT_EDGE_LIMITER: edgeLimiter,
						ASSETS: bindings.assets(),
					},
				},
			};
		}
		case "production": {
			return {
				worker: {
					...sharedWorker,
					name: "bat",
					domains: ["bat-ingest.worker.hexly.ai", "bat.hexly.ai"],
					triggers: [
						triggers.scheduled({
							schedule: "0 * * * *",
						}),
					],
					env: {
						ENVIRONMENT: bindings.text("production"),
						CONNECT_DEPLOYMENT_ID: bindings.text("bat-production"),
						DB: bindings.d1({
							name: "bat-db",
							id: PROD_D1_ID,
						}),
						BAT_KV: bindings.kv({
							id: PROD_KV_ID,
						}),
						CONNECT_COORDINATOR: bindings.durableObject({
							worker: "bat",
							exportName: "ConnectCoordinator",
						}),
						CONNECT_EDGE_LIMITER: edgeLimiter,
						ASSETS: bindings.assets(),
					},
				},
			};
		}
		default: {
			return {
				worker: {
					...sharedWorker,
					name: "bat",
					triggers: [
						triggers.scheduled({
							schedule: "0 * * * *",
						}),
					],
					env: {
						ENVIRONMENT: bindings.text("development"),
						CONNECT_DEPLOYMENT_ID: bindings.text("bat-local"),
						DB: bindings.d1({
							name: "bat-db",
							id: PROD_D1_ID,
						}),
						CONNECT_COORDINATOR: bindings.durableObject({
							worker: "bat",
							exportName: "ConnectCoordinator",
						}),
						CONNECT_EDGE_LIMITER: edgeLimiter,
						ASSETS: bindings.assets(),
					},
				},
			};
		}
	}
});
