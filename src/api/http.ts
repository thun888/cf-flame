import type { JsonObject } from "./types.ts";

export interface JsonResponseInit {
	status?: number;
	headers?: Record<string, string>;
}

export function json(body: unknown, init: JsonResponseInit = {}): Response {
	return new Response(JSON.stringify(body), {
		status: init.status ?? 200,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
			...init.headers,
		},
	});
}

export function error(code: string, status: number, extra: object = {}): Response {
	return json({ error: code, ...extra }, { status });
}

export function isJsonContentType(request: Request): boolean {
	const header = request.headers.get("content-type");
	if (!header) {
		return false;
	}
	return header.split(";")[0]?.trim().toLowerCase() === "application/json";
}

export interface BodyReadResult {
	ok: true;
	value: unknown;
}

export interface BodyReadFailure {
	ok: false;
	response: Response;
}

/**
 * Reads and parses a JSON request body while enforcing the byte limit.
 * The declared Content-Length is checked early, and the actual byte count is
 * verified after reading to defend against chunked / spoofed requests.
 */
export async function readJsonBody(
	request: Request,
	maxBytes: number,
): Promise<BodyReadResult | BodyReadFailure> {
	if (!isJsonContentType(request)) {
		return {
			ok: false,
			response: error("UNSUPPORTED_MEDIA_TYPE", 415),
		};
	}

	const declared = request.headers.get("content-length");
	if (declared) {
		const length = Number(declared);
		if (Number.isFinite(length) && length > maxBytes) {
			return {
				ok: false,
				response: error("PAYLOAD_TOO_LARGE", 413),
			};
		}
	}

	let text: string;
	try {
		text = await request.text();
	} catch {
		return { ok: false, response: error("INVALID_JSON", 400) };
	}

	if (new TextEncoder().encode(text).byteLength > maxBytes) {
		return { ok: false, response: error("PAYLOAD_TOO_LARGE", 413) };
	}

	if (!text.trim()) {
		return { ok: false, response: error("INVALID_JSON", 400) };
	}

	try {
		return { ok: true, value: JSON.parse(text) as unknown };
	} catch {
		return { ok: false, response: error("INVALID_JSON", 400) };
	}
}

export function isPlainObject(value: unknown): value is JsonObject {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
