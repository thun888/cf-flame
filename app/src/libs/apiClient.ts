import { SYNC_TIMEOUT_MS } from "../constants";
import type { SyncSnapshot, SyncState } from "./snapshot";

export type ApiErrorKind = "net" | "timeout" | "auth" | "server" | "biz";

export interface ApiError {
	ok: false;
	kind: ApiErrorKind;
	code: string;
	status?: number;
	details?: Record<string, unknown> | null;
}

export type ApiResult<T> = { ok: true; data: T } | ApiError;

export interface PutSyncBody {
	baseRevision?: number;
	mode?: "sync" | "overwrite";
	snapshot: SyncSnapshot;
}

export interface ConflictDetails {
	error: "CONFLICT";
	current: { revision: number; updatedAt: string; schemaVersion: number } | null;
	latestUpdatedAt: string | null;
}

interface RequestOptions {
	method?: string;
	body?: unknown;
	token?: string | null;
	timeoutMs?: number;
	headers?: Record<string, string>;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
	const headers: Record<string, string> = { ...(options.headers ?? {}) };
	if (options.body !== undefined) {
		headers["Content-Type"] = "application/json";
	}
	if (options.token) {
		headers.Authorization = `Bearer ${options.token}`;
	}

	let response: Response;
	try {
		response = await fetch(path, {
			method: options.method ?? "GET",
			headers,
			body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
			signal: AbortSignal.timeout(options.timeoutMs ?? SYNC_TIMEOUT_MS),
		});
	} catch (error) {
		const name = (error as { name?: string } | null)?.name;
		if (name === "TimeoutError" || name === "AbortError") {
			return { ok: false, kind: "timeout", code: "TIMEOUT" };
		}
		return { ok: false, kind: "net", code: "NETWORK" };
	}

	let text = "";
	try {
		text = await response.text();
	} catch {
		text = "";
	}
	let body: unknown = null;
	if (text) {
		try {
			body = JSON.parse(text) as unknown;
		} catch {
			body = null;
		}
	}

	if (response.ok) {
		return { ok: true, data: body as T };
	}

	const details = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
	const code = typeof details?.error === "string" ? details.error : `HTTP_${response.status}`;
	let kind: ApiErrorKind;
	if (response.status === 401 || response.status === 403) {
		kind = "auth";
	} else if (response.status >= 500) {
		kind = "server";
	} else {
		kind = "biz";
	}

	return { ok: false, kind, code, status: response.status, details };
}

export async function apiLogin(
	token: string,
): Promise<ApiResult<{ ok: boolean; state: { revision: number; schemaVersion: number } }>> {
	return request("/api/auth/login", { method: "POST", body: { token } });
}

export async function apiFetchSync(token: string): Promise<ApiResult<SyncState | null>> {
	const result = await request<SyncState>("/api/sync", { token });
	if (!result.ok) {
		if (result.kind === "biz" && result.code === "NO_SNAPSHOT") {
			return { ok: true, data: null };
		}
		return result;
	}
	return result;
}

export async function apiFetchPrev(token: string): Promise<ApiResult<SyncState>> {
	return request<SyncState>("/api/sync/prev", { token });
}

export async function apiPutSync(token: string, body: PutSyncBody): Promise<ApiResult<SyncState>> {
	return request<SyncState>("/api/sync", { method: "PUT", body, token });
}

export async function apiPassthrough(
	token: string,
	path: string,
	params: { host?: string; location: string; lang?: string },
	headers: Record<string, string>,
): Promise<ApiResult<unknown>> {
	const search = new URLSearchParams();
	search.set("path", path);
	if (params.host) {
		search.set("host", params.host);
	}
	search.set("location", params.location);
	if (params.lang) {
		search.set("lang", params.lang);
	}
	return request(`/api/weather/passthrough?${search.toString()}`, {
		token,
		headers,
		timeoutMs: 8500,
	});
}
