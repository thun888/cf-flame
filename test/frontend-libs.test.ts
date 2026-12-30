import { describe, expect, it } from "vite-plus/test";
import searchQueries from "../app/src/utility/searchQueries.json";
import { MigrationError, migrateSnapshot } from "../app/src/libs/migrations";
import { normalizeConfig } from "../app/src/libs/snapshot";
import {
	classifyUpstreamResponse,
	lookupCity,
	mapQWeatherNow,
	normalizeApiHost,
	validateWeatherSettings,
} from "../app/src/libs/weather";

const legacyV0 = {
	config: {
		WEATHER_API_KEY: "old-key",
		lat: 52.22,
		long: 21.01,
		isCelsius: true,
		customTitle: "My Flame",
		useOrdering: "name",
		hideApps: true,
	},
	apps: [
		{
			id: 1,
			name: "Bookstack",
			url: "bookstack.example.com",
			icon: "book-open-outline",
			isPinned: true,
			isPublic: 1,
			orderId: 1,
			description: "Docs",
			createdAt: "2025-01-01T00:00:00.000Z",
			updatedAt: "2025-01-02T00:00:00.000Z",
		},
	],
	categories: [
		{
			id: 10,
			name: "Social",
			isPinned: true,
			isPublic: 1,
			orderId: 2,
			createdAt: "2025-01-01T00:00:00.000Z",
			updatedAt: "2025-01-01T00:00:00.000Z",
			bookmarks: [
				{
					id: 100,
					name: "Reddit",
					url: "reddit.com",
					categoryId: 10,
					icon: "mdiReddit",
					isPublic: 1,
					orderId: 1,
					createdAt: "2025-01-01T00:00:00.000Z",
					updatedAt: "2025-01-01T00:00:00.000Z",
				},
			],
		},
	],
	themes: [
		{
			name: "builtin-look",
			isCustom: false,
			colors: { background: "#000", primary: "#fff", accent: "#f00" },
		},
		{
			name: "my-theme",
			isCustom: true,
			colors: { background: "#111", primary: "#eee", accent: "#0af" },
		},
	],
	queries: [{ name: "Kagi", prefix: "k", template: "https://kagi.com/search?q=" }],
};

describe("migrations", () => {
	it("migrates a legacy v0 (numeric ids, old config) snapshot to v1", () => {
		const result = migrateSnapshot(legacyV0);
		expect(result.fromVersion).toBe(0);
		expect(result.migrated).toBe(true);
		expect(result.snapshot.schemaVersion).toBe(1);

		const data = result.snapshot.data;
		expect(data.apps).toHaveLength(1);
		expect(data.apps[0].id).toBe("1");
		expect(data.categories[0].id).toBe("10");
		expect(data.categories[0].bookmarks[0].id).toBe("100");
		expect(data.categories[0].bookmarks[0].categoryId).toBe("10");
		expect(data.apps[0].description).toBe("Docs");
		expect(data.apps[0].groupId).toBe("");
		expect(data.appGroups).toEqual([]);

		// Legacy weatherapi credentials are dropped; QWeather settings start disabled.
		expect(data.config.weather.enabled).toBe(false);
		expect(data.config.weather.apiKey).toBe("");
		expect(data.config.weather.unit).toBe("metric");
		expect("WEATHER_API_KEY" in data.config).toBe(false);

		// Other legacy config values survive and defaults fill the gaps.
		expect(data.config.customTitle).toBe("My Flame");
		expect(data.config.useOrdering).toBe("name");
		expect(data.config.hideApps).toBe(true);
		expect(data.config.customCss).toBe("");

		// Only custom themes are kept (built-ins are code constants).
		expect(data.themes.map((t) => t.name)).toEqual(["my-theme"]);
		expect(data.queries).toEqual([
			{ name: "Kagi", prefix: "k", template: "https://kagi.com/search?q=" },
		]);
	});

	it("keeps a v1 snapshot unchanged (idempotent, no migration)", () => {
		const v1 = {
			schemaVersion: 1,
			updatedAt: "2026-06-01T12:00:00.000Z",
			data: {
				config: {
					customTitle: "Flame",
					customCss: "body { color: red; }",
					weather: {
						enabled: true,
						apiKey: "qweather-key",
						apiHost: "abc123.api.qweatherapi.com",
						locationId: "101010100",
						locationName: "Beijing",
						unit: "imperial",
					},
				},
				apps: [],
				categories: [],
				themes: [],
				queries: [],
			},
		};
		const result = migrateSnapshot(v1);
		expect(result.fromVersion).toBe(1);
		expect(result.migrated).toBe(false);
		expect(result.snapshot).toEqual(v1);
	});

	it("rejects snapshots produced by a newer schema", () => {
		expect(() =>
			migrateSnapshot({ schemaVersion: 99, updatedAt: new Date().toISOString(), data: {} }),
		).toThrow(MigrationError);
	});

	it("rejects non-object payloads", () => {
		expect(() => migrateSnapshot("nope")).toThrow(MigrationError);
		expect(() => migrateSnapshot(null)).toThrow(MigrationError);
	});
});

describe("search providers", () => {
	it("includes Bing as a built-in provider with prefix b", () => {
		const bing = searchQueries.queries.find((q) => q.prefix === "b");
		expect(bing).toEqual({
			name: "Bing",
			prefix: "b",
			template: "https://www.bing.com/search?q=",
		});
		// prefix uniqueness across built-in providers
		const prefixes = searchQueries.queries.map((q) => q.prefix);
		expect(new Set(prefixes).size).toBe(prefixes.length);
	});
});

describe("greeting/weather visibility split", () => {
	it("derives hideGreeting/hideWeather from legacy hideHeader", () => {
		const legacyHidden = normalizeConfig({ hideHeader: true });
		expect(legacyHidden.hideGreeting).toBe(true);
		expect(legacyHidden.hideWeather).toBe(true);
		expect(legacyHidden.hideHeader).toBe(true);

		const legacyShown = normalizeConfig({ hideHeader: false });
		expect(legacyShown.hideGreeting).toBe(false);
		expect(legacyShown.hideWeather).toBe(false);
	});

	it("respects explicit hideGreeting/hideWeather and keeps legacy flag coherent", () => {
		const weatherOnly = normalizeConfig({ hideGreeting: true, hideWeather: false });
		expect(weatherOnly.hideGreeting).toBe(true);
		expect(weatherOnly.hideWeather).toBe(false);
		expect(weatherOnly.hideHeader).toBe(false);

		// explicit new fields override a stale legacy hideHeader
		const overridden = normalizeConfig({
			hideHeader: true,
			hideGreeting: false,
			hideWeather: false,
		});
		expect(overridden.hideGreeting).toBe(false);
		expect(overridden.hideWeather).toBe(false);
		expect(overridden.hideHeader).toBe(false);
	});
});

describe("QWeather helpers", () => {
	it("classifies QWeather problem responses (403 Security Restriction / 404 / 429)", () => {
		expect(
			classifyUpstreamResponse(403, {
				error: {
					status: 403,
					type: "https://dev.qweather.com/docs/resource/error-code/#security-restriction",
					title: "Security Restriction",
				},
			}),
		).toBe("WX_RESTRICTED");
		expect(classifyUpstreamResponse(404, null)).toBe("WX_NOT_FOUND");
		expect(classifyUpstreamResponse(429, null)).toBe("WX_RATELIMIT");
		expect(classifyUpstreamResponse(403, null)).toBe("WX_AUTH");
		expect(classifyUpstreamResponse(200, { code: "200", now: {} })).toBeNull();
		expect(
			classifyUpstreamResponse(400, {
				error: {
					status: 400,
					type: "https://dev.qweather.com/docs/resource/error-code/#no-such-location",
					title: "No Such Location",
					detail: "Cannot find the location of the query.",
				},
			}),
		).toBe("WX_NO_RESULT");
		expect(classifyUpstreamResponse(200, { code: "404" })).toBe("WX_NO_RESULT");
	});

	it("maps QWeather now payload into widget weather data", () => {
		const mapped = mapQWeatherNow({
			code: "200",
			now: {
				obsTime: "2026-12-29T10:00+08:00",
				temp: "20",
				icon: "150",
				text: "Clear",
				windSpeed: "10",
				humidity: "40",
				cloud: "5",
			},
		});
		expect(mapped).not.toBeNull();
		expect(mapped?.tempC).toBe(20);
		expect(mapped?.tempF).toBe(68);
		expect(mapped?.isDay).toBe(0);
		expect(mapped?.conditionCode).toBe(150);
		expect(mapped?.conditionText).toBe("Clear");
		expect(mapped?.humidity).toBe(40);
		expect(mapped?.windM).toBeCloseTo(6.2, 1);
	});

	it("validates API host and settings", () => {
		expect(normalizeApiHost("")).toBe("devapi.qweather.com");
		expect(normalizeApiHost("https://abc123.api.qweatherapi.com/")).toBe(
			"abc123.api.qweatherapi.com",
		);
		expect(normalizeApiHost("api.qweather.com")).toBe("api.qweather.com");
		expect(normalizeApiHost("evil.example.com")).toBeNull();
		expect(normalizeApiHost("abc.qweatherapi.com.evil.com")).toBeNull();

		expect(
			validateWeatherSettings({
				enabled: true,
				apiKey: "k",
				apiHost: "",
				locationId: "101010100",
				locationName: "Beijing",
				unit: "metric",
			}),
		).toBeNull();
		expect(
			validateWeatherSettings({
				enabled: true,
				apiKey: "k",
				apiHost: "",
				locationId: "abc",
				locationName: "Bad",
				unit: "metric",
			}),
		).toBe("WX_CONFIG");
	});

	it("accepts dedicated multi-label API Hosts and requires one for city lookup", async () => {
		expect(normalizeApiHost("h2a9cf3mhs.xy.qweatherapi.com")).toBe("h2a9cf3mhs.xy.qweatherapi.com");
		expect(normalizeApiHost("https://h2a9cf3mhs.xy.qweatherapi.com/")).toBe(
			"h2a9cf3mhs.xy.qweatherapi.com",
		);

		const missingHost = await lookupCity("广州", { apiKey: "k" });
		expect(missingHost.ok).toBe(false);
		if (!missingHost.ok) {
			expect(missingHost.error).toBe("WX_HOST_REQUIRED");
		}
	});
});
