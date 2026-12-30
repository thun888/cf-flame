import { error, isPlainObject, json, readJsonBody } from "./http.ts";
import { MAX_PAYLOAD_BYTES, SCHEMA_VERSION } from "./types.ts";
import type { SyncSnapshot, SyncState, SyncStateSummary } from "./types.ts";
import { validateSnapshot } from "./validate.ts";

export const KV_LATEST = "latest";
export const KV_PREV = "prev";

export async function getLatestState(kv: KVNamespace): Promise<SyncState | null> {
	return (await kv.get<SyncState>(KV_LATEST, "json")) ?? null;
}

export async function getPrevState(kv: KVNamespace): Promise<SyncState | null> {
	return (await kv.get<SyncState>(KV_PREV, "json")) ?? null;
}

function summarize(state: SyncState): SyncStateSummary {
	return {
		revision: state.revision,
		updatedAt: state.updatedAt,
		schemaVersion: state.schemaVersion,
	};
}

/** GET /api/sync */
export async function handleGetSync(kv: KVNamespace): Promise<Response> {
	const latest = await getLatestState(kv);
	if (!latest) {
		return error("NO_SNAPSHOT", 404);
	}
	return json(latest);
}

/** GET /api/sync/prev */
export async function handleGetPrev(kv: KVNamespace): Promise<Response> {
	const prev = await getPrevState(kv);
	if (!prev) {
		return error("NO_PREVIOUS_VERSION", 404);
	}
	return json(prev);
}

interface PutBody {
	baseRevision?: unknown;
	mode?: unknown;
	snapshot?: unknown;
}

/**
 * PUT /api/sync
 * body: { baseRevision?: number, mode?: "sync" | "overwrite", snapshot: SyncSnapshot }
 *
 * - sync mode (default): baseRevision must equal the current revision, else 409 CONFLICT.
 * - overwrite mode: skips the baseRevision check but still records the previous
 *   version under the `prev` key.
 * - schemaVersion mismatch: 409 SCHEMA_MISMATCH.
 */
export async function handlePutSync(request: Request, kv: KVNamespace): Promise<Response> {
	const body = await readJsonBody(request, MAX_PAYLOAD_BYTES);
	if (!body.ok) {
		return body.response;
	}

	if (!isPlainObject(body.value)) {
		return error("INVALID_BODY", 400);
	}
	const input = body.value as PutBody;

	if (input.snapshot === undefined) {
		return error("INVALID_BODY", 400);
	}
	if (input.mode !== undefined && input.mode !== "sync" && input.mode !== "overwrite") {
		return error("INVALID_BODY", 400);
	}
	if (
		input.baseRevision !== undefined &&
		(typeof input.baseRevision !== "number" ||
			!Number.isInteger(input.baseRevision) ||
			input.baseRevision < 0)
	) {
		return error("INVALID_BODY", 400);
	}

	const validated = validateSnapshot(input.snapshot);
	if (!validated.ok) {
		return error(validated.error.code, 400, { reason: validated.error.reason });
	}
	const snapshot: SyncSnapshot = validated.snapshot;
	const mode = input.mode ?? "sync";

	const current = await getLatestState(kv);

	if (current && current.schemaVersion !== snapshot.schemaVersion) {
		return error("SCHEMA_MISMATCH", 409, {
			expectedSchemaVersion: current.schemaVersion,
			receivedSchemaVersion: snapshot.schemaVersion,
			current: summarize(current),
		});
	}

	if (!current && snapshot.schemaVersion !== SCHEMA_VERSION) {
		return error("SCHEMA_MISMATCH", 409, {
			expectedSchemaVersion: SCHEMA_VERSION,
			receivedSchemaVersion: snapshot.schemaVersion,
			current: null,
		});
	}

	const currentRevision = current?.revision ?? 0;
	const baseRevision = input.baseRevision;

	if (mode === "sync") {
		const expectedBase = baseRevision ?? 0;
		if (expectedBase !== currentRevision) {
			return error("CONFLICT", 409, {
				current: current ? summarize(current) : null,
				latestUpdatedAt: current?.updatedAt ?? null,
			});
		}
	}

	const next: SyncState = {
		schemaVersion: snapshot.schemaVersion,
		updatedAt: snapshot.updatedAt,
		data: snapshot.data,
		revision: currentRevision + 1,
	};

	if (current) {
		// Write prev first: a crash between the two writes keeps `latest` valid
		// and only loses the historical window for one step.
		await kv.put(KV_PREV, JSON.stringify(current));
	}
	await kv.put(KV_LATEST, JSON.stringify(next));

	return json(next, {
		status: 200,
		headers: { "x-sync-revision": String(next.revision) },
	});
}
