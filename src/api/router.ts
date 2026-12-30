import { error, json } from "./http.ts";
import { handleLogin, healthResponse, requireAuth } from "./auth.ts";
import { handleGetPrev, handleGetSync, handlePutSync } from "./sync.ts";
import { handleWeatherPassthrough } from "./weather.ts";

export interface WorkerEnv {
	FLAME_SYNC: KVNamespace;
	FLAME_TOKEN?: string;
}

function methodNotAllowed(allowed: Array<string>): Response {
	return json(
		{ error: "METHOD_NOT_ALLOWED" },
		{ status: 405, headers: { allow: allowed.join(", ") } },
	);
}

function withCommonHeaders(response: Response): Response {
	const headers = new Headers(response.headers);
	headers.set("x-content-type-options", "nosniff");
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}

export async function handleApi(request: Request, env: WorkerEnv): Promise<Response> {
	const url = new URL(request.url);
	const path = url.pathname;
	const method = request.method.toUpperCase();

	let response: Response;

	if (path === "/api/health") {
		if (method !== "GET") {
			return methodNotAllowed(["GET"]);
		}
		response = healthResponse();
	} else if (path === "/api/auth/login") {
		if (method !== "POST") {
			return methodNotAllowed(["POST"]);
		}
		response = await handleLogin(request, env, env.FLAME_SYNC);
	} else if (path === "/api/sync") {
		if (method === "GET" || method === "PUT") {
			const unauthorized = requireAuth(request, env.FLAME_TOKEN);
			if (unauthorized) {
				return withCommonHeaders(unauthorized);
			}
			response =
				method === "GET"
					? await handleGetSync(env.FLAME_SYNC)
					: await handlePutSync(request, env.FLAME_SYNC);
		} else {
			return methodNotAllowed(["GET", "PUT"]);
		}
	} else if (path === "/api/sync/prev") {
		if (method !== "GET") {
			return methodNotAllowed(["GET"]);
		}
		const unauthorized = requireAuth(request, env.FLAME_TOKEN);
		if (unauthorized) {
			return withCommonHeaders(unauthorized);
		}
		response = await handleGetPrev(env.FLAME_SYNC);
	} else if (path === "/api/weather/passthrough") {
		if (method !== "GET") {
			return methodNotAllowed(["GET"]);
		}
		const unauthorized = requireAuth(request, env.FLAME_TOKEN);
		if (unauthorized) {
			return withCommonHeaders(unauthorized);
		}
		response = await handleWeatherPassthrough(request);
	} else {
		// Unknown /api/* paths must never fall through to SPA assets.
		return withCommonHeaders(error("NOT_FOUND", 404));
	}

	// Log only request metadata, never tokens or payload bodies.
	console.log(JSON.stringify({ api: path, method, status: response.status }));
	return withCommonHeaders(response);
}
