import { describe, expect, it } from "vite-plus/test";
import {
	applyImportBundle,
	buildCurrentDataContext,
	formatImportSummary,
	parseImportText,
} from "../app/src/libs/aiImport";
import type { App, AppGroup, Category } from "../app/src/interfaces";

const existingGroup: AppGroup = {
	id: "g1",
	name: "自托管",
	orderId: 1,
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};

const existingApp: App = {
	id: "a1",
	name: "GitHub",
	url: "https://github.com",
	icon: "github",
	description: "",
	groupId: "g1",
	isPublic: true,
	isPinned: false,
	orderId: 1,
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
};

const existingCategory: Category = {
	id: "c1",
	name: "开发",
	isPublic: true,
	isPinned: false,
	orderId: 1,
	createdAt: "2026-01-01T00:00:00.000Z",
	updatedAt: "2026-01-01T00:00:00.000Z",
	bookmarks: [
		{
			id: "b1",
			name: "MDN",
			url: "https://developer.mozilla.org",
			categoryId: "c1",
			icon: "",
			isPublic: true,
			orderId: 1,
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
		},
	],
};

describe("AI import parser", () => {
	it("extracts a flame-import bundle from AI prose and code fences", () => {
		const text = `好的，下面是结果：\n\n\`\`\`json\n${JSON.stringify({
			format: "flame-import",
			version: 1,
			apps: [{ name: "Plex", url: "https://plex.example.com", group: " 自托管 " }],
			categories: [{ name: "工具", bookmarks: [{ name: "A", url: "a.example.com" }] }],
		})}\n\`\`\`\n\n请复制上面的 JSON。`;
		const parsed = parseImportText(text);
		expect(parsed.ok).toBe(true);
		if (parsed.ok && parsed.kind === "bundle") {
			expect(parsed.bundle.apps[0]).toEqual({
				name: "Plex",
				url: "https://plex.example.com",
				icon: "link-variant",
				description: "",
				pinned: false,
				group: "自托管",
			});
			expect(parsed.bundle.categories[0].bookmarks[0].icon).toBe("");
		}
	});

	it("recognizes full backup snapshots", () => {
		const parsed = parseImportText(
			JSON.stringify({ schemaVersion: 1, updatedAt: "2026-01-01T00:00:00.000Z", data: {} }),
		);
		expect(parsed.ok && parsed.kind === "snapshot").toBe(true);
	});

	it("reports clear errors for malformed or unsafe input", () => {
		const cases = [
			["not json at all", "INVALID_JSON"],
			[JSON.stringify({ apps: [] }), "INVALID_FORMAT"],
			[JSON.stringify({ format: "flame-import", version: 2, apps: [] }), "INVALID_FORMAT"],
			[
				JSON.stringify({
					format: "flame-import",
					version: 1,
					apps: [{ name: "X", url: "javascript:alert(1)" }],
				}),
				"INVALID_FORMAT",
			],
			[
				JSON.stringify({
					format: "flame-import",
					version: 1,
					apps: [{ name: "X", url: "https://x.example.com", id: "no" }],
				}),
				"INVALID_FORMAT",
			],
			[
				JSON.stringify({
					format: "flame-import",
					version: 1,
					apps: [],
					categories: [],
				}),
				"INVALID_FORMAT",
			],
		] as const;
		for (const [text, code] of cases) {
			const parsed = parseImportText(text);
			expect(parsed.ok).toBe(false);
			if (!parsed.ok) {
				expect(parsed.code).toBe(code);
				expect(parsed.message.length).toBeGreaterThan(0);
			}
		}
	});
});

describe("AI import merge and replace", () => {
	const bundle = {
		apps: [
			{
				name: "GitHub dup",
				url: "http://www.github.com/",
				icon: "github",
				description: "",
				pinned: false,
				group: "自托管",
			},
			{
				name: "Bookstack",
				url: "https://bookstack.example.com",
				icon: "book-open-outline",
				description: "文档",
				pinned: true,
				group: " 自托管 ",
			},
			{
				name: "Bookstack dup",
				url: "https://www.bookstack.example.com/",
				icon: "",
				description: "",
				pinned: false,
				group: "影音",
			},
			{
				name: "Plex",
				url: "https://plex.example.com",
				icon: "plex",
				description: "",
				pinned: false,
				group: "影音",
			},
		],
		categories: [
			{
				name: " 开发 ",
				pinned: false,
				bookmarks: [
					{ name: "MDN dup", url: "http://developer.mozilla.org/", icon: "" },
					{ name: "Bing", url: "https://www.bing.com", icon: "" },
				],
			},
			{
				name: "影音",
				pinned: true,
				bookmarks: [{ name: "Plex", url: "https://plex.example.com", icon: "" }],
			},
		],
	};

	it("merges without duplicating apps, groups, categories or bookmarks", () => {
		const result = applyImportBundle(
			bundle,
			{ apps: [existingApp], appGroups: [existingGroup], categories: [existingCategory] },
			"merge",
		);
		expect(result.apps.map((app) => app.name)).toEqual(["GitHub", "Bookstack", "Plex"]);
		expect(result.apps[1].isPinned).toBe(true);
		expect(result.apps[1].groupId).toBe("g1");
		expect(result.appGroups.map((group) => group.name)).toEqual(["自托管", "影音"]);
		expect(result.apps[2].groupId).toBe(result.appGroups[1].id);
		expect(result.categories.map((category) => category.name)).toEqual(["开发", "影音"]);
		expect(result.categories[0].id).toBe("c1");
		expect(result.categories[0].bookmarks.map((bookmark) => bookmark.name)).toEqual([
			"MDN",
			"Bing",
		]);
		expect(result.categories[1].bookmarks[0].categoryId).toBe(result.categories[1].id);
		expect(result.summary).toEqual({
			mode: "merge",
			appsAdded: 2,
			appGroupsAdded: 1,
			appsSkipped: 2,
			categoriesAdded: 1,
			categoriesMerged: 1,
			bookmarksAdded: 2,
			bookmarksSkipped: 1,
		});
		expect(formatImportSummary(result.summary)).toContain("新建分组 1 个");
		expect(formatImportSummary(result.summary)).toContain("跳过重复 3 项");
	});

	it("replaces existing content and deduplicates within the bundle", () => {
		const result = applyImportBundle(
			bundle,
			{ apps: [existingApp], appGroups: [existingGroup], categories: [existingCategory] },
			"replace",
		);
		expect(result.apps.map((app) => app.name)).toEqual(["GitHub dup", "Bookstack", "Plex"]);
		expect(result.apps[0].id).not.toBe("a1");
		expect(result.appGroups.map((group) => group.name)).toEqual(["自托管", "影音"]);
		expect(result.appGroups[0].id).not.toBe("g1");
		expect(result.apps[0].groupId).toBe(result.appGroups[0].id);
		expect(result.categories.map((category) => category.name)).toEqual(["开发", "影音"]);
		expect(result.categories[0].id).not.toBe("c1");
		expect(result.categories[0].bookmarks.map((bookmark) => bookmark.name)).toEqual([
			"MDN dup",
			"Bing",
		]);
	});

	it("builds a compact current-data context for prompt copies", () => {
		const context: unknown = JSON.parse(
			buildCurrentDataContext([existingApp], [existingCategory], [existingGroup]),
		);
		expect(context).toEqual({
			apps: [{ name: "GitHub", url: "https://github.com", group: "自托管" }],
			categories: [
				{
					name: "开发",
					bookmarks: [{ name: "MDN", url: "https://developer.mozilla.org" }],
				},
			],
		});
	});
});
