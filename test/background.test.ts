import { describe, expect, it } from "vite-plus/test";
import type { BackgroundProvider } from "../app/src/backgrounds/contract";
import { normalizeConfig } from "../app/src/libs/snapshot";
import {
	coerceProviderConfig,
	createDefaultBackgroundConfig,
	createDefaultProviderConfig,
	normalizeBackgroundConfig,
	validateProviderConfig,
} from "../app/src/backgrounds/config";
import { getBackgroundProvider, listBackgroundProviders } from "../app/src/backgrounds/registry";

const testProvider: BackgroundProvider = {
	meta: { id: "test", name: "测试", apiVersion: 1 },
	settings: [
		{ key: "title", type: "text", label: "标题", defaultValue: "默认" },
		{ key: "count", type: "number", label: "数量", defaultValue: 5, min: 1, max: 10 },
		{ key: "media", type: "media", label: "图片", defaultValue: "", media: "image" },
		{
			key: "list",
			type: "mediaList",
			label: "列表",
			defaultValue: [],
			media: "image",
			maxItems: 2,
		},
	],
	validate(config) {
		return config.title === "bad" ? "标题不能为 bad" : null;
	},
	mount() {
		return { destroy() {} };
	},
};

describe("background config", () => {
	it("fills defaults and clamps overlay values", () => {
		const config = normalizeBackgroundConfig({
			enabled: true,
			providerId: "video",
			overlay: { dim: 5, blur: -3, saturate: 999 },
			providers: { image: { source: "https://example.com/a.jpg" }, broken: 42 },
		});
		expect(config).toEqual({
			enabled: true,
			providerId: "video",
			overlay: { dim: 1, blur: 0, saturate: 200 },
			providers: { image: { source: "https://example.com/a.jpg" } },
		});
		expect(createDefaultBackgroundConfig()).toMatchObject({
			enabled: false,
			providerId: "image",
			overlay: { dim: 0.35, blur: 0, saturate: 100 },
		});
	});

	it("keeps background config through snapshot normalization", () => {
		const config = normalizeConfig({
			background: {
				enabled: true,
				providerId: "image",
				overlay: { dim: 0.5, blur: 2, saturate: 120 },
				providers: { image: { source: "https://example.com/a.jpg" } },
			},
		});
		expect(config.background.enabled).toBe(true);
		expect(config.background.overlay).toEqual({ dim: 0.5, blur: 2, saturate: 120 });
		expect(config.background.providers.image).toEqual({
			source: "https://example.com/a.jpg",
		});
	});

	it("validates provider fields and rejects unknown keys", () => {
		const defaults = validateProviderConfig(testProvider, {});
		expect(defaults.ok).toBe(true);
		if (defaults.ok) {
			expect(defaults.config).toEqual({ title: "默认", count: 5, media: "", list: [] });
		}
		expect(validateProviderConfig(testProvider, { count: 11 }).ok).toBe(false);
		expect(validateProviderConfig(testProvider, { title: "bad" }).ok).toBe(false);
		expect(validateProviderConfig(testProvider, { media: "javascript:alert(1)" }).ok).toBe(false);
		expect(validateProviderConfig(testProvider, { list: ["a", "b", "c"] }).ok).toBe(false);
		expect(validateProviderConfig(testProvider, { other: 1 }, { rejectUnknown: true }).ok).toBe(
			false,
		);
	});

	it("coerces stored values and falls back to defaults on cross field errors", () => {
		expect(coerceProviderConfig(testProvider, { title: "自定义", count: 99 })).toEqual({
			title: "自定义",
			count: 5,
			media: "",
			list: [],
		});
		expect(coerceProviderConfig(testProvider, { title: "bad" })).toEqual(
			createDefaultProviderConfig(testProvider),
		);
		expect(
			validateProviderConfig(testProvider, {
				title: "ok",
				media: "bgasset://abc-123",
				list: ["https://example.com/1.jpg"],
			}).ok,
		).toBe(true);
	});

	it("registers builtin providers with valid unique defaults", () => {
		const ids = listBackgroundProviders().map((item) => item.id);
		expect(ids).toEqual(["image", "video", "wallpaper", "life"]);
		expect(new Set(ids).size).toBe(ids.length);
		for (const id of ids) {
			const provider = getBackgroundProvider(id);
			expect(provider).toBeDefined();
			if (!provider) {
				continue;
			}
			const result = validateProviderConfig(provider, createDefaultProviderConfig(provider), {
				rejectUnknown: true,
			});
			expect(result.ok).toBe(true);
		}
	});
});
