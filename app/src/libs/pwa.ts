interface BeforeInstallPromptEvent extends Event {
	prompt(): Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type ServiceWorkerStatus = "disabled" | "unsupported" | "registering" | "ready" | "failed";

export interface PwaState {
	canInstall: boolean;
	isStandalone: boolean;
	installed: boolean;
	swStatus: ServiceWorkerStatus;
}

let state: PwaState = {
	canInstall: false,
	isStandalone: false,
	installed: false,
	swStatus: "disabled",
};
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let initialized = false;
let updateNotified = false;
let swRegistration: ServiceWorkerRegistration | null = null;
const listeners = new Set<() => void>();

function setState(patch: Partial<PwaState>): void {
	const next = { ...state, ...patch };
	if (
		next.canInstall === state.canInstall &&
		next.isStandalone === state.isStandalone &&
		next.installed === state.installed &&
		next.swStatus === state.swStatus
	) {
		return;
	}
	state = next;
	for (const listener of [...listeners]) {
		try {
			listener();
		} catch (error) {
			console.error("pwa state listener failed", error);
		}
	}
}

export function getPwaState(): PwaState {
	return state;
}

export function subscribePwaState(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

function readStandalone(): boolean {
	if (typeof window === "undefined") {
		return false;
	}
	const matched =
		typeof window.matchMedia === "function" &&
		window.matchMedia("(display-mode: standalone)").matches;
	const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
	return Boolean(matched || iosStandalone || state.installed);
}

export function initPWA(options: { onUpdateAvailable?: () => void } = {}): void {
	if (typeof window === "undefined" || initialized) {
		return;
	}
	initialized = true;
	setState({ isStandalone: readStandalone() });

	window.addEventListener("beforeinstallprompt", (event) => {
		event.preventDefault();
		deferredPrompt = event as BeforeInstallPromptEvent;
		setState({ canInstall: true });
	});
	window.addEventListener("appinstalled", () => {
		deferredPrompt = null;
		setState({ canInstall: false, installed: true, isStandalone: true });
	});
	const media =
		typeof window.matchMedia === "function"
			? window.matchMedia("(display-mode: standalone)")
			: null;
	media?.addEventListener?.("change", () => setState({ isStandalone: readStandalone() }));

	if (!("serviceWorker" in navigator)) {
		setState({ swStatus: "unsupported" });
		return;
	}
	if (!import.meta.env.PROD) {
		setState({ swStatus: "disabled" });
		return;
	}

	const hadController = Boolean(navigator.serviceWorker.controller);
	setState({ swStatus: "registering" });

	navigator.serviceWorker.addEventListener("controllerchange", () => {
		if (!hadController || updateNotified) {
			return;
		}
		updateNotified = true;
		options.onUpdateAvailable?.();
	});

	const register = async () => {
		try {
			swRegistration = await navigator.serviceWorker.register("/sw.js", {
				scope: "/",
				updateViaCache: "none",
			});
			void navigator.serviceWorker.ready.then(() => {
				setState({ swStatus: "ready" });
			});
		} catch (error) {
			console.warn("service worker registration failed", error);
			setState({ swStatus: "failed" });
		}
	};

	if (document.readyState === "complete") {
		void register();
	} else {
		window.addEventListener("load", () => void register(), { once: true });
	}

	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "visible" && swRegistration) {
			void swRegistration.update().catch(() => undefined);
		}
	});
}

export async function promptPwaInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
	const promptEvent = deferredPrompt;
	if (!promptEvent) {
		return "unavailable";
	}
	deferredPrompt = null;
	setState({ canInstall: false });
	try {
		await promptEvent.prompt();
		const choice = await promptEvent.userChoice;
		return choice.outcome;
	} catch {
		return "dismissed";
	}
}
