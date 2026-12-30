import { env } from "cloudflare:workers";
import { exports } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { isAllowedQWeatherHost } from "../src/api/weather.ts";

const ORIGIN = "https://example.com";

function isApiJson(value: unknown): value is ApiJson {
	return typeof value === "object" && value !== null;
}

interface ApiJson {
	ok?: boolean;
	version?: string;
	error?: string;
	reason?: string;
	revision?: number;
	current?: { revision?: number } | null;
	latestUpdatedAt?: string | null;
	state?: { revision?: number };
	data?: { config?: { customTitle?: string; deep?: unknown } };
}
const TOKEN = "test-secret-token";

interface TestSnapshot {
	schemaVersion: number;
	updatedAt: string;
	data: {
		config: { customTitle?: string; deep?: unknown };
		apps: Array<unknown>;
		categories: Array<unknown>;
		themes: Array<unknown>;
		queries: Array<unknown>;
	};
}

function makeSnapshot(
	overrides: Partial<{ schemaVersion: number; updatedAt: string }> = {},
): TestSnapshot {
	return {
		schemaVersion: 1,
		updatedAt: new Date().toISOString(),
		data: {
			config: { customTitle: "Flame" },
			apps: [],
			categories: [],
			themes: [],
			queries: [],
		},
		...overrides,
	};
}

async function api(
	path: string,
	init: {
		method?: string;
		token?: string | null;
		body?: unknown;
		rawBody?: string;
		contentType?: string;
	} = {},
) {
	const headers: Record<string, string> = {};
	if (init.token !== null) {
		headers.authorization = `Bearer ${init.token ?? TOKEN}`;
	}
	if (init.contentType !== undefined) {
		headers["content-type"] = init.contentType;
	} else if (init.body !== undefined || init.rawBody !== undefined) {
		headers["content-type"] = "application/json";
	}
	const response = await exports.default.fetch(
		new Request(`${ORIGIN}${path}`, {
			method: init.method ?? "GET",
			headers,
			body:
				init.rawBody !== undefined
					? init.rawBody
					: init.body !== undefined
						? JSON.stringify(init.body)
						: undefined,
		}),
	);
	let json: ApiJson = {};
	try {
		const parsed: unknown = await response.json();
		if (isApiJson(parsed)) {
			json = parsed;
		}
	} catch {
		json = {};
	}
	return { response, json };
}

beforeEach(async () => {
	await env.FLAME_SYNC.delete("latest");
	await env.FLAME_SYNC.delete("prev");
});

describe("health and routing", () => {
	it("serves /api/health without auth", async () => {
		const { response, json } = await api("/api/health", { token: null });
		expect(response.status).toBe(200);
		expect(json.ok).toBe(true);
		expect(json.version).toBeTruthy();
	});

	it("returns JSON 404 for unknown API paths", async () => {
		const { response, json } = await api("/api/does-not-exist");
		expect(response.status).toBe(404);
		expect(response.headers.get("content-type")).toContain("application/json");
		expect(json.error).toBe("NOT_FOUND");
	});

	it("rejects unsupported methods with 405 and Allow header", async () => {
		const { response, json } = await api("/api/sync", { method: "DELETE" });
		expect(response.status).toBe(405);
		expect(json.error).toBe("METHOD_NOT_ALLOWED");
		expect(response.headers.get("allow")).toContain("GET");
	});
});

describe("QWeather passthrough host allowlist", () => {
	it("accepts dedicated API hosts with multiple labels and rejects lookalikes", () => {
		expect(isAllowedQWeatherHost("h2a9cf3mhs.xy.qweatherapi.com")).toBe(true);
		expect(isAllowedQWeatherHost("abc123.api.qweatherapi.com")).toBe(true);
		expect(isAllowedQWeatherHost("devapi.qweather.com")).toBe(true);
		expect(isAllowedQWeatherHost("evil.com")).toBe(false);
		expect(isAllowedQWeatherHost("abc.qweatherapi.com.evil.com")).toBe(false);
		expect(isAllowedQWeatherHost(".qweatherapi.com")).toBe(false);
	});
});

describe("auth", () => {
	it("logs in with the configured token", async () => {
		const { response, json } = await api("/api/auth/login", {
			method: "POST",
			token: null,
			body: { token: TOKEN },
		});
		expect(response.status).toBe(200);
		expect(json.ok).toBe(true);
		expect(json.state?.revision).toBe(0);
	});

	it("rejects a wrong token on login and on sync", async () => {
		const login = await api("/api/auth/login", {
			method: "POST",
			token: null,
			body: { token: "wrong" },
		});
		expect(login.response.status).toBe(401);
		expect(login.json.error).toBe("INVALID_TOKEN");

		const missing = await api("/api/sync", { token: null });
		expect(missing.response.status).toBe(401);
		expect(missing.json.error).toBe("UNAUTHORIZED");

		const wrong = await api("/api/sync", { token: "nope" });
		expect(wrong.response.status).toBe(401);

		const malformed = await exports.default.fetch(
			new Request(`${ORIGIN}/api/sync`, { headers: { authorization: "Basic abc" } }),
		);
		expect(malformed.status).toBe(401);
	});

	it("validates login body", async () => {
		const bad = await api("/api/auth/login", {
			method: "POST",
			token: null,
			body: { nope: true },
		});
		expect(bad.response.status).toBe(400);

		const notJson = await api("/api/auth/login", {
			method: "POST",
			token: null,
			rawBody: "token=x",
			contentType: "application/x-www-form-urlencoded",
		});
		expect(notJson.response.status).toBe(415);
	});
});

describe("sync happy path", () => {
	it("returns 404 NO_SNAPSHOT and NO_PREVIOUS_VERSION when empty", async () => {
		const sync = await api("/api/sync");
		expect(sync.response.status).toBe(404);
		expect(sync.json.error).toBe("NO_SNAPSHOT");

		const prev = await api("/api/sync/prev");
		expect(prev.response.status).toBe(404);
		expect(prev.json.error).toBe("NO_PREVIOUS_VERSION");
	});

	it("commits snapshots with increasing revisions and keeps previous history", async () => {
		const first = makeSnapshot({ updatedAt: "2026-01-01T00:00:00.000Z" });
		const put1 = await api("/api/sync", {
			method: "PUT",
			body: { baseRevision: 0, snapshot: first },
		});
		expect(put1.response.status).toBe(200);
		expect(put1.json.revision).toBe(1);
		expect(put1.json.data?.config?.customTitle).toBe("Flame");

		const get1 = await api("/api/sync");
		expect(get1.response.status).toBe(200);
		expect(get1.json.revision).toBe(1);

		const second = makeSnapshot({ updatedAt: "2026-01-02T00:00:00.000Z" });
		second.data.config.customTitle = "Updated";
		const put2 = await api("/api/sync", {
			method: "PUT",
			body: { baseRevision: 1, snapshot: second },
		});
		expect(put2.response.status).toBe(200);
		expect(put2.json.revision).toBe(2);

		const prev = await api("/api/sync/prev");
		expect(prev.response.status).toBe(200);
		expect(prev.json.revision).toBe(1);
		expect(prev.json.data?.config?.customTitle).toBe("Flame");

		// overwrite skips baseRevision but still records history
		const third = makeSnapshot();
		third.data.config.customTitle = "Overwritten";
		const put3 = await api("/api/sync", {
			method: "PUT",
			body: { baseRevision: 0, mode: "overwrite", snapshot: third },
		});
		expect(put3.response.status).toBe(200);
		expect(put3.json.revision).toBe(3);
		const prev2 = await api("/api/sync/prev");
		expect(prev2.json.revision).toBe(2);
		expect(prev2.json.data?.config?.customTitle).toBe("Updated");
	});

	it("reports the current revision on login after data exists", async () => {
		await api("/api/sync", { method: "PUT", body: { baseRevision: 0, snapshot: makeSnapshot() } });
		const login = await api("/api/auth/login", {
			method: "POST",
			token: null,
			body: { token: TOKEN },
		});
		expect(login.json.state?.revision).toBe(1);
	});
});

describe("conflict and schema checks", () => {
	it("returns 409 CONFLICT when baseRevision is stale", async () => {
		await api("/api/sync", { method: "PUT", body: { baseRevision: 0, snapshot: makeSnapshot() } });

		const stale = await api("/api/sync", {
			method: "PUT",
			body: { baseRevision: 0, snapshot: makeSnapshot() },
		});
		expect(stale.response.status).toBe(409);
		expect(stale.json.error).toBe("CONFLICT");
		expect(stale.json.current?.revision).toBe(1);
		expect(stale.json.latestUpdatedAt).toBeTruthy();

		const retry = await api("/api/sync", {
			method: "PUT",
			body: { baseRevision: 1, snapshot: makeSnapshot() },
		});
		expect(retry.response.status).toBe(200);
		expect(retry.json.revision).toBe(2);
	});

	it("returns 409 SCHEMA_MISMATCH for an incompatible snapshot", async () => {
		const mismatch = await api("/api/sync", {
			method: "PUT",
			body: { baseRevision: 0, snapshot: makeSnapshot({ schemaVersion: 2 }) },
		});
		expect(mismatch.response.status).toBe(409);
		expect(mismatch.json.error).toBe("SCHEMA_MISMATCH");
	});

	it("rejects malformed snapshots", async () => {
		const noData = await api("/api/sync", {
			method: "PUT",
			body: {
				baseRevision: 0,
				snapshot: { schemaVersion: 1, updatedAt: new Date().toISOString() },
			},
		});
		expect(noData.response.status).toBe(400);
		expect(noData.json.error).toBe("INVALID_SNAPSHOT");

		const badDate = await api("/api/sync", {
			method: "PUT",
			body: { baseRevision: 0, snapshot: makeSnapshot({ updatedAt: "not-a-date" }) },
		});
		expect(badDate.response.status).toBe(400);
	});
});

describe("payload limits", () => {
	it("rejects bodies over 5 MiB with 413", async () => {
		const big = "x".repeat(5 * 1024 * 1024 + 100);
		const body = `{"baseRevision":0,"snapshot":{"schemaVersion":1,"updatedAt":"2026-01-01T00:00:00.000Z","data":{"config":{"customTitle":"${big}"},"apps":[],"categories":[],"themes":[],"queries":[]}}}`;
		const { response, json } = await api("/api/sync", {
			method: "PUT",
			rawBody: body,
		});
		expect(response.status).toBe(413);
		expect(json.error).toBe("PAYLOAD_TOO_LARGE");
	});

	it("rejects JSON nested deeper than 10 levels", async () => {
		let nested: unknown = "leaf";
		for (let i = 0; i < 12; i++) {
			nested = { n: nested };
		}
		const snapshot = makeSnapshot();
		snapshot.data.config.deep = nested;
		const { response, json } = await api("/api/sync", {
			method: "PUT",
			body: { baseRevision: 0, snapshot },
		});
		expect(response.status).toBe(400);
		expect(json.error).toBe("INVALID_SNAPSHOT");
		expect(json.reason).toContain("depth");
	});

	it("rejects invalid JSON and missing content type", async () => {
		const invalid = await api("/api/sync", { method: "PUT", rawBody: "{oops" });
		expect(invalid.response.status).toBe(400);
		expect(invalid.json.error).toBe("INVALID_JSON");

		const noType = await api("/api/sync", {
			method: "PUT",
			rawBody: "{}",
			contentType: "text/plain",
		});
		expect(noType.response.status).toBe(415);
	});

	it("limits login bodies to 64 KiB", async () => {
		const bigToken = "t".repeat(70 * 1024);
		const { response, json } = await api("/api/auth/login", {
			method: "POST",
			token: null,
			body: { token: bigToken },
		});
		expect(response.status).toBe(413);
		expect(json.error).toBe("PAYLOAD_TOO_LARGE");
	});
});
