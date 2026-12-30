import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "cf-flame",
		compatibilityDate: "2026-12-17",
		entrypoint,
		assets: {
			notFoundHandling: "single-page-application",
			runWorkerFirst: ["/api/*"],
		},
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true, headSamplingRate: 0.05 },
			issues: { enabled: true },
		},
		env: {
			// Static assets (SPA fallback configured above).
			ASSETS: bindings.assets(),
			// Single KV namespace holding `latest` + `prev` snapshots.
			FLAME_SYNC: bindings.kv(),
			// API bearer token secret: `npx wrangler secret put FLAME_TOKEN` (or `cf` secret command).
			FLAME_TOKEN: bindings.secret(),
		},
	},
});
