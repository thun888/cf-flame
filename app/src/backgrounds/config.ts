import type {
	BackgroundConfig,
	BackgroundOverlayConfig,
	BackgroundProvider,
	BackgroundSettingField,
} from "./contract";

export const DEFAULT_BACKGROUND_OVERLAY: BackgroundOverlayConfig = {
	dim: 0.35,
	blur: 0,
	saturate: 100,
};

export function createDefaultBackgroundConfig(): BackgroundConfig {
	return {
		enabled: false,
		providerId: "image",
		overlay: { ...DEFAULT_BACKGROUND_OVERLAY },
		providers: {},
	};
}

const MEDIA_REF_RE = /^(?:https?:\/\/[^\s]+|bgasset:\/\/[a-zA-Z0-9-]+)$/;
const COLOR_RE = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return fallback;
	}
	return Math.min(max, Math.max(min, value));
}

export function normalizeOverlay(raw: unknown): BackgroundOverlayConfig {
	const input = isPlainRecord(raw) ? raw : {};
	return {
		dim: clampNumber(input.dim, DEFAULT_BACKGROUND_OVERLAY.dim, 0, 1),
		blur: clampNumber(input.blur, DEFAULT_BACKGROUND_OVERLAY.blur, 0, 40),
		saturate: clampNumber(input.saturate, DEFAULT_BACKGROUND_OVERLAY.saturate, 0, 200),
	};
}

export function normalizeBackgroundConfig(raw: unknown): BackgroundConfig {
	const input = isPlainRecord(raw) ? raw : {};
	const providers: Record<string, Record<string, unknown>> = {};
	if (isPlainRecord(input.providers)) {
		for (const [id, value] of Object.entries(input.providers)) {
			if (!isPlainRecord(value)) {
				continue;
			}
			try {
				providers[id] = cloneJson(value);
			} catch {
				// Drop values that cannot be represented in a snapshot.
			}
		}
	}
	return {
		enabled: input.enabled === true,
		providerId:
			typeof input.providerId === "string" && input.providerId.trim()
				? input.providerId.trim().slice(0, 64)
				: "image",
		overlay: normalizeOverlay(input.overlay),
		providers,
	};
}

export interface MediaRefOptions {
	allowUrl?: boolean;
	allowUpload?: boolean;
}

export function isValidMediaRef(value: string, options: MediaRefOptions = {}): boolean {
	if (!MEDIA_REF_RE.test(value)) {
		return false;
	}
	if (options.allowUrl === false && /^https?:\/\//i.test(value)) {
		return false;
	}
	if (options.allowUpload === false && value.startsWith("bgasset://")) {
		return false;
	}
	return true;
}

export function defaultFieldValue(field: BackgroundSettingField): unknown {
	if (field.type === "mediaList") {
		return [...field.defaultValue];
	}
	return field.defaultValue;
}

export function createDefaultProviderConfig(provider: BackgroundProvider): Record<string, unknown> {
	const config: Record<string, unknown> = {};
	for (const field of provider.settings) {
		config[field.key] = defaultFieldValue(field);
	}
	return config;
}

type FieldResult = { ok: true; value: unknown } | { ok: false; error: string };

function validateField(field: BackgroundSettingField, value: unknown): FieldResult {
	switch (field.type) {
		case "text":
		case "textarea": {
			if (typeof value !== "string") {
				return { ok: false, error: "必须是文本" };
			}
			if (field.maxLength !== undefined && value.length > field.maxLength) {
				return { ok: false, error: `长度不能超过 ${field.maxLength}` };
			}
			return { ok: true, value };
		}
		case "number": {
			if (typeof value !== "number" || !Number.isFinite(value)) {
				return { ok: false, error: "必须是数字" };
			}
			if (field.min !== undefined && value < field.min) {
				return { ok: false, error: `不能小于 ${field.min}` };
			}
			if (field.max !== undefined && value > field.max) {
				return { ok: false, error: `不能大于 ${field.max}` };
			}
			return { ok: true, value };
		}
		case "boolean": {
			if (typeof value !== "boolean") {
				return { ok: false, error: "必须是布尔值" };
			}
			return { ok: true, value };
		}
		case "select": {
			if (typeof value !== "string" || !field.options.some((o) => o.value === value)) {
				return { ok: false, error: "不是可选项" };
			}
			return { ok: true, value };
		}
		case "color": {
			if (typeof value !== "string" || !COLOR_RE.test(value)) {
				return { ok: false, error: "必须是 #RRGGBB 或 #RRGGBBAA 颜色" };
			}
			return { ok: true, value };
		}
		case "media": {
			if (typeof value !== "string") {
				return { ok: false, error: "必须是素材引用" };
			}
			if (value === "") {
				return { ok: true, value };
			}
			if (!isValidMediaRef(value, field)) {
				return { ok: false, error: "请输入 http(s) URL 或上传本地文件" };
			}
			return { ok: true, value };
		}
		case "mediaList": {
			if (!Array.isArray(value)) {
				return { ok: false, error: "必须是素材列表" };
			}
			const max = field.maxItems ?? 20;
			if (value.length > max) {
				return { ok: false, error: `最多 ${max} 项` };
			}
			for (const item of value) {
				if (typeof item !== "string" || !isValidMediaRef(item, field)) {
					return { ok: false, error: "包含无效的素材引用" };
				}
			}
			return { ok: true, value: [...value] };
		}
	}
}

export type ProviderConfigValidation =
	| { ok: true; config: Record<string, unknown> }
	| { ok: false; error: string };

export function validateProviderConfig(
	provider: BackgroundProvider,
	input: unknown,
	options: { rejectUnknown?: boolean } = {},
): ProviderConfigValidation {
	const source = isPlainRecord(input) ? input : {};
	const keys = new Set(provider.settings.map((f) => f.key));
	if (options.rejectUnknown) {
		for (const key of Object.keys(source)) {
			if (!keys.has(key)) {
				return { ok: false, error: `未知配置项：${key}` };
			}
		}
	}
	const config: Record<string, unknown> = {};
	for (const field of provider.settings) {
		const raw = source[field.key];
		const value = raw === undefined ? defaultFieldValue(field) : raw;
		const result = validateField(field, value);
		if (!result.ok) {
			return { ok: false, error: `${field.label}：${result.error}` };
		}
		config[field.key] = result.value;
	}
	const customError = provider.validate?.(config);
	if (customError) {
		return { ok: false, error: customError };
	}
	return { ok: true, config };
}

export function coerceProviderConfig(
	provider: BackgroundProvider,
	raw: unknown,
): Record<string, unknown> {
	const source = isPlainRecord(raw) ? raw : {};
	const config: Record<string, unknown> = {};
	for (const field of provider.settings) {
		const candidate = source[field.key];
		const fallback = defaultFieldValue(field);
		if (candidate === undefined) {
			config[field.key] = fallback;
			continue;
		}
		const result = validateField(field, candidate);
		config[field.key] = result.ok ? result.value : fallback;
	}
	if (provider.validate?.(config)) {
		return createDefaultProviderConfig(provider);
	}
	return config;
}
