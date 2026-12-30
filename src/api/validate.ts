import { MAX_DEPTH, SCHEMA_VERSION } from "./types.ts";
import type { JsonObject, JsonValue, SyncSnapshot } from "./types.ts";
import { isPlainObject } from "./http.ts";

export const LIMITS = {
	maxArrayLength: 20_000,
	maxObjectKeys: 1000,
	maxStringLength: 2_000_000,
	maxDepth: MAX_DEPTH,
} as const;

export interface SnapshotValidationError {
	code: "INVALID_SNAPSHOT";
	reason: string;
}

/**
 * Validates JSON nesting depth, container sizes and string lengths.
 * Returns a reason string on failure, or null when within limits.
 */
export function checkComplexity(value: unknown, depth = 0): string | null {
	if (depth > LIMITS.maxDepth) {
		return "max depth exceeded";
	}

	if (typeof value === "string") {
		if (value.length > LIMITS.maxStringLength) {
			return "string too long";
		}
		return null;
	}

	if (Array.isArray(value)) {
		if (value.length > LIMITS.maxArrayLength) {
			return "array too long";
		}
		for (const item of value) {
			const failure = checkComplexity(item, depth + 1);
			if (failure) {
				return failure;
			}
		}
		return null;
	}

	if (isPlainObject(value)) {
		const keys = Object.keys(value);
		if (keys.length > LIMITS.maxObjectKeys) {
			return "object has too many keys";
		}
		for (const key of keys) {
			if (key.length > 1000) {
				return "object key too long";
			}
			const failure = checkComplexity(value[key], depth + 1);
			if (failure) {
				return failure;
			}
		}
		return null;
	}

	return null;
}

function isJsonArray(value: JsonValue): value is Array<JsonValue> {
	return Array.isArray(value);
}

export function validateSnapshot(
	value: unknown,
): { ok: true; snapshot: SyncSnapshot } | { ok: false; error: SnapshotValidationError } {
	if (!isPlainObject(value)) {
		return { ok: false, error: { code: "INVALID_SNAPSHOT", reason: "not an object" } };
	}

	const schemaVersion = value.schemaVersion;
	if (typeof schemaVersion !== "number" || !Number.isInteger(schemaVersion)) {
		return {
			ok: false,
			error: { code: "INVALID_SNAPSHOT", reason: "schemaVersion must be an integer" },
		};
	}

	const updatedAt = value.updatedAt;
	if (typeof updatedAt !== "string" || Number.isNaN(Date.parse(updatedAt))) {
		return {
			ok: false,
			error: { code: "INVALID_SNAPSHOT", reason: "updatedAt must be an ISO date" },
		};
	}

	const data = value.data;
	if (!isPlainObject(data)) {
		return { ok: false, error: { code: "INVALID_SNAPSHOT", reason: "data must be an object" } };
	}

	const configValue = data.config;
	if (!isPlainObject(configValue)) {
		return {
			ok: false,
			error: { code: "INVALID_SNAPSHOT", reason: "data.config must be an object" },
		};
	}
	const config: JsonObject = configValue;

	const appsValue = data.apps;
	const appGroupsValue = data.appGroups;
	const categoriesValue = data.categories;
	const themesValue = data.themes;
	const queriesValue = data.queries;
	if (
		!isJsonArray(appsValue) ||
		!isJsonArray(categoriesValue) ||
		!isJsonArray(themesValue) ||
		!isJsonArray(queriesValue)
	) {
		return {
			ok: false,
			error: {
				code: "INVALID_SNAPSHOT",
				reason: "data.apps/categories/themes/queries must be arrays",
			},
		};
	}
	if (appGroupsValue !== undefined && !isJsonArray(appGroupsValue)) {
		return {
			ok: false,
			error: {
				code: "INVALID_SNAPSHOT",
				reason: "data.appGroups must be an array",
			},
		};
	}

	const complexity = checkComplexity(value);
	if (complexity) {
		return { ok: false, error: { code: "INVALID_SNAPSHOT", reason: complexity } };
	}

	const snapshot: SyncSnapshot = {
		schemaVersion,
		updatedAt,
		data: {
			config,
			apps: appsValue,
			appGroups: appGroupsValue ?? [],
			categories: categoriesValue,
			themes: themesValue,
			queries: queriesValue,
		},
	};

	return { ok: true, snapshot };
}

export { SCHEMA_VERSION };
