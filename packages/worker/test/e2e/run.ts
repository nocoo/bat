import { resolve } from "node:path";

import { startTestEnvironment } from "../../../../scripts/environments/test-process.mjs";

const workerDir = resolve(import.meta.dirname, "../..");
const runtime = await startTestEnvironment("empty");
let exitCode: number;
try {
	const proc = Bun.spawn(
		["bun", "test", "--preload", "./test/e2e/diagnostics.ts", "--timeout", "60000", "test/e2e"],
		{
			cwd: workerDir,
			env: {
				...process.env,
				BAT_E2E_BASE: runtime.base,
				BAT_E2E_WORKER: runtime.worker,
				BAT_E2E_WRITE_KEY: runtime.writeKey,
				BAT_E2E_READ_KEY: runtime.readKey,
				BAT_E2E_ACCESS_KEY: JSON.stringify(runtime.access.privateKey),
				BAT_E2E_ACCESS_ISSUER: runtime.access.issuer,
				BAT_E2E_ACCESS_AUDIENCE: runtime.access.audience,
				BAT_E2E_ACCESS_KID: runtime.access.kid,
			},
			stdin: "inherit",
			stdout: "inherit",
			stderr: "inherit",
		},
	);
	exitCode = await proc.exited;
} finally {
	await runtime.close();
}
process.exit(exitCode);
