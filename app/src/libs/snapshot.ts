import type {
	App,
	AppGroup,
	Bookmark,
	Category,
	Config,
	Query,
	Theme,
	WeatherSettings,
} from "../interfaces";
import { createDefaultBackgroundConfig, normalizeBackgroundConfig } from "../backgrounds/config";

export const SCHEMA_VERSION = 1;

export interface SnapshotData {
	config: Config;
	apps: Array<App>;
	appGroups: Array<AppGroup>;
	categories: Array<Category>;
	themes: Array<Theme>;
	queries: Array<Query>;
}

export interface SyncSnapshot {
	schemaVersion: number;
	updatedAt: string;
	data: SnapshotData;
}

export interface SyncState extends SyncSnapshot {
	revision: number;
}

export const defaultWeatherSettings: WeatherSettings = {
	enabled: false,
	apiKey: "",
	apiHost: "",
	locationId: "",
	locationName: "",
	unit: "metric",
};

export const defaultConfig: Config = {
	customTitle: "Flame",
	defaultTheme: "#EFFBFF;#6EE2FF;#242B33",
	customCss: "",
	weather: { ...defaultWeatherSettings },
	background: createDefaultBackgroundConfig(),
	pinAppsByDefault: true,
	pinCategoriesByDefault: true,
	hideHeader: false,
	hideGreeting: false,
	hideWeather: false,
	useOrdering: "createdAt",
	appsSameTab: false,
	bookmarksSameTab: false,
	searchSameTab: false,
	hideApps: false,
	hideCategories: false,
	hideSearch: false,
	defaultSearchProvider: "l",
	secondarySearchProvider: "d",
	dockerApps: false,
	dockerHost: "localhost",
	kubernetesApps: false,
	unpinStoppedApps: false,
	useAmericanDate: false,
	disableAutofocus: false,
	greetingsSchema: "晚上好！;下午好！;早上好！;夜深了！",
	daySchema: "星期日;星期一;星期二;星期三;星期四;星期五;星期六",
	monthSchema: "1月;2月;3月;4月;5月;6月;7月;8月;9月;10月;11月;12月",
	showTime: false,
	isKilometer: true,
	weatherData: "cloud",
	hideDate: false,
};

export function createDefaultSnapshot(): SyncSnapshot {
	return {
		schemaVersion: SCHEMA_VERSION,
		updatedAt: new Date().toISOString(),
		data: {
			config: structuredCloneSafe(defaultConfig),
			apps: [],
			appGroups: [],
			categories: [],
			themes: [],
			queries: [],
		},
	};
}

export function structuredCloneSafe<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeConfig(raw: unknown): Config {
	const input = isPlainObject(raw) ? raw : {};
	const weatherRaw = isPlainObject(input.weather) ? input.weather : {};
	const weather: WeatherSettings = {
		enabled:
			typeof weatherRaw.enabled === "boolean" ? weatherRaw.enabled : defaultWeatherSettings.enabled,
		apiKey: typeof weatherRaw.apiKey === "string" ? weatherRaw.apiKey : "",
		apiHost: typeof weatherRaw.apiHost === "string" ? weatherRaw.apiHost : "",
		locationId: typeof weatherRaw.locationId === "string" ? weatherRaw.locationId : "",
		locationName: typeof weatherRaw.locationName === "string" ? weatherRaw.locationName : "",
		unit: weatherRaw.unit === "imperial" ? "imperial" : "metric",
	};

	const rawMerged: Record<string, unknown> = { ...defaultConfig, ...input };
	// Whitelist known config keys so legacy fields (e.g. old weatherapi keys)
	// never leak into the frozen schema or cloud snapshot.
	const merged: Record<string, unknown> = {};
	for (const key of Object.keys(defaultConfig)) {
		merged[key] = rawMerged[key];
	}
	merged.weather = weather;
	merged.background = normalizeBackgroundConfig(input.background);
	// Enforce primitive types for fields used across the UI.
	const booleanKeys = [
		"pinAppsByDefault",
		"pinCategoriesByDefault",
		"hideHeader",
		"hideGreeting",
		"hideWeather",
		"appsSameTab",
		"bookmarksSameTab",
		"searchSameTab",
		"hideApps",
		"hideCategories",
		"hideSearch",
		"dockerApps",
		"kubernetesApps",
		"unpinStoppedApps",
		"useAmericanDate",
		"disableAutofocus",
		"showTime",
		"isKilometer",
		"hideDate",
	] as const;
	for (const key of booleanKeys) {
		if (typeof merged[key] !== "boolean") {
			merged[key] = defaultConfig[key];
		}
	}
	// Split the legacy `hideHeader` switch into independent greeting/weather switches.
	// Explicit new fields win; old snapshots fall back to hideHeader for both.
	const legacyHideHeader = typeof input.hideHeader === "boolean" ? input.hideHeader : false;
	merged.hideGreeting =
		typeof input.hideGreeting === "boolean" ? input.hideGreeting : legacyHideHeader;
	merged.hideWeather =
		typeof input.hideWeather === "boolean" ? input.hideWeather : legacyHideHeader;
	// Keep the legacy combined flag coherent for older snapshots/consumers.
	merged.hideHeader = merged.hideGreeting === true && merged.hideWeather === true;
	// Translate untouched legacy English defaults from older snapshots.
	const legacyDefaults: Array<[keyof Config, string, string]> = [
		[
			"greetingsSchema",
			"Good evening!;Good afternoon!;Good morning!;Good night!",
			defaultConfig.greetingsSchema,
		],
		[
			"daySchema",
			"Sunday;Monday;Tuesday;Wednesday;Thursday;Friday;Saturday",
			defaultConfig.daySchema,
		],
		[
			"monthSchema",
			"January;February;March;April;May;June;July;August;September;October;November;December",
			defaultConfig.monthSchema,
		],
	];
	for (const [key, legacyValue, localizedValue] of legacyDefaults) {
		if (merged[key] === legacyValue) {
			merged[key] = localizedValue;
		}
	}
	return merged as unknown as Config;
}

export function normalizeSnapshot(raw: SyncSnapshot): SyncSnapshot {
	const rawGroups = Array.isArray(raw.data.appGroups) ? raw.data.appGroups : [];
	const seenGroupIds = new Set<string>();
	const appGroups: Array<AppGroup> = [];
	for (const item of rawGroups) {
		const group = coerceAppGroup(item);
		if (group && !seenGroupIds.has(group.id)) {
			seenGroupIds.add(group.id);
			appGroups.push(group);
		}
	}
	const apps = (raw.data.apps ?? []).map((item) => {
		const app = coerceApp(item);
		return { ...app, groupId: seenGroupIds.has(app.groupId) ? app.groupId : "" };
	});
	return {
		schemaVersion: raw.schemaVersion,
		updatedAt: raw.updatedAt,
		data: {
			config: normalizeConfig(raw.data.config),
			apps,
			appGroups,
			categories: (raw.data.categories ?? []).map((item) => coerceCategory(item)),
			themes: raw.data.themes ?? [],
			queries: raw.data.queries ?? [],
		},
	};
}

/** Basic structural validation shared with the Worker contract. */
export function validateSnapshotShape(value: unknown): string | null {
	if (!isPlainObject(value)) {
		return "snapshot must be an object";
	}
	if (typeof value.schemaVersion !== "number") {
		return "schemaVersion missing";
	}
	if (typeof value.updatedAt !== "string" || Number.isNaN(Date.parse(value.updatedAt))) {
		return "updatedAt invalid";
	}
	if (!isPlainObject(value.data)) {
		return "data missing";
	}
	const data = value.data;
	if (!isPlainObject(data.config)) {
		return "data.config missing";
	}
	for (const key of ["apps", "categories", "themes", "queries"]) {
		if (!Array.isArray(data[key])) {
			return `data.${key} must be an array`;
		}
	}
	if (data.appGroups !== undefined && !Array.isArray(data.appGroups)) {
		return "data.appGroups must be an array";
	}
	return null;
}

export function isValidSnapshot(value: unknown): value is SyncSnapshot {
	return validateSnapshotShape(value) === null;
}

export function normalizeEntityIds<T extends Record<string, unknown>>(
	entity: T,
): T & { id: string } {
	return { ...entity, id: String(entity.id ?? "") };
}

export function coerceBookmark(raw: unknown, fallbackCategoryId = ""): Bookmark {
	const b = isPlainObject(raw) ? raw : {};
	const now = new Date().toISOString();
	return {
		id: String(b.id ?? ""),
		name: typeof b.name === "string" ? b.name : "",
		url: typeof b.url === "string" ? b.url : "",
		categoryId: String(b.categoryId ?? fallbackCategoryId),
		icon: typeof b.icon === "string" ? b.icon : "",
		isPublic: b.isPublic === undefined ? true : Boolean(b.isPublic),
		orderId: typeof b.orderId === "number" ? b.orderId : 0,
		createdAt: typeof b.createdAt === "string" ? b.createdAt : now,
		updatedAt: typeof b.updatedAt === "string" ? b.updatedAt : now,
	};
}

export function coerceCategory(raw: unknown): Category {
	const c = isPlainObject(raw) ? raw : {};
	const now = new Date().toISOString();
	const id = String(c.id ?? "");
	const rawBookmarks = Array.isArray(c.bookmarks) ? c.bookmarks : [];
	return {
		id,
		name: typeof c.name === "string" ? c.name : "",
		isPinned: Boolean(c.isPinned),
		isPublic: c.isPublic === undefined ? true : Boolean(c.isPublic),
		orderId: typeof c.orderId === "number" ? c.orderId : 0,
		createdAt: typeof c.createdAt === "string" ? c.createdAt : now,
		updatedAt: typeof c.updatedAt === "string" ? c.updatedAt : now,
		bookmarks: rawBookmarks.map((b) => coerceBookmark(b, id)),
	};
}

export function coerceAppGroup(raw: unknown): AppGroup | null {
	if (!isPlainObject(raw)) {
		return null;
	}
	const id = String(raw.id ?? "");
	const name = typeof raw.name === "string" ? raw.name.trim() : "";
	if (!id || !name) {
		return null;
	}
	const now = new Date().toISOString();
	return {
		id,
		name,
		orderId: typeof raw.orderId === "number" ? raw.orderId : 0,
		createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
		updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
	};
}

export function coerceApp(raw: unknown): App {
	const a = isPlainObject(raw) ? raw : {};
	const now = new Date().toISOString();
	return {
		id: String(a.id ?? ""),
		name: typeof a.name === "string" ? a.name : "",
		url: typeof a.url === "string" ? a.url : "",
		icon: typeof a.icon === "string" ? a.icon : "",
		description: typeof a.description === "string" ? a.description : "",
		groupId: typeof a.groupId === "string" ? a.groupId : "",
		isPinned: Boolean(a.isPinned),
		isPublic: a.isPublic === undefined ? true : Boolean(a.isPublic),
		orderId: typeof a.orderId === "number" ? a.orderId : 0,
		createdAt: typeof a.createdAt === "string" ? a.createdAt : now,
		updatedAt: typeof a.updatedAt === "string" ? a.updatedAt : now,
	};
}

export function coerceTheme(raw: unknown): Theme | null {
	if (!isPlainObject(raw)) {
		return null;
	}
	const colors = isPlainObject(raw.colors) ? raw.colors : {};
	return {
		name: String(raw.name ?? ""),
		isCustom: raw.isCustom === undefined ? true : Boolean(raw.isCustom),
		colors: {
			background: String(colors.background ?? "#ffffff"),
			primary: String(colors.primary ?? "#000000"),
			accent: String(colors.accent ?? "#888888"),
		},
	};
}

export function coerceQuery(raw: unknown): Query | null {
	if (!isPlainObject(raw)) {
		return null;
	}
	if (
		typeof raw.name !== "string" ||
		typeof raw.prefix !== "string" ||
		typeof raw.template !== "string"
	) {
		return null;
	}
	return { name: raw.name, prefix: raw.prefix, template: raw.template };
}
