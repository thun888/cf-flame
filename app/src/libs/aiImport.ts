import type { App, AppGroup, Category } from "../interfaces";
import { newId } from "./ids";

export const IMPORT_FORMAT = "flame-import";
export const IMPORT_VERSION = 1;

const LIMITS = {
	apps: 1000,
	categories: 300,
	bookmarksPerCategory: 500,
	bookmarksTotal: 5000,
	name: 100,
	url: 2048,
	icon: 2048,
	description: 300,
} as const;

export interface ImportAppInput {
	name: string;
	url: string;
	icon: string;
	description: string;
	pinned: boolean;
	group: string;
}

export interface ImportBookmarkInput {
	name: string;
	url: string;
	icon: string;
}

export interface ImportCategoryInput {
	name: string;
	pinned: boolean;
	bookmarks: Array<ImportBookmarkInput>;
}

export interface ImportBundle {
	apps: Array<ImportAppInput>;
	categories: Array<ImportCategoryInput>;
}

export type ImportMode = "merge" | "replace";

export interface ImportSummary {
	mode: ImportMode;
	appsAdded: number;
	appGroupsAdded: number;
	appsSkipped: number;
	categoriesAdded: number;
	categoriesMerged: number;
	bookmarksAdded: number;
	bookmarksSkipped: number;
}

export interface ImportContent {
	apps: Array<App>;
	appGroups: Array<AppGroup>;
	categories: Array<Category>;
}

export type ParseImportResult =
	| { ok: true; kind: "bundle"; bundle: ImportBundle }
	| { ok: true; kind: "snapshot"; value: Record<string, unknown> }
	| { ok: false; code: "INVALID_JSON" | "INVALID_FORMAT"; message: string };

class BundleError extends Error {}

function fail(message: string): never {
	throw new BundleError(message);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function tryParse(text: string): unknown {
	try {
		return JSON.parse(text) as unknown;
	} catch {
		return undefined;
	}
}

function findMatchingBrace(text: string, start: number): number {
	let depth = 0;
	let inString = false;
	let escaped = false;
	for (let index = start; index < text.length; index += 1) {
		const char = text[index];
		if (inString) {
			if (escaped) {
				escaped = false;
			} else if (char === "\\") {
				escaped = true;
			} else if (char === '"') {
				inString = false;
			}
			continue;
		}
		if (char === '"') {
			inString = true;
		} else if (char === "{") {
			depth += 1;
		} else if (char === "}") {
			depth -= 1;
			if (depth === 0) {
				return index;
			}
		}
	}
	return -1;
}

function extractJson(text: string): unknown {
	const trimmed = text.replace(/^\uFEFF/, "").trim();
	if (!trimmed) {
		return null;
	}
	const direct = tryParse(trimmed);
	if (direct !== undefined) {
		return direct;
	}
	const fencePattern = /```(?:json|JSON)?\s*([\s\S]*?)```/g;
	let match = fencePattern.exec(trimmed);
	while (match !== null) {
		const body = (match[1] ?? "").trim();
		if (body) {
			const parsed = tryParse(body);
			if (parsed !== undefined) {
				return parsed;
			}
		}
		match = fencePattern.exec(trimmed);
	}
	for (let start = trimmed.indexOf("{"); start !== -1; start = trimmed.indexOf("{", start + 1)) {
		const end = findMatchingBrace(trimmed, start);
		if (end === -1) {
			continue;
		}
		const parsed = tryParse(trimmed.slice(start, end + 1));
		if (parsed !== undefined) {
			return parsed;
		}
	}
	return null;
}

function checkKeys(
	value: Record<string, unknown>,
	allowed: ReadonlyArray<string>,
	path: string,
): void {
	for (const key of Object.keys(value)) {
		if (!allowed.includes(key)) {
			fail(`${path} 包含不支持的字段：${key}`);
		}
	}
}

function readText(
	value: unknown,
	path: string,
	options: { required?: boolean; max: number },
): string {
	if (value === undefined || value === null) {
		if (options.required) {
			fail(`${path} 不能为空`);
		}
		return "";
	}
	if (typeof value !== "string") {
		fail(`${path} 必须是字符串`);
	}
	const trimmed = value.trim();
	if (options.required && !trimmed) {
		fail(`${path} 不能为空`);
	}
	if (trimmed.length > options.max) {
		fail(`${path} 超过最大长度 ${options.max}`);
	}
	return trimmed;
}

function readUrl(value: unknown, path: string): string {
	const url = readText(value, path, { required: true, max: LIMITS.url });
	if (/\s/.test(url)) {
		fail(`${path} 不能包含空白字符`);
	}
	if (/^(?:javascript|data|vbscript|file):/i.test(url)) {
		fail(`${path} 使用了不允许的协议`);
	}
	return url;
}

function readBool(value: unknown, path: string): boolean {
	if (value === undefined || value === null) {
		return false;
	}
	if (typeof value !== "boolean") {
		fail(`${path} 必须是布尔值`);
	}
	return value;
}

function parseApps(raw: unknown): Array<ImportAppInput> {
	if (raw === undefined || raw === null) {
		return [];
	}
	if (!Array.isArray(raw)) {
		fail("apps 必须是数组");
	}
	if (raw.length > LIMITS.apps) {
		fail(`apps 最多 ${LIMITS.apps} 条`);
	}
	return raw.map((item, index) => {
		const path = `apps[${index}]`;
		if (!isPlainObject(item)) {
			fail(`${path} 必须是对象`);
		}
		checkKeys(item, ["name", "url", "icon", "description", "pinned", "group"], path);
		return {
			name: readText(item.name, `${path}.name`, { required: true, max: LIMITS.name }),
			url: readUrl(item.url, `${path}.url`),
			icon: readText(item.icon, `${path}.icon`, { max: LIMITS.icon }) || "link-variant",
			description: readText(item.description, `${path}.description`, {
				max: LIMITS.description,
			}),
			pinned: readBool(item.pinned, `${path}.pinned`),
			group: readText(item.group, `${path}.group`, { max: LIMITS.name }),
		};
	});
}

function parseCategories(raw: unknown): Array<ImportCategoryInput> {
	if (raw === undefined || raw === null) {
		return [];
	}
	if (!Array.isArray(raw)) {
		fail("categories 必须是数组");
	}
	if (raw.length > LIMITS.categories) {
		fail(`categories 最多 ${LIMITS.categories} 个`);
	}
	let totalBookmarks = 0;
	return raw.map((item, index) => {
		const path = `categories[${index}]`;
		if (!isPlainObject(item)) {
			fail(`${path} 必须是对象`);
		}
		checkKeys(item, ["name", "pinned", "bookmarks"], path);
		const rawBookmarks = item.bookmarks;
		if (rawBookmarks !== undefined && rawBookmarks !== null && !Array.isArray(rawBookmarks)) {
			fail(`${path}.bookmarks 必须是数组`);
		}
		const list = Array.isArray(rawBookmarks) ? rawBookmarks : [];
		if (list.length > LIMITS.bookmarksPerCategory) {
			fail(`${path}.bookmarks 最多 ${LIMITS.bookmarksPerCategory} 条`);
		}
		totalBookmarks += list.length;
		if (totalBookmarks > LIMITS.bookmarksTotal) {
			fail(`所有分类的书签总数最多 ${LIMITS.bookmarksTotal} 条`);
		}
		const bookmarks = list.map((bookmark, bookmarkIndex) => {
			const bookmarkPath = `${path}.bookmarks[${bookmarkIndex}]`;
			if (!isPlainObject(bookmark)) {
				fail(`${bookmarkPath} 必须是对象`);
			}
			checkKeys(bookmark, ["name", "url", "icon"], bookmarkPath);
			return {
				name: readText(bookmark.name, `${bookmarkPath}.name`, {
					required: true,
					max: LIMITS.name,
				}),
				url: readUrl(bookmark.url, `${bookmarkPath}.url`),
				icon: readText(bookmark.icon, `${bookmarkPath}.icon`, { max: LIMITS.icon }),
			};
		});
		return {
			name: readText(item.name, `${path}.name`, { required: true, max: LIMITS.name }),
			pinned: readBool(item.pinned, `${path}.pinned`),
			bookmarks,
		};
	});
}

function parseBundle(value: Record<string, unknown>): ImportBundle {
	checkKeys(value, ["format", "version", "apps", "categories"], "顶层");
	if (value.version !== IMPORT_VERSION) {
		fail(`不支持的 version：${String(value.version)}，当前仅支持 ${IMPORT_VERSION}`);
	}
	const apps = parseApps(value.apps);
	const categories = parseCategories(value.categories);
	if (apps.length === 0 && categories.length === 0) {
		fail("JSON 中没有任何应用或书签，已取消导入。");
	}
	return { apps, categories };
}

export function parseImportText(text: string): ParseImportResult {
	const candidate = extractJson(text);
	if (candidate === null) {
		return {
			ok: false,
			code: "INVALID_JSON",
			message: "未找到有效的 JSON，请粘贴 AI 生成的完整 JSON。",
		};
	}
	if (!isPlainObject(candidate)) {
		return { ok: false, code: "INVALID_FORMAT", message: "JSON 顶层必须是一个对象。" };
	}
	if (candidate.format === IMPORT_FORMAT) {
		try {
			return { ok: true, kind: "bundle", bundle: parseBundle(candidate) };
		} catch (error) {
			return {
				ok: false,
				code: "INVALID_FORMAT",
				message: error instanceof Error ? error.message : "导入数据格式不正确。",
			};
		}
	}
	if (isPlainObject(candidate.data) && typeof candidate.schemaVersion === "number") {
		return { ok: true, kind: "snapshot", value: candidate };
	}
	return {
		ok: false,
		code: "INVALID_FORMAT",
		message:
			'不是有效的导入 JSON：缺少 format: "flame-import"。请复制页面上的 Skill 让 AI 按格式重新生成。',
	};
}

export function normalizeUrlKey(url: string): string {
	return url
		.trim()
		.toLowerCase()
		.replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
		.replace(/^www\./, "")
		.replace(/\/+$/, "");
}

function nextOrder(items: Array<{ orderId: number }>): number {
	return items.reduce((max, item) => Math.max(max, item.orderId ?? 0), 0) + 1;
}

function nameKey(name: string): string {
	return name.trim().toLowerCase();
}

export function applyImportBundle(
	bundle: ImportBundle,
	current: ImportContent,
	mode: ImportMode,
): ImportContent & { summary: ImportSummary } {
	const now = new Date().toISOString();
	const summary: ImportSummary = {
		mode,
		appsAdded: 0,
		appGroupsAdded: 0,
		appsSkipped: 0,
		categoriesAdded: 0,
		categoriesMerged: 0,
		bookmarksAdded: 0,
		bookmarksSkipped: 0,
	};

	const appGroups: Array<AppGroup> =
		mode === "replace" ? [] : (current.appGroups ?? []).map((group) => ({ ...group }));
	const groupsByName = new Map<string, AppGroup>(
		appGroups.map((group) => [nameKey(group.name), group]),
	);
	let appGroupOrder = nextOrder(appGroups);
	const resolveGroupId = (rawName: string | undefined): string => {
		const trimmed = (rawName ?? "").trim();
		if (!trimmed) {
			return "";
		}
		const key = nameKey(trimmed);
		let group = groupsByName.get(key);
		if (!group) {
			group = {
				id: newId(),
				name: trimmed,
				orderId: appGroupOrder,
				createdAt: now,
				updatedAt: now,
			};
			appGroupOrder += 1;
			appGroups.push(group);
			groupsByName.set(key, group);
			summary.appGroupsAdded += 1;
		}
		return group.id;
	};

	const apps: Array<App> = mode === "replace" ? [] : current.apps.map((app) => ({ ...app }));
	const seenApps = new Set(apps.map((app) => normalizeUrlKey(app.url)));
	let appOrder = nextOrder(apps);
	for (const input of bundle.apps) {
		const key = normalizeUrlKey(input.url);
		if (seenApps.has(key)) {
			summary.appsSkipped += 1;
			continue;
		}
		seenApps.add(key);
		apps.push({
			id: newId(),
			name: input.name.trim(),
			url: input.url,
			icon: input.icon,
			description: input.description,
			groupId: resolveGroupId(input.group),
			isPublic: true,
			isPinned: input.pinned,
			orderId: appOrder,
			createdAt: now,
			updatedAt: now,
		});
		appOrder += 1;
		summary.appsAdded += 1;
	}

	const categories: Array<Category> =
		mode === "replace"
			? []
			: current.categories.map((category) => ({
					...category,
					bookmarks: category.bookmarks.map((bookmark) => ({ ...bookmark })),
				}));
	const categoriesByName = new Map<string, Category>(
		categories.map((category) => [nameKey(category.name), category]),
	);
	let categoryOrder = nextOrder(categories);
	for (const input of bundle.categories) {
		const key = nameKey(input.name);
		let category = categoriesByName.get(key);
		if (category) {
			summary.categoriesMerged += 1;
		} else {
			category = {
				id: newId(),
				name: input.name.trim(),
				isPublic: true,
				isPinned: input.pinned,
				orderId: categoryOrder,
				bookmarks: [],
				createdAt: now,
				updatedAt: now,
			};
			categoryOrder += 1;
			categories.push(category);
			categoriesByName.set(key, category);
			summary.categoriesAdded += 1;
		}
		const seenBookmarks = new Set(
			category.bookmarks.map((bookmark) => normalizeUrlKey(bookmark.url)),
		);
		let bookmarkOrder = nextOrder(category.bookmarks);
		let changed = false;
		for (const inputBookmark of input.bookmarks) {
			const bookmarkKey = normalizeUrlKey(inputBookmark.url);
			if (seenBookmarks.has(bookmarkKey)) {
				summary.bookmarksSkipped += 1;
				continue;
			}
			seenBookmarks.add(bookmarkKey);
			category.bookmarks.push({
				id: newId(),
				name: inputBookmark.name,
				url: inputBookmark.url,
				icon: inputBookmark.icon,
				categoryId: category.id,
				isPublic: true,
				orderId: bookmarkOrder,
				createdAt: now,
				updatedAt: now,
			});
			bookmarkOrder += 1;
			changed = true;
			summary.bookmarksAdded += 1;
		}
		if (changed) {
			category.updatedAt = now;
		}
	}

	return { apps, appGroups, categories, summary };
}

export function formatImportSummary(summary: ImportSummary): string {
	const action = summary.mode === "replace" ? "已替换现有应用与书签" : "已合并到现有数据";
	const skipped = summary.appsSkipped + summary.bookmarksSkipped;
	const suffix = skipped > 0 ? `，跳过重复 ${skipped} 项` : "";
	const groups = summary.appGroupsAdded > 0 ? `（新建分组 ${summary.appGroupsAdded} 个）` : "";
	return `${action}：新增应用 ${summary.appsAdded} 个${groups}、分类 ${summary.categoriesAdded} 个、书签 ${summary.bookmarksAdded} 个${suffix}。`;
}

export function buildCurrentDataContext(
	apps: Array<App>,
	categories: Array<Category>,
	appGroups: Array<AppGroup> = [],
): string {
	const groupNames = new Map(appGroups.map((group) => [group.id, group.name]));
	const data = {
		apps: apps.map((app) => {
			const group = groupNames.get(app.groupId);
			return group ? { name: app.name, url: app.url, group } : { name: app.name, url: app.url };
		}),
		categories: categories.map((category) => ({
			name: category.name,
			bookmarks: category.bookmarks.map((bookmark) => ({
				name: bookmark.name,
				url: bookmark.url,
			})),
		})),
	};
	return JSON.stringify(data, null, 2);
}
