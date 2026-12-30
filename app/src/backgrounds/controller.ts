import type {
	BackgroundConfig,
	BackgroundController,
	BackgroundGlobalPatch,
	BackgroundRuntimeState,
	BackgroundSettingField,
	BackgroundState,
} from "./contract";
import { backgroundAssets } from "./assets";
import {
	coerceProviderConfig,
	createDefaultBackgroundConfig,
	createDefaultProviderConfig,
	isPlainRecord,
	normalizeBackgroundConfig,
	normalizeOverlay,
	validateProviderConfig,
} from "./config";
import { getBackgroundProvider, listBackgroundProviders } from "./registry";

export interface BackgroundHostBridge {
	persist(config: BackgroundConfig): void | Promise<void>;
	reload(): void;
	emit(name: string, detail?: unknown): void;
}

class Controller implements BackgroundController {
	private config: BackgroundConfig = createDefaultBackgroundConfig();
	private runtime: BackgroundRuntimeState = { status: "disabled" };
	private snapshot: BackgroundState = {
		config: this.config,
		providers: listBackgroundProviders(),
		runtime: this.runtime,
	};
	private listeners = new Set<(state: BackgroundState) => void>();
	private bridge: BackgroundHostBridge | null = null;
	private queue: Promise<unknown> = Promise.resolve();

	readonly assets = backgroundAssets;

	getState(): BackgroundState {
		return this.snapshot;
	}

	listProviders() {
		return listBackgroundProviders();
	}

	getProviderSchema(providerId: string): ReadonlyArray<BackgroundSettingField> | null {
		return getBackgroundProvider(providerId)?.settings ?? null;
	}

	subscribe(listener: (state: BackgroundState) => void): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	attachBridge(bridge: BackgroundHostBridge): () => void {
		this.bridge = bridge;
		return () => {
			if (this.bridge === bridge) {
				this.bridge = null;
			}
		};
	}

	syncFromStore(raw: BackgroundConfig): void {
		const normalized = normalizeBackgroundConfig(raw);
		if (JSON.stringify(normalized) === JSON.stringify(this.config)) {
			return;
		}
		this.config = normalized;
		this.refresh();
	}

	setRuntime(runtime: BackgroundRuntimeState): void {
		if (
			runtime.status === this.runtime.status &&
			("providerId" in runtime ? runtime.providerId : "") ===
				("providerId" in this.runtime ? this.runtime.providerId : "") &&
			("message" in runtime ? runtime.message : "") ===
				("message" in this.runtime ? this.runtime.message : "") &&
			JSON.stringify("runtime" in runtime ? runtime.runtime : null) ===
				JSON.stringify("runtime" in this.runtime ? this.runtime.runtime : null)
		) {
			return;
		}
		this.runtime = runtime;
		this.refresh();
	}

	updateConfig(providerId: string, patch: Record<string, unknown>): Promise<void> {
		return this.enqueue(async () => {
			if (!isPlainRecord(patch)) {
				throw new Error("配置必须是对象");
			}
			const provider = getBackgroundProvider(providerId);
			if (!provider) {
				throw new Error(`未注册的背景类型：${providerId}`);
			}
			const current = coerceProviderConfig(provider, this.config.providers[providerId]);
			const result = validateProviderConfig(
				provider,
				{ ...current, ...patch },
				{ rejectUnknown: true },
			);
			if (!result.ok) {
				throw new Error(result.error);
			}
			if (JSON.stringify(result.config) === JSON.stringify(current)) {
				return;
			}
			const next = normalizeBackgroundConfig({
				...this.config,
				providers: { ...this.config.providers, [providerId]: result.config },
			});
			await this.commit(next);
		});
	}

	updateGlobalConfig(patch: BackgroundGlobalPatch): Promise<void> {
		return this.enqueue(async () => {
			const nextInput: BackgroundConfig = {
				...this.config,
				providers: { ...this.config.providers },
			};
			if (patch.enabled !== undefined) {
				if (typeof patch.enabled !== "boolean") {
					throw new Error("启用状态必须是布尔值");
				}
				nextInput.enabled = patch.enabled;
			}
			if (patch.providerId !== undefined) {
				const provider = getBackgroundProvider(patch.providerId);
				if (!provider) {
					throw new Error(`未注册的背景类型：${patch.providerId}`);
				}
				nextInput.providerId = patch.providerId;
				if (!nextInput.providers[patch.providerId]) {
					nextInput.providers[patch.providerId] = createDefaultProviderConfig(provider);
				}
			}
			if (patch.overlay !== undefined) {
				nextInput.overlay = normalizeOverlay({ ...this.config.overlay, ...patch.overlay });
			}
			const next = normalizeBackgroundConfig(nextInput);
			if (JSON.stringify(next) === JSON.stringify(this.config)) {
				return;
			}
			await this.commit(next);
		});
	}

	setEnabled(enabled: boolean): Promise<void> {
		return this.updateGlobalConfig({ enabled });
	}

	setProvider(providerId: string, options?: { config?: Record<string, unknown> }): Promise<void> {
		return this.enqueue(async () => {
			const provider = getBackgroundProvider(providerId);
			if (!provider) {
				throw new Error(`未注册的背景类型：${providerId}`);
			}
			let bucket = coerceProviderConfig(provider, this.config.providers[providerId]);
			if (options?.config) {
				const result = validateProviderConfig(
					provider,
					{ ...bucket, ...options.config },
					{ rejectUnknown: true },
				);
				if (!result.ok) {
					throw new Error(result.error);
				}
				bucket = result.config;
			}
			const next = normalizeBackgroundConfig({
				...this.config,
				providerId,
				providers: { ...this.config.providers, [providerId]: bucket },
			});
			if (JSON.stringify(next) === JSON.stringify(this.config)) {
				return;
			}
			await this.commit(next);
		});
	}

	reload(): Promise<void> {
		this.bridge?.reload();
		return Promise.resolve();
	}

	emit(name: string, detail?: unknown): void {
		this.bridge?.emit(name, detail);
	}

	private enqueue<T>(task: () => Promise<T>): Promise<T> {
		const run = this.queue.then(task, task);
		this.queue = run.then(
			() => undefined,
			() => undefined,
		);
		return run;
	}

	private async commit(next: BackgroundConfig): Promise<void> {
		this.config = next;
		this.refresh();
		await this.bridge?.persist(next);
	}

	private refresh(): void {
		this.snapshot = {
			config: this.config,
			providers: listBackgroundProviders(),
			runtime: this.runtime,
		};
		for (const listener of [...this.listeners]) {
			try {
				listener(this.snapshot);
			} catch (error) {
				console.error("background state listener failed", error);
			}
		}
	}
}

export const backgroundController = new Controller();
