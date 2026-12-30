import {
	SCHEMA_VERSION,
	coerceApp,
	coerceCategory,
	coerceQuery,
	coerceTheme,
	createDefaultSnapshot,
	defaultConfig,
	isPlainObject,
	normalizeConfig,
	structuredCloneSafe,
} from "./snapshot";
import type { SyncSnapshot } from "./snapshot";

/**
 * Migration chain: one pure function per schema version step.
 * MIGRATIONS[n] converts a snapshot at schemaVersion n to schemaVersion n+1.
 */
type Migration = (raw: unknown) => unknown;

/** v0 → v1: accepts legacy Flame backup shapes (plain data or numeric ids,
 * old weather settings) and produces the frozen v1 snapshot shape. */
export function migrateV0ToV1(raw: unknown): SyncSnapshot {
	const root = isPlainObject(raw) ? raw : {};
	const data = isPlainObject(root.data) ? root.data : root;
	const now = new Date().toISOString();

	const inputConfig = isPlainObject(data.config) ? data.config : {};
	// Legacy Flame config carried weatherapi keys; drop them and start from defaults.
	const normalized = normalizeConfig({
		...defaultConfig,
		...inputConfig,
		weather: isPlainObject(inputConfig.weather) ? inputConfig.weather : undefined,
	});
	// Preserve legacy customCss if present on the old config object.
	const configSource = normalized as unknown as Record<string, unknown>;
	if (typeof inputConfig.customCss === "string") {
		configSource.customCss = inputConfig.customCss;
	}
	if (typeof inputConfig.defaultTheme === "string" && !inputConfig.defaultTheme.includes(";")) {
		// Old defaultTheme was a theme name; keep our default PAB instead.
		configSource.defaultTheme = defaultConfig.defaultTheme;
	}

	const apps = Array.isArray(data.apps) ? data.apps.map((a) => coerceApp(a)) : [];

	const categories = Array.isArray(data.categories)
		? data.categories.map((c) => coerceCategory(c))
		: [];

	const themes = Array.isArray(data.themes)
		? data.themes
				.map((t) => coerceTheme(t))
				.filter((t): t is NonNullable<typeof t> => t !== null && t.isCustom)
		: [];

	const queries = Array.isArray(data.queries)
		? data.queries.map((q) => coerceQuery(q)).filter((q): q is NonNullable<typeof q> => q !== null)
		: [];

	return {
		schemaVersion: 1,
		updatedAt:
			typeof root.updatedAt === "string" && !Number.isNaN(Date.parse(root.updatedAt))
				? root.updatedAt
				: now,
		data: {
			config: normalizeConfig(configSource),
			apps,
			appGroups: [],
			categories,
			themes,
			queries,
		},
	};
}

export const MIGRATIONS: Record<number, Migration> = {
	0: migrateV0ToV1,
};

export interface MigrationResult {
	snapshot: SyncSnapshot;
	fromVersion: number;
	migrated: boolean;
}

function detectVersion(raw: unknown): number {
	if (isPlainObject(raw) && typeof raw.schemaVersion === "number") {
		return raw.schemaVersion;
	}
	return 0;
}

export class MigrationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "MigrationError";
	}
}

/**
 * Runs the explicit migration chain. Throws MigrationError when the snapshot
 * is corrupted or produced by a newer client schema.
 */
export function migrateSnapshot(raw: unknown): MigrationResult {
	if (!isPlainObject(raw)) {
		throw new MigrationError("Snapshot is not an object");
	}
	const fromVersion = detectVersion(raw);
	if (fromVersion > SCHEMA_VERSION) {
		throw new MigrationError(
			`Snapshot schemaVersion ${fromVersion} is newer than supported ${SCHEMA_VERSION}`,
		);
	}

	let current: unknown = raw;
	let version = fromVersion;
	while (version < SCHEMA_VERSION) {
		const migration = MIGRATIONS[version];
		if (!migration) {
			throw new MigrationError(`Missing migration for schemaVersion ${version}`);
		}
		current = migration(current);
		version += 1;
	}

	const snapshot = current as SyncSnapshot;
	if (!isPlainObject(snapshot) || snapshot.schemaVersion !== SCHEMA_VERSION) {
		throw new MigrationError("Migration did not produce a valid snapshot");
	}
	return { snapshot, fromVersion, migrated: fromVersion !== SCHEMA_VERSION };
}

export { createDefaultSnapshot, structuredCloneSafe };
