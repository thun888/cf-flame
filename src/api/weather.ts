import { error, json } from "./http.ts";

const ALLOWED_HOSTS = new Set(["devapi.qweather.com", "api.qweather.com"]);

const HOST_SUFFIX = ".qweatherapi.com";

const ALLOWED_PATHS = new Set(["/v7/weather/now", "/geo/v2/city/lookup"]);

/**
 * Dedicated QWeather API Hosts look like `h2a9cf3mhs.xy.qweatherapi.com`
 * (multiple labels before the shared suffix), so dots are allowed in the prefix.
 */
export function isAllowedQWeatherHost(host: string): boolean {
	const normalized = host.trim().toLowerCase();
	if (ALLOWED_HOSTS.has(normalized)) {
		return true;
	}
	if (!normalized.endsWith(HOST_SUFFIX)) {
		return false;
	}
	const prefix = normalized.slice(0, -HOST_SUFFIX.length);
	if (prefix.length === 0 || prefix.length > 200) {
		return false;
	}
	return /^(?:[a-z0-9-]+\.)*[a-z0-9-]+$/.test(prefix);
}

/**
 * Stateless QWeather passthrough fallback (used only when browser direct CORS
 * fails). Credentials arrive in the X-QW-Api-Key header and are forwarded
 * without being stored or logged.
 */
export async function handleWeatherPassthrough(request: Request): Promise<Response> {
	const url = new URL(request.url);
	const path = url.searchParams.get("path") ?? "";
	const host = (url.searchParams.get("host") ?? "devapi.qweather.com").toLowerCase();

	if (!ALLOWED_PATHS.has(path)) {
		return error("INVALID_BODY", 400);
	}
	if (!isAllowedQWeatherHost(host)) {
		return error("INVALID_BODY", 400);
	}

	const apiKey = request.headers.get("x-qw-api-key");
	if (!apiKey) {
		return error("INVALID_BODY", 400);
	}

	const forwardUrl = new URL(`https://${host}${path}`);
	const location = url.searchParams.get("location") ?? "";
	if (location.length > 200) {
		return error("INVALID_BODY", 400);
	}
	forwardUrl.searchParams.set("location", location);
	const lang = url.searchParams.get("lang");
	if (lang) {
		forwardUrl.searchParams.set("lang", lang.slice(0, 16));
	}

	let upstream: Response;
	try {
		upstream = await fetch(forwardUrl.toString(), {
			method: "GET",
			headers: {
				"X-QW-Api-Key": apiKey,
				Accept: "application/json",
			},
			signal: AbortSignal.timeout(8000),
		});
	} catch {
		return error("UPSTREAM_ERROR", 504);
	}

	const text = await upstream.text();
	return new Response(text, {
		status: upstream.ok ? 200 : upstream.status,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
		},
	});
}

export { json };
