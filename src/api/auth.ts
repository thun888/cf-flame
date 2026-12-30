import { error, json, readJsonBody } from "./http.ts";
import { SCHEMA_VERSION } from "./types.ts";
import type { SyncState } from "./types.ts";
import { getLatestState } from "./sync.ts";

export interface AuthEnv {
	FLAME_TOKEN?: string;
}

/** Constant-time-ish comparison is unnecessary for a single-user self-hosted
 * deployment; the spec explicitly calls for plain string equality. */
export function tokenMatches(candidate: string, expected: string | undefined): boolean {
	return typeof expected === "string" && expected.length > 0 && candidate === expected;
}

export function extractBearer(request: Request): string | null {
	const header = request.headers.get("authorization");
	if (!header) {
		return null;
	}
	const match = /^Bearer (.+)$/.exec(header);
	if (!match) {
		return null;
	}
	return match[1] ?? null;
}

export function requireAuth(request: Request, expected: string | undefined): Response | null {
	if (!expected) {
		return error("SERVER_MISCONFIGURED", 500);
	}
	const token = extractBearer(request);
	if (!token || !tokenMatches(token, expected)) {
		return error("UNAUTHORIZED", 401);
	}
	return null;
}

export async function handleLogin(
	request: Request,
	env: AuthEnv,
	kv: KVNamespace,
): Promise<Response> {
	if (!env.FLAME_TOKEN) {
		return error("SERVER_MISCONFIGURED", 500);
	}

	const body = await readJsonBody(request, 64 * 1024);
	if (!body.ok) {
		return body.response;
	}

	if (typeof body.value !== "object" || body.value === null) {
		return error("INVALID_BODY", 400);
	}
	const token = (body.value as { token?: unknown }).token;
	if (typeof token !== "string" || token.length === 0) {
		return error("INVALID_BODY", 400);
	}

	if (!tokenMatches(token, env.FLAME_TOKEN)) {
		return error("INVALID_TOKEN", 401);
	}

	let revision = 0;
	let schemaVersion: number = SCHEMA_VERSION;
	try {
		const latest = await getLatestState(kv);
		if (latest) {
			revision = latest.revision;
			schemaVersion = latest.schemaVersion;
		}
	} catch {
		// KV read failure should not block authentication; revision reported as 0.
	}

	return json({ ok: true, state: { revision, schemaVersion } });
}

export function healthResponse(): Response {
	return json({ ok: true, version: "1.0.0" });
}

export type { SyncState };
