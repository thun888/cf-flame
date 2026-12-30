import { BUILTIN_THEMES } from "../constants/themes";
import { BROADCAST_CHANNEL, PUSH_DEBOUNCE_MS, SYNC_WRITER_LOCK } from "../constants";
import type { Bookmark, Config, Query, Theme, WeatherSettings } from "../interfaces";
import { ActionType } from "../store/action-types";
import type { State } from "../store/reducers";
import { parsePABToTheme } from "../utility/parseTheme";
import { storeUIConfig } from "../utility/storeUIConfig";
import type { ImportMode, ImportSummary } from "./aiImport";
import { applyImportBundle, parseImportText } from "./aiImport";
import { apiFetchPrev, apiFetchSync, apiPutSync } from "./apiClient";
import type { ApiError } from "./apiClient";
import { bus } from "./bus";
import { migrateSnapshot } from "./migrations";
import { repository } from "./repository";
import { SCHEMA_VERSION, defaultConfig, normalizeConfig, normalizeSnapshot } from "./snapshot";
import type { SyncSnapshot, SyncState } from "./snapshot";

const META_TOKEN = "token";
const META_REVISION = "revision";
const META_DIRTY = "dirty";
const META_AUTO_SYNC = "autoSync";
const META_LAST_SYNCED = "lastSyncedAt";

interface SyncStoreLike {
	getState: () => State;
	dispatch: (action: unknown) => unknown;
}

export interface SyncStatus {
	online: boolean;
	syncing: boolean;
	autoSync: boolean;
	dirty: boolean;
	revision: number;
	lastSyncedAt: string | null;
	lastError: string | null;
	isLeader: boolean;
	tokenPresent: boolean;
	initialized: boolean;
}

export interface OperationResult {
	ok: boolean;
	code?: string;
	message?: string;
}

interface BroadcastMessage {
	type: "local-change" | "repository-updated";
	tabId: string;
}

type StatusListener = (status: SyncStatus) => void;

const UI_CONFIG_KEYS: Array<keyof Config> = [
	"useAmericanDate",
	"greetingsSchema",
	"daySchema",
	"monthSchema",
	"showTime",
	"hideDate",
];

function errorCode(error: ApiError): string {
	return error.code;
}

function snapshotFromState(state: State, updatedAt = new Date().toISOString()): SyncSnapshot {
	return {
		schemaVersion: SCHEMA_VERSION,
		updatedAt,
		data: {
			config: state.config.config,
			apps: state.apps.apps,
			appGroups: state.apps.groups,
			categories: state.bookmarks.categories,
			themes: state.theme.userThemes,
			queries: state.config.customQueries,
		},
	};
}

export function buildSnapshotFromState(state: State): SyncSnapshot {
	return snapshotFromState(state);
}

class SyncEngine {
	private store: SyncStoreLike | null = null;
	private token: string | null = null;
	private baseRevision = 0;
	private dirty = false;
	private autoSync = true;
	private lastSyncedAt: string | null = null;
	private lastError: string | null = null;
	private syncing = false;
	private isLeader = false;
	private initialized = false;
	private inFlight = false;
	private pushTimer: ReturnType<typeof setTimeout> | null = null;
	private retryTimer: ReturnType<typeof setTimeout> | null = null;
	private retryAttempt = 0;
	private channel: BroadcastChannel | null = null;
	private tabId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
	private listeners = new Set<StatusListener>();
	private releaseLeadership: (() => void) | null = null;

	private online(): boolean {
		return typeof navigator === "undefined" ? true : navigator.onLine !== false;
	}

	getStatus(): SyncStatus {
		return {
			online: this.online(),
			syncing: this.syncing,
			autoSync: this.autoSync,
			dirty: this.dirty,
			revision: this.baseRevision,
			lastSyncedAt: this.lastSyncedAt,
			lastError: this.lastError,
			isLeader: this.isLeader,
			tokenPresent: Boolean(this.token),
			initialized: this.initialized,
		};
	}

	subscribe(listener: StatusListener): () => void {
		this.listeners.add(listener);
		listener(this.getStatus());
		return () => {
			this.listeners.delete(listener);
		};
	}

	private emitStatus(): void {
		const status = this.getStatus();
		for (const listener of [...this.listeners]) {
			try {
				listener(status);
			} catch (error) {
				console.error("sync status listener failed", error);
			}
		}
	}

	private notify(title: string, message: string, url?: string): void {
		const store = this.store;
		if (!store) {
			return;
		}
		try {
			store.dispatch({
				type: ActionType.createNotification,
				payload: { title, message, url },
			});
		} catch (error) {
			console.error("failed to dispatch notification", error);
		}
	}

	async init(store: SyncStoreLike): Promise<void> {
		if (this.initialized) {
			this.store = store;
			return;
		}
		this.store = store;

		this.token = (await repository.getMeta<string>(META_TOKEN)) ?? null;
		this.baseRevision = (await repository.getMeta<number>(META_REVISION)) ?? 0;
		this.dirty = (await repository.getMeta<boolean>(META_DIRTY)) ?? false;
		this.autoSync = (await repository.getMeta<boolean>(META_AUTO_SYNC)) ?? true;
		this.lastSyncedAt = (await repository.getMeta<string>(META_LAST_SYNCED)) ?? null;

		// A dirty flag without a token still means local data is pending.
		this.initialized = true;

		if (typeof BroadcastChannel !== "undefined") {
			try {
				this.channel = new BroadcastChannel(BROADCAST_CHANNEL);
				this.channel.onmessage = (event: MessageEvent<BroadcastMessage>) => {
					this.handleBroadcast(event.data);
				};
			} catch {
				this.channel = null;
			}
		}

		bus.on("flame:local-change", () => {
			void this.onLocalMutation();
		});

		if (typeof window !== "undefined") {
			window.addEventListener("online", () => {
				this.lastError = null;
				this.emitStatus();
				this.retryAttempt = 0;
				if (this.autoSync) {
					if (this.dirty) {
						this.schedulePush(100);
					} else {
						void this.pull();
					}
				}
			});
			window.addEventListener("offline", () => {
				this.lastError = "offline";
				this.emitStatus();
			});
		}

		this.acquireLeadership();
		this.emitStatus();
	}

	private acquireLeadership(): void {
		const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
		if (!locks?.request) {
			// Old browsers: rely on server-side 409 conflict detection instead.
			this.isLeader = true;
			this.emitStatus();
			return;
		}
		void locks
			.request(SYNC_WRITER_LOCK, { mode: "exclusive" }, () => {
				this.isLeader = true;
				this.emitStatus();
				if (this.dirty && this.autoSync) {
					this.schedulePush(200);
				}
				return new Promise<void>((resolve) => {
					this.releaseLeadership = resolve;
				});
			})
			.catch((error) => {
				console.warn("web lock unavailable, falling back to conflict detection", error);
				this.isLeader = true;
				this.emitStatus();
			});
	}

	private broadcast(message: Omit<BroadcastMessage, "tabId">): void {
		if (!this.channel) {
			return;
		}
		try {
			this.channel.postMessage({ ...message, tabId: this.tabId });
		} catch {
			// channel closed
		}
	}

	private handleBroadcast(message: BroadcastMessage | null | undefined): void {
		if (!message || typeof message !== "object") {
			return;
		}
		if (message.tabId === this.tabId) {
			return;
		}
		if (message.type === "local-change") {
			this.dirty = true;
			this.emitStatus();
			if (this.isLeader && this.autoSync) {
				this.schedulePush(300);
			}
		} else if (message.type === "repository-updated") {
			void this.reloadFromRepository();
		}
	}

	/** Called by persistence middleware after the snapshot reaches IndexedDB. */
	private async onLocalMutation(): Promise<void> {
		this.dirty = true;
		this.lastError = null;
		await repository.setMeta(META_DIRTY, true);
		this.broadcast({ type: "local-change" });
		this.emitStatus();
		if (this.autoSync) {
			this.schedulePush(PUSH_DEBOUNCE_MS);
		}
	}

	schedulePush(delay: number): void {
		if (this.pushTimer) {
			clearTimeout(this.pushTimer);
		}
		this.pushTimer = setTimeout(() => {
			this.pushTimer = null;
			void this.push();
		}, delay);
	}

	private scheduleRetry(): void {
		if (this.retryTimer) {
			return;
		}
		const delay = Math.min(60_000, 1000 * 2 ** Math.min(this.retryAttempt, 6));
		this.retryAttempt += 1;
		this.retryTimer = setTimeout(() => {
			this.retryTimer = null;
			if (!this.online()) {
				this.scheduleRetry();
				return;
			}
			void this.push({ retry: true });
		}, delay);
	}

	async loadSnapshot(): Promise<SyncSnapshot | null> {
		const raw = await repository.loadSnapshotRaw();
		if (!raw || typeof raw !== "object") {
			return null;
		}
		const candidate = raw as SyncSnapshot;
		if (candidate.schemaVersion !== SCHEMA_VERSION) {
			return null;
		}
		return normalizeSnapshot(candidate);
	}

	async hydrateFromSnapshot(snapshot: SyncSnapshot): Promise<void> {
		const store = this.store;
		if (!store) {
			return;
		}
		const config = normalizeConfig(snapshot.data.config);
		store.dispatch({
			type: ActionType.getConfig,
			payload: config,
		});
		store.dispatch({
			type: ActionType.getAppsSuccess,
			payload: snapshot.data.apps,
		});
		store.dispatch({
			type: ActionType.getAppGroupsSuccess,
			payload: snapshot.data.appGroups ?? [],
		});
		store.dispatch({
			type: ActionType.getCategoriesSuccess,
			payload: snapshot.data.categories,
		});
		store.dispatch({
			type: ActionType.fetchThemes,
			payload: [...BUILTIN_THEMES, ...snapshot.data.themes],
		});
		store.dispatch({
			type: ActionType.fetchQueries,
			payload: snapshot.data.queries,
		});

		if (typeof document !== "undefined") {
			document.title = config.customTitle || "Flame";
			// Apply device theme preference if present; otherwise default theme.
			const savedTheme = typeof localStorage !== "undefined" ? localStorage.getItem("theme") : null;
			let pab = savedTheme;
			if (!pab) {
				pab = config.defaultTheme || defaultConfig.defaultTheme;
				try {
					localStorage.setItem("theme", pab);
				} catch {
					// ignore
				}
			}
			const colors = parsePABToTheme(pab);
			for (const [key, value] of Object.entries(colors)) {
				document.body.style.setProperty(`--color-${key}`, value);
			}
			store.dispatch({ type: ActionType.setTheme, payload: colors });
		}
		for (const key of UI_CONFIG_KEYS) {
			try {
				storeUIConfig(key, config);
			} catch {
				// localStorage unavailable
			}
		}
	}

	async reloadFromRepository(): Promise<void> {
		const snapshot = await this.loadSnapshot();
		if (!snapshot) {
			return;
		}
		await this.hydrateFromSnapshot(snapshot);
		const revision = await repository.getMeta<number>(META_REVISION);
		if (typeof revision === "number") {
			this.baseRevision = revision;
		}
		const dirty = await repository.getMeta<boolean>(META_DIRTY);
		this.dirty = Boolean(dirty);
		this.emitStatus();
	}

	// ---------------------------------------------------------------- auth

	async onAuthenticated(token: string): Promise<void> {
		this.token = token;
		await repository.setMeta(META_TOKEN, token);
		this.lastError = null;
		this.emitStatus();
	}

	async logout(): Promise<void> {
		this.token = null;
		await repository.deleteMeta(META_TOKEN);
		this.emitStatus();
	}

	private handleAuthInvalid(): void {
		this.token = null;
		this.lastError = "auth";
		void repository.deleteMeta(META_TOKEN);
		this.store?.dispatch({ type: ActionType.authError });
		this.notify("错误", "身份验证失败，请重新登录。");
		this.emitStatus();
	}

	// ---------------------------------------------------------------- push

	async push(options: { explicit?: boolean; retry?: boolean } = {}): Promise<OperationResult> {
		if (!options.explicit && !this.autoSync) {
			return { ok: false, code: "AUTO_SYNC_OFF" };
		}
		if (this.inFlight) {
			return { ok: false, code: "BUSY" };
		}
		if (!this.token) {
			this.lastError = "auth";
			this.emitStatus();
			return { ok: false, code: "UNAUTHORIZED" };
		}
		if (this.pushTimer) {
			clearTimeout(this.pushTimer);
			this.pushTimer = null;
		}
		this.inFlight = true;
		this.syncing = true;
		this.emitStatus();

		try {
			const snapshot = await this.loadSnapshot();
			if (!snapshot) {
				return { ok: false, code: "NO_DATA" };
			}
			const result = await apiPutSync(this.token, {
				baseRevision: this.baseRevision,
				mode: "sync",
				snapshot,
			});
			if (result.ok) {
				await this.onPushSuccess(result.data);
				return { ok: true };
			}
			if (result.code === "CONFLICT") {
				return await this.handleConflict(snapshot);
			}
			if (result.code === "SCHEMA_MISMATCH") {
				await repository.addConflict(snapshot, "schema-mismatch");
				this.lastError = "SCHEMA_MISMATCH";
				this.notify("错误", "云端快照使用了不兼容的数据结构版本，本地数据已备份。");
				this.emitStatus();
				return { ok: false, code: "SCHEMA_MISMATCH" };
			}
			return this.handlePushFailure(result);
		} finally {
			this.inFlight = false;
			this.syncing = false;
			this.emitStatus();
		}
	}

	private handlePushFailure(error: ApiError): OperationResult {
		if (error.kind === "auth") {
			this.handleAuthInvalid();
			return { ok: false, code: error.code };
		}
		this.lastError = error.code;
		this.scheduleRetry();
		this.emitStatus();
		return { ok: false, code: error.code };
	}

	private async onPushSuccess(state: SyncState): Promise<void> {
		this.baseRevision = state.revision;
		this.dirty = false;
		this.retryAttempt = 0;
		this.lastError = null;
		this.lastSyncedAt = new Date().toISOString();
		await repository.setMeta(META_REVISION, state.revision);
		await repository.setMeta(META_DIRTY, false);
		await repository.setMeta(META_LAST_SYNCED, this.lastSyncedAt);

		// Hydrate this tab from the snapshot that was just accepted and tell
		// other tabs to reload (covers leader pushing a follower's edit).
		const snapshot = await this.loadSnapshot();
		if (snapshot) {
			await this.hydrateFromSnapshot(snapshot);
		}
		this.broadcast({ type: "repository-updated" });
		this.emitStatus();
	}

	private async handleConflict(localSnapshot: SyncSnapshot): Promise<OperationResult> {
		if (!this.token) {
			return { ok: false, code: "UNAUTHORIZED" };
		}
		const remoteResult = await apiFetchSync(this.token);
		if (!remoteResult.ok) {
			return this.handlePushFailure(remoteResult);
		}
		const remote = remoteResult.data;
		if (!remote) {
			// Cloud snapshot disappeared between requests; push as the first revision.
			const retry = await apiPutSync(this.token, {
				baseRevision: 0,
				mode: "sync",
				snapshot: localSnapshot,
			});
			if (retry.ok) {
				await this.onPushSuccess(retry.data);
				return { ok: true };
			}
			return this.handlePushFailure(retry);
		}

		const localTime = Date.parse(localSnapshot.updatedAt);
		const remoteTime = Date.parse(remote.updatedAt);

		if (localTime > remoteTime) {
			// Local wins: backup the losing cloud version, then overwrite history cleanly.
			await repository.addConflict(snapshotOf(remote), "conflict-remote-older");
			const retry = await apiPutSync(this.token, {
				baseRevision: remote.revision,
				mode: "sync",
				snapshot: localSnapshot,
			});
			if (retry.ok) {
				await this.onPushSuccess(retry.data);
				this.notify("同步", "检测到同步冲突：已保留较新的本地版本，云端旧版本已保存到冲突备份。");
				return { ok: true };
			}
			return this.handlePushFailure(retry);
		}

		// Remote wins: backup local, apply remote.
		await repository.addConflict(localSnapshot, "conflict-local-older");
		await this.applyRemote(remote);
		this.notify("同步", "检测到同步冲突：云端版本较新，已应用云端版本；本地版本已保存到冲突备份。");
		return { ok: true };
	}

	// ---------------------------------------------------------------- pull

	async pull(options: { explicit?: boolean } = {}): Promise<OperationResult> {
		if (!this.token) {
			return { ok: false, code: "UNAUTHORIZED" };
		}
		const remoteResult = await apiFetchSync(this.token);
		if (!remoteResult.ok) {
			if (remoteResult.kind === "auth") {
				this.handleAuthInvalid();
				return { ok: false, code: remoteResult.code };
			}
			this.lastError = remoteResult.code;
			this.emitStatus();
			return { ok: false, code: remoteResult.code };
		}
		const remote = remoteResult.data;
		const local = await this.loadSnapshot();

		if (!remote) {
			// No cloud snapshot yet: initialize from local data if there is any.
			if (local && (this.dirty || this.hasUserContent(local))) {
				if (this.baseRevision === 0) {
					const result = await this.push({ explicit: options.explicit });
					return result;
				}
			}
			this.lastError = null;
			this.emitStatus();
			return { ok: true };
		}

		if (!local) {
			await this.applyRemote(remote);
			this.notify("同步", "已从云端恢复最新数据。");
			return { ok: true };
		}

		if (this.dirty) {
			// Let the conflict protocol arbitrate using updatedAt (LWW).
			const result = await this.push({ explicit: options.explicit });
			return result;
		}

		if (remote.revision !== this.baseRevision || remote.updatedAt > local.updatedAt) {
			await this.applyRemote(remote);
			this.notify("同步", "已从云端恢复最新数据。");
		} else {
			this.lastError = null;
			this.emitStatus();
		}
		return { ok: true };
	}

	private hasUserContent(snapshot: SyncSnapshot): boolean {
		return (
			snapshot.data.apps.length > 0 ||
			snapshot.data.categories.length > 0 ||
			snapshot.data.themes.length > 0 ||
			snapshot.data.queries.length > 0
		);
	}

	private async applyRemote(state: SyncState, options: { notify?: string } = {}): Promise<void> {
		const snapshot = snapshotOf(state);
		await repository.saveSnapshot(snapshot);
		await repository.setMeta(META_REVISION, state.revision);
		await repository.setMeta(META_DIRTY, false);
		this.baseRevision = state.revision;
		this.dirty = false;
		this.lastError = null;
		this.lastSyncedAt = new Date().toISOString();
		await repository.setMeta(META_LAST_SYNCED, this.lastSyncedAt);
		await this.hydrateFromSnapshot(snapshot);
		this.broadcast({ type: "repository-updated" });
		this.emitStatus();
		if (options.notify) {
			this.notify("同步", options.notify);
		}
	}

	// ---------------------------------------------------------------- settings ops

	async setAutoSync(enabled: boolean): Promise<void> {
		this.autoSync = enabled;
		await repository.setMeta(META_AUTO_SYNC, enabled);
		this.emitStatus();
		if (enabled) {
			if (this.dirty) {
				this.schedulePush(100);
			} else {
				void this.pull();
			}
		} else if (this.pushTimer) {
			clearTimeout(this.pushTimer);
			this.pushTimer = null;
		}
	}

	async syncNow(): Promise<OperationResult> {
		const result = await this.push({ explicit: true });
		if (result.ok) {
			this.notify("成功", "已与云端完成同步。");
		} else if (result.code !== "BUSY") {
			this.notify("错误", `同步失败：${result.code ?? "未知错误"}`);
		}
		return result;
	}

	async restoreFromCloud(): Promise<OperationResult> {
		if (!this.token) {
			return { ok: false, code: "UNAUTHORIZED" };
		}
		const remoteResult = await apiFetchSync(this.token);
		if (!remoteResult.ok) {
			if (remoteResult.kind === "auth") {
				this.handleAuthInvalid();
			}
			return { ok: false, code: remoteResult.code };
		}
		if (!remoteResult.data) {
			return { ok: false, code: "NO_SNAPSHOT" };
		}
		const local = await this.loadSnapshot();
		if (local) {
			await repository.addConflict(local, "before-restore-cloud");
		}
		await this.applyRemote(remoteResult.data);
		this.notify("成功", "已从云端恢复数据，本地数据已提前备份。");
		return { ok: true };
	}

	async restorePrevious(): Promise<OperationResult> {
		if (!this.token) {
			return { ok: false, code: "UNAUTHORIZED" };
		}
		const prevResult = await apiFetchPrev(this.token);
		if (!prevResult.ok) {
			if (prevResult.kind === "auth") {
				this.handleAuthInvalid();
			}
			return { ok: false, code: prevResult.code };
		}
		const prev = prevResult.data;
		const current = await this.loadSnapshot();
		if (current) {
			await repository.addConflict(current, "before-restore-prev");
		}

		const restored: SyncSnapshot = {
			schemaVersion: prev.schemaVersion,
			updatedAt: new Date().toISOString(),
			data: prev.data,
		};
		await repository.saveSnapshot(restored);
		await repository.setMeta(META_DIRTY, true);
		this.dirty = true;
		await this.hydrateFromSnapshot(restored);
		this.broadcast({ type: "repository-updated" });
		this.emitStatus();

		const put = await apiPutSync(this.token, {
			baseRevision: this.baseRevision,
			mode: "overwrite",
			snapshot: restored,
		});
		if (put.ok) {
			await this.onPushSuccess(put.data);
			this.notify("成功", "已恢复上一版本。");
			return { ok: true };
		}
		if (put.kind === "auth") {
			this.handleAuthInvalid();
		}
		this.lastError = put.code;
		this.scheduleRetry();
		this.emitStatus();
		return { ok: false, code: put.code };
	}

	async uploadOverwrite(): Promise<OperationResult> {
		if (!this.token) {
			return { ok: false, code: "UNAUTHORIZED" };
		}
		const snapshot = await this.loadSnapshot();
		if (!snapshot) {
			return { ok: false, code: "NO_DATA" };
		}
		const result = await apiPutSync(this.token, {
			baseRevision: this.baseRevision,
			mode: "overwrite",
			snapshot,
		});
		if (result.ok) {
			await this.onPushSuccess(result.data);
			this.notify("成功", "已将本地数据上传到云端。");
			return { ok: true };
		}
		if (result.kind === "auth") {
			this.handleAuthInvalid();
		}
		this.notify("错误", `上传失败：${result.code}`);
		return { ok: false, code: result.code };
	}

	async checkPreviousExists(): Promise<boolean> {
		if (!this.token) {
			return false;
		}
		const result = await apiFetchPrev(this.token);
		return result.ok;
	}

	async exportBackupJSON(): Promise<string> {
		const snapshot = await this.loadSnapshot();
		const value = snapshot ?? {
			schemaVersion: SCHEMA_VERSION,
			updatedAt: new Date().toISOString(),
			data: {
				config: defaultConfig,
				apps: [],
				appGroups: [],
				categories: [],
				themes: [],
				queries: [],
			},
		};
		return JSON.stringify(value, null, 2);
	}

	async importBackupJSON(text: string): Promise<OperationResult & { migratedFrom?: number }> {
		let parsed: unknown;
		try {
			parsed = JSON.parse(text);
		} catch {
			return { ok: false, code: "INVALID_JSON" };
		}
		let migrated;
		try {
			migrated = migrateSnapshot(parsed);
		} catch (error) {
			return {
				ok: false,
				code: "MIGRATION_FAILED",
				message: error instanceof Error ? error.message : "迁移失败",
			};
		}
		const imported = normalizeSnapshot(migrated.snapshot);
		const current = await this.loadSnapshot();
		if (current) {
			await repository.addConflict(current, "before-import");
		}

		await repository.saveSnapshot(imported);
		await repository.setMeta(META_DIRTY, true);
		this.dirty = true;
		await this.hydrateFromSnapshot(imported);
		this.broadcast({ type: "repository-updated" });
		this.emitStatus();
		if (this.autoSync && this.token) {
			// Explicit user import: keep imported bytes untouched and push as
			// overwrite so an older backup still wins over the current cloud copy.
			void this.uploadOverwrite();
		}
		return { ok: true, migratedFrom: migrated.fromVersion };
	}

	async importDataText(
		text: string,
		mode: ImportMode,
	): Promise<OperationResult & { summary?: ImportSummary; migratedFrom?: number }> {
		const parsed = parseImportText(text);
		if (!parsed.ok) {
			return { ok: false, code: parsed.code, message: parsed.message };
		}
		if (parsed.kind === "snapshot") {
			return this.importBackupJSON(JSON.stringify(parsed.value));
		}
		const store = this.store;
		if (!store) {
			return { ok: false, code: "NOT_READY", message: "应用尚未初始化，请稍后重试。" };
		}
		if (mode === "replace") {
			const current = await this.loadSnapshot();
			if (current) {
				await repository.addConflict(current, "before-import");
			}
		}
		const state = store.getState();
		const result = applyImportBundle(
			parsed.bundle,
			{
				apps: state.apps.apps,
				appGroups: state.apps.groups,
				categories: state.bookmarks.categories,
			},
			mode,
		);
		store.dispatch({
			type: ActionType.importContent,
			payload: {
				apps: result.apps,
				appGroups: result.appGroups,
				categories: result.categories,
			},
		});
		return { ok: true, summary: result.summary };
	}
}

function snapshotOf(state: SyncState): SyncSnapshot {
	return {
		schemaVersion: state.schemaVersion,
		updatedAt: state.updatedAt,
		data: state.data,
	};
}

export const syncEngine = new SyncEngine();

export type { Bookmark, Query, Theme, WeatherSettings };
