import { normalizeSnapshot } from "./snapshot";
import type { SyncSnapshot } from "./snapshot";
import { createDefaultSnapshot } from "./snapshot";
import { migrateSnapshot } from "./migrations";
import type { MigrationResult } from "./migrations";
import { repository } from "./repository";

export interface BootstrapResult {
	snapshot: SyncSnapshot;
	migration?: MigrationResult;
	migrationError?: string;
}

/**
 * Loads local data (or defaults), runs the explicit migration chain and
 * hydrates the store. A migration failure never clears data: the raw payload
 * is stored under conflict backups and the app starts from defaults.
 */
export async function bootstrapLocalData(): Promise<BootstrapResult> {
	const raw = await repository.loadSnapshotRaw();

	if (!raw) {
		return { snapshot: createDefaultSnapshot() };
	}

	try {
		const migration = migrateSnapshot(raw);
		const snapshot = normalizeSnapshot(migration.snapshot);
		if (migration.migrated) {
			await repository.saveSnapshot(snapshot);
		}
		return { snapshot, migration };
	} catch (error) {
		const message = error instanceof Error ? error.message : "Unknown migration error";
		try {
			await repository.addConflict(raw as SyncSnapshot, `migration-failed: ${message}`);
		} catch {
			// best-effort backup
		}
		return { snapshot: createDefaultSnapshot(), migrationError: message };
	}
}
