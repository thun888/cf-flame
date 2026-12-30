import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import type { State } from "../store/reducers";
import { useDispatch } from "../store/hooks";
import { updateConfig as updateConfigAction } from "../store/action-creators/config";
import { repository } from "../libs/repository";
import { weatherService } from "../libs/weatherService";
import { syncEngine } from "../libs/syncEngine";
import { parseThemeToPAB } from "../utility/parseTheme";
import type {
	BackgroundConfig,
	BackgroundInstance,
	BackgroundMountContext,
	BackgroundRouteInfo,
	BackgroundStorageApi,
	BackgroundTheme,
	BackgroundViewport,
	BackgroundWeatherSnapshot,
} from "./contract";
import { backgroundAssets } from "./assets";
import { coerceProviderConfig, normalizeBackgroundConfig, normalizeOverlay } from "./config";
import { backgroundController } from "./controller";
import { BackgroundEventHub } from "./events";
import { getBackgroundProvider } from "./registry";
import "./background.css";

const DEFAULT_THEME_COLORS = {
	background: "#242b33",
	primary: "#effbff",
	accent: "#6ee2ff",
};

function readViewport(): BackgroundViewport {
	if (typeof window === "undefined") {
		return { width: 1280, height: 720, dpr: 1 };
	}
	return {
		width: window.innerWidth,
		height: window.innerHeight,
		dpr: window.devicePixelRatio || 1,
	};
}

function readHidden(): boolean {
	return typeof document !== "undefined" && document.hidden;
}

function readReducedMotion(): boolean {
	if (typeof window === "undefined" || !window.matchMedia) {
		return false;
	}
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function buildTheme(activeTheme: State["theme"]["activeTheme"]): BackgroundTheme {
	const colors = activeTheme?.colors ?? DEFAULT_THEME_COLORS;
	let pab = parseThemeToPAB(colors);
	try {
		pab = localStorage.getItem("theme") || pab;
	} catch {
		// storage unavailable
	}
	return {
		name: activeTheme?.name || "main",
		colors: {
			background: colors.background || DEFAULT_THEME_COLORS.background,
			primary: colors.primary || DEFAULT_THEME_COLORS.primary,
			accent: colors.accent || DEFAULT_THEME_COLORS.accent,
		},
		pab,
	};
}

function snapshotWeather(snapshot: BackgroundWeatherSnapshot | null): string {
	if (!snapshot) {
		return "null";
	}
	return `${snapshot.fetchedAt}:${snapshot.stale}:${snapshot.weather.updatedAt}:${snapshot.unit}`;
}

export const BackgroundHost = (): JSX.Element => {
	const backgroundRaw = useSelector((state: State) => state.config.config.background);
	const activeTheme = useSelector((state: State) => state.theme.activeTheme);
	const weatherConfig = useSelector((state: State) => state.config.config.weather);
	const location = useLocation();
	const dispatch = useDispatch();
	const [reloadKey, setReloadKey] = useState(0);
	const [, setControllerVersion] = useState(0);

	const config = useMemo(() => normalizeBackgroundConfig(backgroundRaw), [backgroundRaw]);
	const configRef = useRef<BackgroundConfig>(config);
	configRef.current = config;

	const layerRef = useRef<HTMLDivElement>(null);
	const containerRef = useRef<HTMLDivElement>(null);
	const instanceRef = useRef<BackgroundInstance | null>(null);
	const mountTokenRef = useRef(0);
	const abortRef = useRef<AbortController | null>(null);
	const hubRef = useRef<BackgroundEventHub | null>(null);
	const providerConfigRef = useRef<Record<string, unknown>>({});

	const themeListenersRef = useRef(new Set<(theme: BackgroundTheme) => void>());
	const routeListenersRef = useRef(new Set<(route: BackgroundRouteInfo) => void>());
	const routeRef = useRef<BackgroundRouteInfo>({
		pathname: location.pathname,
		search: location.search,
		hash: location.hash,
	});
	const themeRef = useRef<BackgroundTheme>(buildTheme(activeTheme));
	const visibilityRef = useRef(readHidden());
	const reducedMotionRef = useRef(readReducedMotion());
	const viewportRef = useRef(readViewport());
	const weatherSignatureRef = useRef(snapshotWeather(weatherService.getSnapshot()));

	const syncRuntimeFromInstance = useCallback((providerId: string) => {
		const runtime = instanceRef.current?.getStatus?.();
		backgroundController.setRuntime({
			status: "ready",
			providerId,
			runtime,
		});
	}, []);

	const storageApi = useMemo<BackgroundStorageApi>(
		() => ({
			async get<T = unknown>(key: string): Promise<T | undefined> {
				const providerId = backgroundController.getState().config.providerId;
				const record = await repository.getCache<T>(`bg:${providerId}:${key}`);
				return record?.data;
			},
			async set<T = unknown>(key: string, value: T): Promise<void> {
				const providerId = backgroundController.getState().config.providerId;
				await repository.setCache(`bg:${providerId}:${key}`, value, Date.now());
			},
			async remove(key: string): Promise<void> {
				const providerId = backgroundController.getState().config.providerId;
				await repository.deleteCache(`bg:${providerId}:${key}`);
			},
		}),
		[],
	);

	useEffect(() => {
		const unsubscribe = backgroundController.subscribe(() => {
			setControllerVersion((value) => value + 1);
		});
		const detach = backgroundController.attachBridge({
			persist: (next) => {
				dispatch(
					updateConfigAction({ background: next } as never, {
						silent: true,
					}),
				);
			},
			reload: () => {
				setReloadKey((value) => value + 1);
			},
			emit: (name, detail) => {
				hubRef.current?.emit("app-event", { name, detail });
			},
		});
		return () => {
			detach();
			unsubscribe();
		};
	}, [dispatch]);

	useEffect(() => {
		backgroundController.syncFromStore(config);
	}, [config]);

	useEffect(() => {
		const root = layerRef.current;
		if (!root) {
			return;
		}
		root.style.setProperty("--flame-bg-dim", String(config.overlay.dim));
		root.style.setProperty("--flame-bg-blur", `${config.overlay.blur}px`);
		root.style.setProperty("--flame-bg-saturate", `${config.overlay.saturate}%`);
		const state = backgroundController.getState().runtime;
		root.dataset.status = state.status;
		if (config.enabled) {
			document.documentElement.setAttribute("data-flame-background", "active");
		} else {
			document.documentElement.removeAttribute("data-flame-background");
		}
	}, [config.enabled, config.overlay.dim, config.overlay.blur, config.overlay.saturate]);

	useEffect(() => {
		return () => {
			document.documentElement.removeAttribute("data-flame-background");
		};
	}, []);

	useEffect(() => {
		const root = layerRef.current;
		if (root) {
			root.dataset.status = backgroundController.getState().runtime.status;
		}
	});

	useEffect(() => {
		weatherService.configure(weatherConfig);
		if (config.enabled) {
			const provider = getBackgroundProvider(config.providerId);
			if (provider?.meta.capabilities?.requiresWeather) {
				void weatherService.refresh();
			}
		}
	}, [weatherConfig, config.enabled, config.providerId]);

	useEffect(() => {
		const theme = buildTheme(activeTheme);
		if (
			theme.name === themeRef.current.name &&
			theme.pab === themeRef.current.pab &&
			theme.colors.background === themeRef.current.colors.background &&
			theme.colors.primary === themeRef.current.colors.primary &&
			theme.colors.accent === themeRef.current.colors.accent
		) {
			return;
		}
		themeRef.current = theme;
		for (const listener of [...themeListenersRef.current]) {
			listener(theme);
		}
		hubRef.current?.emit("theme-change", theme);
	}, [activeTheme]);

	useEffect(() => {
		const next: BackgroundRouteInfo = {
			pathname: location.pathname,
			search: location.search,
			hash: location.hash,
		};
		if (
			next.pathname === routeRef.current.pathname &&
			next.search === routeRef.current.search &&
			next.hash === routeRef.current.hash
		) {
			return;
		}
		routeRef.current = next;
		for (const listener of [...routeListenersRef.current]) {
			listener(next);
		}
		hubRef.current?.emit("route-change", next);
	}, [location.pathname, location.search, location.hash]);

	useEffect(() => {
		const offWeather = weatherService.subscribe((snapshot) => {
			const signature = snapshotWeather(snapshot);
			if (signature === weatherSignatureRef.current) {
				return;
			}
			weatherSignatureRef.current = signature;
			hubRef.current?.emit("weather-update", snapshot);
		});
		let offSync: (() => void) | null = null;
		if (typeof syncEngine?.subscribe === "function") {
			offSync = syncEngine.subscribe((status) => {
				hubRef.current?.emit("sync-status-change", {
					online: status.online,
					syncing: status.syncing,
					revision: status.revision,
					dirty: status.dirty,
				});
			});
		}

		const onVisibility = () => {
			const hidden = readHidden();
			visibilityRef.current = hidden;
			hubRef.current?.emit("visibility-change", { hidden });
		};
		const onOnline = () => {
			hubRef.current?.emit("online-change", { online: navigator.onLine });
		};
		let frame = 0;
		const onResize = () => {
			if (frame) {
				return;
			}
			frame = window.requestAnimationFrame(() => {
				frame = 0;
				viewportRef.current = readViewport();
				hubRef.current?.emit("viewport-change", viewportRef.current);
			});
		};
		const media =
			typeof window.matchMedia === "function"
				? window.matchMedia("(prefers-reduced-motion: reduce)")
				: null;
		const onMotion = () => {
			reducedMotionRef.current = readReducedMotion();
			hubRef.current?.emit("reduced-motion-change", {
				reduced: reducedMotionRef.current,
			});
		};
		document.addEventListener("visibilitychange", onVisibility);
		window.addEventListener("online", onOnline);
		window.addEventListener("offline", onOnline);
		window.addEventListener("resize", onResize);
		media?.addEventListener?.("change", onMotion);

		return () => {
			offWeather();
			offSync?.();
			document.removeEventListener("visibilitychange", onVisibility);
			window.removeEventListener("online", onOnline);
			window.removeEventListener("offline", onOnline);
			window.removeEventListener("resize", onResize);
			media?.removeEventListener?.("change", onMotion);
			if (frame) {
				window.cancelAnimationFrame(frame);
			}
		};
	}, []);

	useEffect(() => {
		const container = containerRef.current;
		const token = ++mountTokenRef.current;
		abortRef.current?.abort();
		abortRef.current = null;
		hubRef.current?.clear();
		hubRef.current = null;
		const previous = instanceRef.current;
		instanceRef.current = null;
		if (previous) {
			try {
				previous.destroy();
			} catch (error) {
				console.error("failed to destroy background provider", error);
			}
		}
		container?.replaceChildren();

		if (!container || !config.enabled) {
			backgroundController.setRuntime({ status: "disabled" });
			return;
		}

		const provider = getBackgroundProvider(config.providerId);
		if (!provider) {
			backgroundController.setRuntime({
				status: "error",
				providerId: config.providerId,
				message: `未注册的背景类型：${config.providerId}`,
			});
			return;
		}

		const hub = new BackgroundEventHub();
		hubRef.current = hub;
		const abort = new AbortController();
		abortRef.current = abort;

		const currentConfig = configRef.current;
		const initialProviderConfig = coerceProviderConfig(
			provider,
			currentConfig.providers[provider.meta.id],
		);
		providerConfigRef.current = initialProviderConfig;

		backgroundController.setRuntime({ status: "loading", providerId: provider.meta.id });

		const context: BackgroundMountContext = {
			providerId: provider.meta.id,
			container,
			config: initialProviderConfig,
			assets: backgroundAssets,
			weather: {
				getSnapshot: () => weatherService.getSnapshot(),
				refresh: () => weatherService.refresh(),
				subscribe: (listener) => weatherService.subscribe(listener),
			},
			theme: {
				get: () => themeRef.current,
				subscribe: (listener) => {
					themeListenersRef.current.add(listener);
					return () => {
						themeListenersRef.current.delete(listener);
					};
				},
			},
			route: {
				get: () => routeRef.current,
				subscribe: (listener) => {
					routeListenersRef.current.add(listener);
					return () => {
						routeListenersRef.current.delete(listener);
					};
				},
			},
			events: hub,
			configApi: {
				get: () => providerConfigRef.current,
				update: (patch) => backgroundController.updateConfig(provider.meta.id, patch),
			},
			storage: storageApi,
			viewport: viewportRef.current,
			reducedMotion: reducedMotionRef.current,
			visibility: { hidden: visibilityRef.current },
			signal: abort.signal,
			reportError: (message, error) => {
				console.warn("[background]", message, error ?? "");
				if (instanceRef.current) {
					syncRuntimeFromInstance(provider.meta.id);
				}
			},
		};

		const start = async () => {
			try {
				const instance = await provider.mount(context);
				if (token !== mountTokenRef.current || abort.signal.aborted) {
					instance.destroy();
					return;
				}
				instanceRef.current = instance;
				const latestConfig = coerceProviderConfig(
					provider,
					configRef.current.providers[provider.meta.id],
				);
				if (JSON.stringify(latestConfig) !== JSON.stringify(initialProviderConfig)) {
					providerConfigRef.current = latestConfig;
					await instance.update?.(latestConfig, initialProviderConfig);
				}
				if (token !== mountTokenRef.current) {
					return;
				}
				const status = instance.getStatus?.();
				backgroundController.setRuntime({
					status: "ready",
					providerId: provider.meta.id,
					runtime: status,
				});
			} catch (error) {
				if (token !== mountTokenRef.current) {
					return;
				}
				console.error("background provider mount failed", error);
				backgroundController.setRuntime({
					status: "error",
					providerId: provider.meta.id,
					message: error instanceof Error ? error.message : "背景加载失败",
				});
			}
		};
		void start();
		const statusTimer = window.setInterval(() => {
			if (instanceRef.current) {
				syncRuntimeFromInstance(provider.meta.id);
			}
		}, 1000);

		return () => {
			window.clearInterval(statusTimer);
			abort.abort();
			hub.clear();
			if (hubRef.current === hub) {
				hubRef.current = null;
			}
			const current = instanceRef.current;
			instanceRef.current = null;
			if (current) {
				try {
					current.destroy();
				} catch (error) {
					console.error("failed to destroy background provider", error);
				}
			}
			container.replaceChildren();
		};
	}, [config.enabled, config.providerId, reloadKey, syncRuntimeFromInstance]);

	useEffect(() => {
		const provider = getBackgroundProvider(config.providerId);
		if (!provider) {
			return;
		}
		const nextConfig = coerceProviderConfig(provider, config.providers[provider.meta.id]);
		const previousConfig = providerConfigRef.current;
		if (JSON.stringify(nextConfig) === JSON.stringify(previousConfig)) {
			return;
		}
		providerConfigRef.current = nextConfig;
		const instance = instanceRef.current;
		if (!instance?.update) {
			return;
		}
		const reportUpdate = (result: unknown) => {
			if (result && typeof (result as Promise<void>).then === "function") {
				(result as Promise<void>)
					.then(() => syncRuntimeFromInstance(provider.meta.id))
					.catch((error) => {
						console.warn("[background] provider update failed", error);
						syncRuntimeFromInstance(provider.meta.id);
					});
			} else {
				syncRuntimeFromInstance(provider.meta.id);
			}
		};
		try {
			reportUpdate(instance.update(nextConfig, previousConfig));
		} catch (error) {
			console.warn("[background] provider update failed", error);
			syncRuntimeFromInstance(provider.meta.id);
		}
	}, [config.enabled, config.providerId, config.providers, syncRuntimeFromInstance]);

	return (
		<div id="flame-background" ref={layerRef} aria-hidden="true">
			<div ref={containerRef} className="flame-bg-provider" />
			<div className="flame-bg-overlay" />
		</div>
	);
};
