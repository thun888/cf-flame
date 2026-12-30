import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import workersLint from "@cloudflare/oxlint-config/vite-plus";
import { cloudflare } from "@cloudflare/vite-plugin";
import type { Plugin } from "vite";
import { defineConfig } from "vite-plus";

function pwaServiceWorker(): Plugin {
	const templatePath = fileURLToPath(new URL("./app/pwa/sw.js", import.meta.url));
	return {
		name: "flame-pwa-service-worker",
		apply: "build",
		generateBundle() {
			const version = Date.now().toString(36);
			const source = readFileSync(templatePath, "utf8").replaceAll("__FLAME_SW_VERSION__", version);
			this.emitFile({ type: "asset", fileName: "sw.js", source });
		},
	};
}

export default defineConfig({
	plugins: [react(), cloudflare(), pwaServiceWorker()],
	publicDir: "app/public",
	fmt: { useTabs: true },
	lint: {
		extends: [workersLint],
		env: workersLint.env,
		ignorePatterns: [...workersLint.ignorePatterns, "app/**"],
		options: { typeAware: true, typeCheck: true },
		overrides: [
			{
				// `import * as entrypoint` lets defineConfig infer the Worker's types.
				// cf only reads the entrypoint's path and doesn't load the module.
				files: ["cloudflare.config.ts"],
				rules: { "import/no-namespace": "off" },
			},
			{
				// Workers Logs captures console output from the Worker.
				files: ["src/**"],
				rules: {
					"no-console": ["error", { allow: ["log", "warn", "error"] }],
				},
			},
			{
				// Ported Flame frontend: keep lint focused on the Worker layer.
				files: ["app/**"],
				rules: {
					"no-console": "off",
				},
			},
		],
	},
});
