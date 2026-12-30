import type { BackgroundInstance, BackgroundMountContext } from "../../contract";
import { defineBackgroundProvider } from "../../contract";
import { appendLayer, applyMediaStyle } from "../media";

function shuffled(items: Array<string>): Array<string> {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i -= 1) {
		const j = Math.floor(Math.random() * (i + 1));
		[result[i], result[j]] = [result[j], result[i]];
	}
	return result;
}

function mountWallpaper(ctx: BackgroundMountContext): BackgroundInstance {
	let config = ctx.config;
	let disposed = false;
	let hidden = ctx.visibility.hidden;
	let reducedMotion = ctx.reducedMotion;
	let order: Array<string> = [];
	let cursor = 0;
	let timer: number | null = null;
	let deadline = 0;
	let remaining = 0;
	let showToken = 0;
	let currentShownRef = "";
	let lastError: string | null = null;
	let switching = false;

	const root = document.createElement("div");
	root.style.position = "absolute";
	root.style.inset = "0";
	root.style.overflow = "hidden";

	const makeLayer = () => {
		const img = document.createElement("img");
		img.alt = "";
		img.draggable = false;
		img.decoding = "async";
		img.style.opacity = "0";
		img.style.pointerEvents = "none";
		img.style.userSelect = "none";
		applyLayerStyle(img);
		appendLayer(root, img);
		return img;
	};

	const layerA = makeLayer();
	const layerB = makeLayer();
	let activeLayer = layerA;
	let nextLayer = layerB;
	const animations = new Map<HTMLImageElement, Animation>();

	ctx.container.append(root);

	function applyLayerStyle(img: HTMLImageElement) {
		applyMediaStyle(img, config.fit);
		img.style.transition =
			!reducedMotion && config.transition === "fade" ? "opacity 800ms ease" : "none";
	}

	function cancelKenBurns(layer: HTMLImageElement) {
		const animation = animations.get(layer);
		if (animation) {
			animation.cancel();
			animations.delete(layer);
		}
		layer.style.transform = "";
	}

	function startKenBurns(layer: HTMLImageElement) {
		cancelKenBurns(layer);
		if (
			config.kenBurns !== true ||
			reducedMotion ||
			hidden ||
			disposed ||
			!layer.src ||
			layer.style.opacity === "0"
		) {
			return;
		}
		const intensity = 0.05;
		const animation = layer.animate(
			[
				{ transform: "scale(1) translate3d(0, 0, 0)" },
				{ transform: `scale(${1 + intensity}) translate3d(1.2%, -1.2%, 0)` },
			],
			{
				duration: 24_000,
				iterations: Infinity,
				direction: "alternate",
				easing: "ease-in-out",
				fill: "both",
			},
		);
		animations.set(layer, animation);
	}

	const intervalMs = () => {
		const seconds = Number(config.intervalSec);
		return Math.min(3600, Math.max(10, Number.isFinite(seconds) ? seconds : 60)) * 1000;
	};

	const clearTimer = () => {
		if (timer !== null) {
			window.clearTimeout(timer);
			timer = null;
		}
	};

	const pauseTimer = () => {
		if (timer !== null) {
			window.clearTimeout(timer);
			timer = null;
			remaining = Math.max(0, deadline - Date.now());
		}
	};

	const schedule = (delay: number) => {
		clearTimer();
		if (disposed || hidden || reducedMotion || order.length <= 1 || switching) {
			return;
		}
		const wait = Math.max(0, delay);
		remaining = wait;
		deadline = Date.now() + wait;
		timer = window.setTimeout(() => {
			timer = null;
			remaining = intervalMs();
			void advance(cursor + 1);
		}, wait);
	};

	const resumeTimer = () => {
		if (disposed || hidden || reducedMotion || order.length <= 1 || switching || timer !== null) {
			return;
		}
		schedule(remaining > 0 ? remaining : intervalMs());
	};

	const loadInto = (layer: HTMLImageElement, url: string) =>
		new Promise<boolean>((resolve) => {
			let settled = false;
			const finish = (ok: boolean) => {
				if (settled) {
					return;
				}
				settled = true;
				layer.onload = null;
				layer.onerror = null;
				resolve(ok);
			};
			layer.onload = () => finish(true);
			layer.onerror = () => finish(layer.complete && layer.naturalWidth > 0);
			layer.src = url;
			if (layer.complete && layer.naturalWidth > 0) {
				finish(true);
			}
		});

	const displayRef = async (ref: string, token: number): Promise<boolean> => {
		const resolved = await ctx.assets.resolve(ref);
		if (disposed || token !== showToken) {
			return false;
		}
		if (!resolved) {
			return false;
		}
		const target = nextLayer;
		cancelKenBurns(target);
		target.style.transition = "none";
		target.style.opacity = "0";
		const loaded = await loadInto(target, resolved.url);
		if (disposed || token !== showToken) {
			return false;
		}
		if (!loaded) {
			target.removeAttribute("src");
			return false;
		}
		applyLayerStyle(target);
		const fade = !reducedMotion && config.transition === "fade";
		target.style.transition = fade ? "opacity 800ms ease" : "none";
		const previous = activeLayer;
		target.style.opacity = "1";
		previous.style.transition = fade ? "opacity 800ms ease" : "none";
		previous.style.opacity = "0";
		cancelKenBurns(previous);
		activeLayer = target;
		nextLayer = previous;
		currentShownRef = ref;
		lastError = null;
		startKenBurns(activeLayer);
		return true;
	};

	const clearVisual = () => {
		showToken += 1;
		switching = false;
		clearTimer();
		cancelKenBurns(layerA);
		cancelKenBurns(layerB);
		layerA.style.transition = "none";
		layerB.style.transition = "none";
		layerA.style.opacity = "0";
		layerB.style.opacity = "0";
		layerA.removeAttribute("src");
		layerB.removeAttribute("src");
		activeLayer = layerA;
		nextLayer = layerB;
		currentShownRef = "";
	};

	const advance = async (startIndex: number) => {
		if (disposed || !order.length) {
			return;
		}
		const token = ++showToken;
		switching = true;
		clearTimer();
		const total = order.length;
		for (let offset = 0; offset < total; offset += 1) {
			const index = (((startIndex + offset) % total) + total) % total;
			const ref = order[index];
			const shown = await displayRef(ref, token);
			if (disposed || token !== showToken) {
				return;
			}
			if (shown) {
				cursor = index;
				switching = false;
				if (!reducedMotion && order.length > 1) {
					schedule(intervalMs());
				}
				return;
			}
		}
		switching = false;
		currentShownRef = "";
		lastError = order.length ? "壁纸素材均不可用" : null;
		clearVisual();
	};

	const setupSources = () => {
		const raw = Array.isArray(config.sources)
			? config.sources.filter((item): item is string => typeof item === "string" && !!item.trim())
			: [];
		const nextOrder = config.shuffle === true ? shuffled(raw) : raw;
		if (JSON.stringify(nextOrder) === JSON.stringify(order)) {
			return;
		}
		order = nextOrder;
		cursor = 0;
		clearVisual();
		if (!order.length) {
			lastError = null;
			return;
		}
		void advance(0);
	};

	const applyStyles = () => {
		applyLayerStyle(layerA);
		applyLayerStyle(layerB);
	};

	const offVisibility = ctx.events.on("visibility-change", ({ hidden: nextHidden }) => {
		hidden = nextHidden;
		if (hidden) {
			pauseTimer();
			cancelKenBurns(activeLayer);
		} else {
			resumeTimer();
			startKenBurns(activeLayer);
		}
	});
	const offReducedMotion = ctx.events.on("reduced-motion-change", ({ reduced }) => {
		reducedMotion = reduced;
		applyStyles();
		if (reduced) {
			pauseTimer();
			cancelKenBurns(layerA);
			cancelKenBurns(layerB);
		} else {
			startKenBurns(activeLayer);
			resumeTimer();
		}
	});

	applyStyles();
	setupSources();

	return {
		update(next) {
			const previous = config;
			config = next;
			applyStyles();
			const sourcesChanged =
				JSON.stringify(previous.sources ?? []) !== JSON.stringify(config.sources ?? []) ||
				previous.shuffle !== config.shuffle;
			if (sourcesChanged) {
				setupSources();
				return;
			}
			const intervalChanged = previous.intervalSec !== config.intervalSec;
			if (intervalChanged && !switching && order.length > 1 && !hidden && !reducedMotion) {
				schedule(intervalMs());
			}
			if (previous.kenBurns !== config.kenBurns) {
				cancelKenBurns(layerA);
				cancelKenBurns(layerB);
				startKenBurns(activeLayer);
			} else if (previous.transition !== config.transition) {
				applyStyles();
			}
		},
		getStatus() {
			if (!order.length) {
				return { ready: true, detail: "未添加壁纸，显示主题背景" };
			}
			return {
				ready: Boolean(currentShownRef),
				detail: currentShownRef ? undefined : switching ? "壁纸加载中" : undefined,
				error: lastError ?? undefined,
			};
		},
		destroy() {
			disposed = true;
			showToken += 1;
			clearTimer();
			offVisibility();
			offReducedMotion();
			cancelKenBurns(layerA);
			cancelKenBurns(layerB);
			layerA.removeAttribute("src");
			layerB.removeAttribute("src");
			root.remove();
		},
	};
}

export const wallpaperBackgroundProvider = defineBackgroundProvider({
	meta: {
		id: "wallpaper",
		name: "壁纸轮播",
		description: "多张壁纸按间隔轮播，支持淡入淡出与随机顺序",
		apiVersion: 1,
		order: 30,
		capabilities: { media: ["image"], respectsReducedMotion: true, localAssets: true },
	},
	settings: [
		{
			key: "sources",
			type: "mediaList",
			label: "壁纸列表",
			description: "最多 20 张；可上传本地图片或添加图片地址",
			defaultValue: [],
			media: "image",
			maxItems: 20,
		},
		{
			key: "intervalSec",
			type: "number",
			label: "切换间隔（秒）",
			defaultValue: 60,
			min: 10,
			max: 3600,
			step: 10,
			control: "slider",
		},
		{
			key: "transition",
			type: "select",
			label: "切换过渡",
			defaultValue: "fade",
			options: [
				{ label: "淡入淡出", value: "fade" },
				{ label: "无过渡", value: "none" },
			],
		},
		{
			key: "shuffle",
			type: "boolean",
			label: "随机顺序",
			defaultValue: false,
		},
		{
			key: "fit",
			type: "select",
			label: "填充方式",
			defaultValue: "cover",
			options: [
				{ label: "裁剪铺满", value: "cover" },
				{ label: "完整显示", value: "contain" },
			],
		},
		{
			key: "kenBurns",
			type: "boolean",
			label: "缓慢缩放动效",
			defaultValue: false,
		},
	],
	mount: mountWallpaper,
});
