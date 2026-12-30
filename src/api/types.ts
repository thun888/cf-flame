/**
 * Snapshot data contract shared with the browser client (schemaVersion: 1).
 * Keep in sync with app/src/libs/snapshot.ts.
 */
export const SCHEMA_VERSION = 1;
export const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_LOGIN_BODY_BYTES = 64 * 1024;
export const MAX_DEPTH = 10;

export type JsonValue =
	| string
	| number
	| boolean
	| null
	| Array<JsonValue>
	| { [key: string]: JsonValue };

export type JsonObject = { [key: string]: JsonValue };

export interface SyncSnapshot {
	schemaVersion: number;
	updatedAt: string;
	data: {
		config: JsonObject;
		apps: Array<JsonValue>;
		appGroups: Array<JsonValue>;
		categories: Array<JsonValue>;
		themes: Array<JsonValue>;
		queries: Array<JsonValue>;
	};
}

export interface SyncState extends SyncSnapshot {
	revision: number;
}

export interface SyncStateSummary {
	revision: number;
	updatedAt: string;
	schemaVersion: number;
}

export type ApiErrorCode =
	| "UNAUTHORIZED"
	| "INVALID_BODY"
	| "INVALID_JSON"
	| "INVALID_SNAPSHOT"
	| "INVALID_TOKEN"
	| "METHOD_NOT_ALLOWED"
	| "NOT_FOUND"
	| "NO_PREVIOUS_VERSION"
	| "NO_SNAPSHOT"
	| "PAYLOAD_TOO_LARGE"
	| "SCHEMA_MISMATCH"
	| "CONFLICT"
	| "UNSUPPORTED_MEDIA_TYPE"
	| "SERVER_MISCONFIGURED"
	| "UPSTREAM_ERROR";
