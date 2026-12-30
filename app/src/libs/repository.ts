import { newId } from "./ids";
import type { SyncSnapshot } from "./snapshot";
import type { BackgroundAssetMeta } from "../backgrounds/contract";

const DB_NAME = "flame-db";
const DB_VERSION = 2;
const STORES = ["snapshot", "meta", "conflicts", "cache", "assets"] as const;
type StoreName = (typeof STORES)[number];

export interface ConflictRecord {
	id: string;
	createdAt: string;
	reason: string;
	snapshot: SyncSnapshot;
}

export interface CacheRecord<T = unknown> {
	key: string;
	data: T;
	fetchedAt: number;
}

export interface AssetRecord {
	id: string;
	blob: Blob;
	meta: BackgroundAssetMeta;
}

interface MetaRecord {
	key: string;
	value: unknown;
}

interface FallbackData {
	snapshot: Record<string, unknown>;
	meta: Record<string, unknown>;
	conflicts: Record<string, unknown>;
	cache: Record<string, unknown>;
	assets: Record<string, AssetRecord>;
}

const FALLBACK_PREFIX = "flame-fallback:";

function getFallbackStore(): FallbackData {
	const empty: FallbackData = { snapshot: {}, meta: {}, conflicts: {}, cache: {}, assets: {} };
	try {
		const raw = localStorage.getItem(`${FALLBACK_PREFIX}db`);
		if (!raw) {
			return empty;
		}
		const parsed = JSON.parse(raw) as Partial<FallbackData>;
		return { ...empty, ...parsed, assets: parsed.assets ?? {} };
	} catch {
		return empty;
	}
}

function setFallbackStore(data: FallbackData): void {
	try {
		localStorage.setItem(`${FALLBACK_PREFIX}db`, JSON.stringify(data));
	} catch {
		// localStorage unavailable (private mode / SSR): data stays in-memory only.
	}
}

function useFallback(): boolean {
	return typeof indexedDB === "undefined";
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
	if (!dbPromise) {
		dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open(DB_NAME, DB_VERSION);
			request.onupgradeneeded = () => {
				const db = request.result;
				if (!db.objectStoreNames.contains("snapshot")) {
					db.createObjectStore("snapshot");
				}
				if (!db.objectStoreNames.contains("meta")) {
					db.createObjectStore("meta", { keyPath: "key" });
				}
				if (!db.objectStoreNames.contains("conflicts")) {
					db.createObjectStore("conflicts", { keyPath: "id" });
				}
				if (!db.objectStoreNames.contains("cache")) {
					db.createObjectStore("cache", { keyPath: "key" });
				}
				if (!db.objectStoreNames.contains("assets")) {
					db.createObjectStore("assets", { keyPath: "id" });
				}
			};
			request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
			request.onsuccess = () => resolve(request.result);
		}).catch((error) => {
			dbPromise = null;
			throw error;
		});
	}
	return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
	});
}

function txDone(tx: IDBTransaction): Promise<void> {
	return new Promise<void>((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
		tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
	});
}

async function withStore<T>(
	storeName: StoreName,
	mode: IDBTransactionMode,
	fn: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
	const db = await openDb();
	const tx = db.transaction(storeName, mode);
	const done = txDone(tx);
	const store = tx.objectStore(storeName);
	const request = fn(store);
	const result = request ? await requestToPromise(request) : undefined;
	await done;
	return result;
}

export const repository = {
	async requestPersistence(): Promise<boolean> {
		try {
			if (typeof navigator !== "undefined" && navigator.storage?.persist) {
				return await navigator.storage.persist();
			}
		} catch {
			// ignore
		}
		return false;
	},

	async loadSnapshotRaw(): Promise<unknown | null> {
		if (useFallback()) {
			return getFallbackStore().snapshot.current ?? null;
		}
		const result = await withStore<unknown>("snapshot", "readonly", (s) => s.get("current"));
		return result ?? null;
	},

	async saveSnapshot(snapshot: SyncSnapshot): Promise<void> {
		if (useFallback()) {
			const data = getFallbackStore();
			data.snapshot.current = snapshot;
			setFallbackStore(data);
			return;
		}
		await withStore("snapshot", "readwrite", (s) => {
			s.put(snapshot, "current");
		});
	},

	async getMeta<T = unknown>(key: string): Promise<T | undefined> {
		if (useFallback()) {
			return getFallbackStore().meta[key] as T | undefined;
		}
		const record = await withStore<MetaRecord>("meta", "readonly", (s) => s.get(key));
		return record?.value as T | undefined;
	},

	async setMeta(key: string, value: unknown): Promise<void> {
		if (useFallback()) {
			const data = getFallbackStore();
			data.meta[key] = value;
			setFallbackStore(data);
			return;
		}
		await withStore("meta", "readwrite", (s) => {
			s.put({ key, value } satisfies MetaRecord);
		});
	},

	async deleteMeta(key: string): Promise<void> {
		if (useFallback()) {
			const data = getFallbackStore();
			delete data.meta[key];
			setFallbackStore(data);
			return;
		}
		await withStore("meta", "readwrite", (s) => {
			s.delete(key);
		});
	},

	async addConflict(snapshot: SyncSnapshot, reason: string): Promise<ConflictRecord> {
		const record: ConflictRecord = {
			id: newId(),
			createdAt: new Date().toISOString(),
			reason,
			snapshot,
		};
		if (useFallback()) {
			const data = getFallbackStore();
			data.conflicts[record.id] = record;
			setFallbackStore(data);
			return record;
		}
		await withStore("conflicts", "readwrite", (s) => {
			s.put(record);
		});
		return record;
	},

	async listConflicts(): Promise<Array<ConflictRecord>> {
		if (useFallback()) {
			return Object.values(getFallbackStore().conflicts) as Array<ConflictRecord>;
		}
		const result = await withStore<Array<ConflictRecord>>("conflicts", "readonly", (s) =>
			s.getAll(),
		);
		return (result ?? []).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
	},

	async getConflict(id: string): Promise<ConflictRecord | undefined> {
		if (useFallback()) {
			return getFallbackStore().conflicts[id] as ConflictRecord | undefined;
		}
		return withStore<ConflictRecord>("conflicts", "readonly", (s) => s.get(id));
	},

	async deleteConflict(id: string): Promise<void> {
		if (useFallback()) {
			const data = getFallbackStore();
			delete data.conflicts[id];
			setFallbackStore(data);
			return;
		}
		await withStore("conflicts", "readwrite", (s) => {
			s.delete(id);
		});
	},

	async getCache<T = unknown>(key: string): Promise<CacheRecord<T> | null> {
		if (useFallback()) {
			return (getFallbackStore().cache[key] as CacheRecord<T> | undefined) ?? null;
		}
		const record = await withStore<CacheRecord<T>>("cache", "readonly", (s) => s.get(key));
		return record ?? null;
	},

	async setCache<T = unknown>(key: string, data: T, fetchedAt: number): Promise<void> {
		const record: CacheRecord<T> = { key, data, fetchedAt };
		if (useFallback()) {
			const store = getFallbackStore();
			store.cache[key] = record;
			setFallbackStore(store);
			return;
		}
		await withStore("cache", "readwrite", (s) => {
			s.put(record);
		});
	},

	async deleteCache(key: string): Promise<void> {
		if (useFallback()) {
			const store = getFallbackStore();
			delete store.cache[key];
			setFallbackStore(store);
			return;
		}
		await withStore("cache", "readwrite", (s) => {
			s.delete(key);
		});
	},

	async getAsset(id: string): Promise<AssetRecord | undefined> {
		if (useFallback()) {
			return getFallbackStore().assets[id];
		}
		return withStore<AssetRecord>("assets", "readonly", (s) => s.get(id));
	},

	async putAsset(record: AssetRecord): Promise<void> {
		if (useFallback()) {
			const store = getFallbackStore();
			store.assets[record.id] = record;
			setFallbackStore(store);
			return;
		}
		await withStore("assets", "readwrite", (s) => {
			s.put(record);
		});
	},

	async deleteAsset(id: string): Promise<void> {
		if (useFallback()) {
			const store = getFallbackStore();
			delete store.assets[id];
			setFallbackStore(store);
			return;
		}
		await withStore("assets", "readwrite", (s) => {
			s.delete(id);
		});
	},

	async listAssets(): Promise<Array<AssetRecord>> {
		if (useFallback()) {
			return Object.values(getFallbackStore().assets);
		}
		const result = await withStore<Array<AssetRecord>>("assets", "readonly", (s) => s.getAll());
		return result ?? [];
	},
};

export type { SyncSnapshot };
