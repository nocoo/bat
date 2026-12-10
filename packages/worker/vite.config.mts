import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

const publicDir = process.env.BAT_RUNTIME_PUBLIC_DIR || "static";
const persistPath = process.env.BAT_RUNTIME_PERSIST_PATH;

export default defineConfig({
	publicDir,
	plugins: [
		cloudflare(
			persistPath
				? {
						persistState: { path: persistPath },
						inspectorPort: false,
					}
				: {},
		),
	],
});
