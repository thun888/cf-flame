import { WEATHER_CACHE_TTL_MS, WEATHER_TIMEOUT_MS } from "../constants";
import type { Weather, WeatherSettings } from "../interfaces";
import { apiPassthrough } from "./apiClient";
import { repository } from "./repository";

export type WeatherErrorCode =
	| "WX_UPSTREAM"
	| "WX_AUTH"
	| "WX_RATELIMIT"
	| "WX_TIMEOUT"
	| "WX_CONFIG"
	| "WX_HOST_REQUIRED"
	| "WX_RESTRICTED"
	| "WX_NOT_FOUND"
	| "WX_NO_RESULT";

export interface WeatherSuccess {
	ok: true;
	weather: Weather;
	stale: boolean;
	fetchedAt: number;
}

export type WeatherFetchResult = WeatherSuccess | { ok: false; error: WeatherErrorCode };

export interface CityLocation {
	id: string;
	name: string;
	adm1: string;
	adm2: string;
	country: string;
}

export type CityLookupResult =
	| { ok: true; locations: Array<CityLocation> }
	| { ok: false; error: WeatherErrorCode };

const LOCATION_ID_RE = /^\d{6,9}$/;
const DEFAULT_HOST = "devapi.qweather.com";
const CACHE_LANG = "zh";

export function weatherErrorMessage(code: WeatherErrorCode): string {
	switch (code) {
		case "WX_AUTH":
			return "和风天气 API Key 或 API Host 被拒绝，请检查凭证。";
		case "WX_RATELIMIT":
			return "和风天气请求超出频率限制，请稍后重试。";
		case "WX_TIMEOUT":
			return "和风天气请求超时。";
		case "WX_CONFIG":
			return "天气设置不完整或无效。";
		case "WX_HOST_REQUIRED":
			return "城市搜索必须填写和风天气控制台中的专属 API Host（形如 h2a9cf3mhs.xy.qweatherapi.com）。";
		case "WX_RESTRICTED":
			return "和风天气拒绝了请求（Security Restriction）。请到和风天气控制台 → 项目管理 → 凭据 → API 限制，确认已允许「GeoAPI 城市搜索」；如设置了网址限制，请加入当前站点域名。";
		case "WX_NOT_FOUND":
			return "和风天气接口返回 404：城市搜索必须使用控制台中的专属 API Host，不能使用 devapi.qweather.com。";
		case "WX_NO_RESULT":
			return "未找到匹配的城市，请尝试输入更完整的城市名（例如“广州”），或手动填写 Location ID。";
		default:
			return "和风天气服务暂时不可用。";
	}
}

export function normalizeApiHost(input: string | undefined): string | null {
	const raw = (input ?? "").trim();
	if (!raw) {
		return DEFAULT_HOST;
	}
	const stripped = raw
		.replace(/^https?:\/\//i, "")
		.replace(/\/.*$/, "")
		.toLowerCase();
	if (
		/^(?:[a-z0-9-]+\.)*qweatherapi\.com$/.test(stripped) ||
		stripped === "devapi.qweather.com" ||
		stripped === "api.qweather.com"
	) {
		return stripped;
	}
	return null;
}

export function validateWeatherSettings(settings: WeatherSettings): WeatherErrorCode | null {
	if (!settings.enabled) {
		return null;
	}
	if (!settings.apiKey.trim()) {
		return "WX_CONFIG";
	}
	if (!LOCATION_ID_RE.test(settings.locationId)) {
		return "WX_CONFIG";
	}
	if (normalizeApiHost(settings.apiHost) === null) {
		return "WX_CONFIG";
	}
	return null;
}

function classifyUpstreamCode(code: unknown, text: unknown): WeatherErrorCode | null {
	const codeStr = typeof code === "string" ? code : typeof code === "number" ? String(code) : "";
	if (codeStr === "401" || codeStr === "403") {
		return classifyUpstreamMessage(text) ?? "WX_AUTH";
	}
	if (codeStr === "429") {
		return "WX_RATELIMIT";
	}
	if (codeStr === "404") {
		return "WX_NO_RESULT";
	}
	if (codeStr !== "200") {
		return "WX_UPSTREAM";
	}
	return null;
}

function classifyUpstreamMessage(text: unknown): WeatherErrorCode | null {
	if (typeof text !== "string") {
		return null;
	}
	const lower = text.toLowerCase();
	if (lower.includes("key") || lower.includes("auth") || lower.includes("token")) {
		return "WX_AUTH";
	}
	return null;
}

function problemErrorCode(body: unknown): WeatherErrorCode | null {
	if (!body || typeof body !== "object") {
		return null;
	}
	const problem = (body as { error?: unknown }).error;
	if (!problem || typeof problem !== "object") {
		return null;
	}
	const p = problem as { type?: unknown; title?: unknown };
	const type = typeof p.type === "string" ? p.type.toLowerCase() : "";
	const title = typeof p.title === "string" ? p.title.toLowerCase() : "";
	if (type.includes("security-restriction") || title.includes("security restriction")) {
		return "WX_RESTRICTED";
	}
	if (
		type.includes("no-such-location") ||
		title.includes("no such location") ||
		type.includes("no-result") ||
		title.includes("no result")
	) {
		return "WX_NO_RESULT";
	}
	if (type.includes("not-found") || title.includes("not found")) {
		return "WX_NOT_FOUND";
	}
	return null;
}

export function classifyUpstreamResponse(status: number, body: unknown): WeatherErrorCode | null {
	const problem = problemErrorCode(body);
	if (problem) {
		return problem;
	}
	const code = body && typeof body === "object" ? (body as { code?: unknown }).code : undefined;
	if (status === 401) {
		return "WX_AUTH";
	}
	if (status === 403) {
		return "WX_AUTH";
	}
	if (status === 404) {
		return "WX_NOT_FOUND";
	}
	if (status === 429) {
		return "WX_RATELIMIT";
	}
	if (status >= 400) {
		const byCode = classifyUpstreamCode(code, undefined);
		return byCode === "WX_AUTH" || byCode === "WX_RATELIMIT" ? byCode : "WX_UPSTREAM";
	}
	if (code === undefined) {
		return "WX_UPSTREAM";
	}
	return classifyUpstreamCode(code, (body as { message?: unknown } | null)?.message);
}

async function directGet(
	url: string,
	apiKey: string,
): Promise<{ ok: true; body: unknown } | { ok: false; error: WeatherErrorCode }> {
	let response: Response;
	try {
		response = await fetch(url, {
			method: "GET",
			headers: {
				"X-QW-Api-Key": apiKey,
				Accept: "application/json",
			},
			signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
		});
	} catch (error) {
		const name = (error as { name?: string } | null)?.name;
		if (name === "TimeoutError" || name === "AbortError") {
			return { ok: false, error: "WX_TIMEOUT" };
		}
		// Network/CORS failure: signal caller to try the passthrough fallback.
		return { ok: false, error: "WX_CONFIG" };
	}

	let body: unknown = null;
	try {
		const text = await response.text();
		body = text ? (JSON.parse(text) as unknown) : null;
	} catch {
		return { ok: false, error: "WX_UPSTREAM" };
	}

	const upstreamError = classifyUpstreamResponse(response.status, body);
	if (upstreamError) {
		return { ok: false, error: upstreamError };
	}
	return { ok: true, body };
}

async function requestQWeather(
	path: string,
	params: Record<string, string>,
	settings: WeatherSettings,
): Promise<{ ok: true; body: unknown } | { ok: false; error: WeatherErrorCode }> {
	const host = normalizeApiHost(settings.apiHost);
	if (!host) {
		return { ok: false, error: "WX_CONFIG" };
	}
	const apiKey = settings.apiKey.trim();

	const url = new URL(`https://${host}${path}`);
	for (const [key, value] of Object.entries(params)) {
		url.searchParams.set(key, value);
	}

	let directError: WeatherErrorCode | null = null;
	try {
		const direct = await directGet(url.toString(), apiKey);
		if (direct.ok) {
			return direct;
		}
		directError = direct.error;
		if (direct.error !== "WX_CONFIG") {
			return direct;
		}
	} catch {
		directError = "WX_CONFIG";
	}

	// CORS/network fallback through the stateless Worker passthrough.
	const token = await repository.getMeta<string>("token");
	if (!token) {
		return { ok: false, error: "WX_UPSTREAM" };
	}

	const passthrough = await apiPassthrough(
		token,
		path,
		{ host, location: params.location ?? "", lang: params.lang },
		{ "X-QW-Api-Key": apiKey },
	);
	if (!passthrough.ok) {
		if (passthrough.kind === "timeout") {
			return { ok: false, error: "WX_TIMEOUT" };
		}
		const problem = problemErrorCode(passthrough.details);
		if (problem) {
			return { ok: false, error: problem };
		}
		if (passthrough.status === 404) {
			return { ok: false, error: "WX_NOT_FOUND" };
		}
		if (passthrough.kind === "auth" || passthrough.status === 401 || passthrough.status === 403) {
			return { ok: false, error: "WX_AUTH" };
		}
		if (passthrough.status === 429) {
			return { ok: false, error: "WX_RATELIMIT" };
		}
		return { ok: false, error: "WX_UPSTREAM" };
	}
	const body = passthrough.data;
	const upstreamError = classifyUpstreamResponse(200, body);
	if (upstreamError) {
		return { ok: false, error: upstreamError };
	}
	return { ok: true, body };
}

export function mapQWeatherNow(body: unknown): Weather | null {
	if (!body || typeof body !== "object") {
		return null;
	}
	const now = (body as { now?: Record<string, unknown> }).now;
	if (!now || typeof now !== "object") {
		return null;
	}

	const tempC = Number(now.temp);
	const icon = Number(now.icon);
	const obsTime = typeof now.obsTime === "string" ? now.obsTime : new Date().toISOString();
	const safeTime = Number.isNaN(Date.parse(obsTime)) ? new Date().toISOString() : obsTime;
	const iconCode = Number.isFinite(icon) ? icon : 100;
	const isDay = iconCode >= 150 && iconCode <= 153 ? 0 : 1;
	const humidity = Number(now.humidity);
	const cloud = Number(now.cloud);
	const windK = Number(now.windSpeed);

	return {
		id: "qweather",
		createdAt: safeTime,
		updatedAt: safeTime,
		externalLastUpdate: obsTime,
		tempC: Number.isFinite(tempC) ? tempC : 0,
		tempF: Number.isFinite(tempC) ? Math.round(((tempC * 9) / 5 + 32) * 10) / 10 : 32,
		isDay,
		cloud: Number.isFinite(cloud) ? cloud : 0,
		conditionText: typeof now.text === "string" ? now.text : "",
		conditionCode: iconCode,
		humidity: Number.isFinite(humidity) ? humidity : 0,
		windK: Number.isFinite(windK) ? windK : 0,
		windM: Number.isFinite(windK) ? Math.round(windK * 0.621371 * 10) / 10 : 0,
	};
}

export async function fetchWeatherNow(settings: WeatherSettings): Promise<WeatherFetchResult> {
	const configError = validateWeatherSettings({ ...settings, enabled: true });
	if (configError) {
		return { ok: false, error: configError };
	}

	const locationId = settings.locationId;
	const cacheKey = `wx:${locationId}:${CACHE_LANG}`;
	const cached = await repository.getCache<Omit<Weather, "stale" | "fetchedAt">>(cacheKey);
	const now = Date.now();

	if (cached && now - cached.fetchedAt < WEATHER_CACHE_TTL_MS) {
		return {
			ok: true,
			weather: { ...cached.data, stale: false, fetchedAt: cached.fetchedAt },
			stale: false,
			fetchedAt: cached.fetchedAt,
		};
	}

	const result = await requestQWeather(
		"/v7/weather/now",
		{ location: locationId, lang: CACHE_LANG },
		settings,
	);

	if (result.ok) {
		const weather = mapQWeatherNow(result.body);
		if (!weather) {
			return cached
				? {
						ok: true,
						weather: { ...cached.data, stale: true, fetchedAt: cached.fetchedAt },
						stale: true,
						fetchedAt: cached.fetchedAt,
					}
				: { ok: false, error: "WX_UPSTREAM" };
		}
		const updatedAt = Date.now();
		await repository.setCache(cacheKey, weather, updatedAt);
		return {
			ok: true,
			weather: { ...weather, stale: false, fetchedAt: updatedAt },
			stale: false,
			fetchedAt: updatedAt,
		};
	}

	// stale-on-error: fall back to last successful value if available.
	if (cached) {
		return {
			ok: true,
			weather: { ...cached.data, stale: true, fetchedAt: cached.fetchedAt },
			stale: true,
			fetchedAt: cached.fetchedAt,
		};
	}
	return { ok: false, error: result.error };
}

export async function lookupCity(
	query: string,
	settings: Pick<WeatherSettings, "apiKey" | "apiHost">,
): Promise<CityLookupResult> {
	const trimmed = query.trim();
	if (!trimmed) {
		return { ok: false, error: "WX_CONFIG" };
	}
	if (!settings.apiKey.trim()) {
		return { ok: false, error: "WX_CONFIG" };
	}
	const explicitHost = (settings.apiHost ?? "").trim();
	if (!explicitHost) {
		// GeoAPI is only served from the account's dedicated API Host; public
		// devapi.qweather.com returns 404 for /geo/v2/city/lookup.
		return { ok: false, error: "WX_HOST_REQUIRED" };
	}
	if (normalizeApiHost(explicitHost) === null) {
		return { ok: false, error: "WX_CONFIG" };
	}

	const result = await requestQWeather(
		"/geo/v2/city/lookup",
		{ location: trimmed, lang: CACHE_LANG, number: "10" },
		{
			...settings,
			enabled: true,
			locationId: "",
			locationName: "",
			unit: "metric",
		},
	);
	if (!result.ok) {
		return { ok: false, error: result.error };
	}

	const body = result.body as { location?: unknown };
	const list = Array.isArray(body?.location) ? body.location : [];
	const locations: Array<CityLocation> = [];
	for (const raw of list) {
		if (!raw || typeof raw !== "object") {
			continue;
		}
		const item = raw as Record<string, unknown>;
		if (item.id === undefined || item.name === undefined) {
			continue;
		}
		locations.push({
			id: String(item.id),
			name: String(item.name),
			adm1: String(item.adm1 ?? ""),
			adm2: String(item.adm2 ?? ""),
			country: String(item.country ?? ""),
		});
	}
	return { ok: true, locations };
}
