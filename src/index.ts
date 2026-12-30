import { env } from "cloudflare:workers";
import { handleApi } from "./api/router.ts";

function isApiPath(pathname: string): boolean {
	return pathname === "/api" || pathname.startsWith("/api/");
}

export default {
	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);

		if (isApiPath(url.pathname)) {
			return handleApi(request, env);
		}

		// Non-API requests are served from the static assets binding with SPA
		// fallback (configured in cloudflare.config.ts).
		return env.ASSETS.fetch(request);
	},
} satisfies ExportedHandler;
