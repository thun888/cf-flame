import type { BackgroundInstance, BackgroundMountContext } from "../../contract";
import { defineBackgroundProvider } from "../../contract";
import { appendLayer, applyMediaStyle } from "../media";

function mountVideo(ctx: BackgroundMountContext): BackgroundInstance {
	let config = ctx.config;
	let disposed = false;
	let hidden = ctx.visibility.hidden;
	let reducedMotion = ctx.reducedMotion;
	let sourceRef = "";
	let sourceToken = 0;
	let imageToken = 0;
	let videoFailed = false;
	let videoReady = false;
	let fallbackReady = false;
	let lastError: string | null = null;

	const root = document.createElement("div");
	root.style.position = "absolute";
	root.style.inset = "0";
	root.style.overflow = "hidden";
	root.style.backgroundColor = "transparent";

	const fallback = document.createElement("img");
	fallback.alt = "";
	fallback.draggable = false;
	fallback.decoding = "async";
	fallback.style.display = "none";
	fallback.style.pointerEvents = "none";
	appendLayer(root, fallback);
	fallback.style.display = "none";

	const video = document.createElement("video");
	video.muted = true;
	video.defaultMuted = true;
	video.loop = true;
	video.playsInline = true;
	video.autoplay = true;
	video.preload = "metadata";
	video.disablePictureInPicture = true;
	video.style.background = "transparent";
	video.style.pointerEvents = "none";
	appendLayer(root, video);

	ctx.container.append(root);

	const active = () => !hidden && !reducedMotion;

	const applyFit = () => {
		applyMediaStyle(video, config.fit);
		applyMediaStyle(fallback, config.fit);
	};

	const applyPlaybackRate = () => {
		const rate = Number(config.playbackRate);
		video.playbackRate = Number.isFinite(rate) ? Math.min(2, Math.max(0.25, rate)) : 1;
	};

	const tryPlay = () => {
		if (disposed || !active() || videoFailed || !sourceRef) {
			return;
		}
		const playPromise = video.play();
		if (playPromise) {
			playPromise.catch((error: unknown) => {
				const name = error instanceof DOMException ? error.name : "";
				if (name === "AbortError" || name === "NotSupportedError") {
					return;
				}
				if (name === "NotAllowedError") {
					lastError = "浏览器阻止了视频自动播放";
					ctx.reportError(lastError, error);
					showFallback();
				}
			});
		}
	};

	const showFallback = () => {
		video.style.display = "none";
		fallback.style.display = fallbackReady ? "block" : "none";
	};

	const applyState = () => {
		applyFit();
		applyPlaybackRate();
		if (!sourceRef || videoFailed) {
			showFallback();
			return;
		}
		if (!videoReady) {
			fallback.style.display = fallbackReady ? "block" : "none";
			return;
		}
		video.style.display = "block";
		fallback.style.display = fallbackReady ? "block" : "none";
		if (active()) {
			tryPlay();
		} else {
			video.pause();
		}
	};

	const loadImages = async () => {
		const myToken = ++imageToken;
		const posterRef = typeof config.poster === "string" ? config.poster.trim() : "";
		const fallbackRef = typeof config.fallbackImage === "string" ? config.fallbackImage.trim() : "";
		const [poster, fallbackImage] = await Promise.all([
			posterRef ? ctx.assets.resolve(posterRef) : Promise.resolve(null),
			fallbackRef ? ctx.assets.resolve(fallbackRef) : Promise.resolve(null),
		]);
		if (disposed || myToken !== imageToken) {
			return;
		}
		if (poster) {
			video.poster = poster.url;
		} else {
			video.removeAttribute("poster");
		}
		const chosen = fallbackImage ?? poster;
		if (chosen) {
			fallback.onload = () => {
				if (disposed || myToken !== imageToken) {
					return;
				}
				fallbackReady = true;
				applyState();
			};
			fallback.onerror = () => {
				if (disposed || myToken !== imageToken) {
					return;
				}
				fallbackReady = false;
				fallback.style.display = "none";
			};
			fallback.src = chosen.url;
		} else {
			fallbackReady = false;
			fallback.onload = null;
			fallback.onerror = null;
			fallback.removeAttribute("src");
			fallback.style.display = "none";
		}
	};

	const loadSource = async (ref: string) => {
		sourceRef = ref;
		const myToken = ++sourceToken;
		videoFailed = false;
		videoReady = false;
		lastError = null;
		video.pause();
		video.oncanplay = null;
		video.onerror = null;
		if (!ref) {
			video.removeAttribute("src");
			video.load();
			video.style.display = "none";
			applyState();
			return;
		}
		const resolved = await ctx.assets.resolve(ref);
		if (disposed || myToken !== sourceToken) {
			return;
		}
		if (!resolved) {
			videoFailed = true;
			lastError = "视频素材不可用";
			showFallback();
			return;
		}
		video.oncanplay = () => {
			if (disposed || myToken !== sourceToken) {
				return;
			}
			videoReady = true;
			lastError = null;
			applyState();
		};
		video.onerror = () => {
			if (disposed || myToken !== sourceToken) {
				return;
			}
			videoFailed = true;
			videoReady = false;
			lastError = "视频加载失败，已显示替代图片";
			showFallback();
		};
		video.style.display = "block";
		video.src = resolved.url;
		video.load();
		applyPlaybackRate();
		if (active()) {
			tryPlay();
		}
	};

	video.addEventListener("loadedmetadata", applyPlaybackRate);

	const offVisibility = ctx.events.on("visibility-change", ({ hidden: nextHidden }) => {
		hidden = nextHidden;
		applyState();
	});
	const offReducedMotion = ctx.events.on("reduced-motion-change", ({ reduced }) => {
		reducedMotion = reduced;
		applyState();
	});

	applyState();
	void loadImages();
	void loadSource(typeof config.source === "string" ? config.source.trim() : "");

	return {
		update(next) {
			const previous = config;
			config = next;
			const nextSource = typeof config.source === "string" ? config.source.trim() : "";
			const imagesChanged =
				previous.poster !== config.poster || previous.fallbackImage !== config.fallbackImage;
			if (imagesChanged) {
				void loadImages();
			}
			if (nextSource !== sourceRef) {
				void loadSource(nextSource);
			} else {
				applyState();
			}
		},
		getStatus() {
			if (!sourceRef) {
				return {
					ready: fallbackReady,
					detail: fallbackReady ? "未选择视频，显示替代图片" : "未选择视频",
				};
			}
			return {
				ready: (videoReady && !videoFailed) || fallbackReady,
				detail: videoFailed && fallbackReady ? "视频加载失败，已显示替代图片" : undefined,
				error: lastError ?? undefined,
			};
		},
		destroy() {
			disposed = true;
			sourceToken += 1;
			imageToken += 1;
			offVisibility();
			offReducedMotion();
			video.removeEventListener("loadedmetadata", applyPlaybackRate);
			video.oncanplay = null;
			video.onerror = null;
			video.pause();
			video.removeAttribute("src");
			video.load();
			fallback.onload = null;
			fallback.onerror = null;
			fallback.removeAttribute("src");
			root.remove();
		},
	};
}

export const videoBackgroundProvider = defineBackgroundProvider({
	meta: {
		id: "video",
		name: "视频",
		description: "静音循环视频背景，可配置封面与加载失败时的替代图片",
		apiVersion: 1,
		order: 20,
		capabilities: { media: ["video", "image"], respectsReducedMotion: true, localAssets: true },
	},
	settings: [
		{
			key: "source",
			type: "media",
			label: "背景视频",
			description: "支持 MP4、WebM；视频始终静音循环播放",
			defaultValue: "",
			media: "video",
		},
		{
			key: "poster",
			type: "media",
			label: "视频封面",
			description: "视频加载前或暂停时显示",
			defaultValue: "",
			media: "image",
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
			key: "playbackRate",
			type: "number",
			label: "播放速度",
			defaultValue: 1,
			min: 0.25,
			max: 2,
			step: 0.05,
			control: "slider",
		},
		{
			key: "fallbackImage",
			type: "media",
			label: "替代图片",
			description: "视频加载失败或无法播放时显示",
			defaultValue: "",
			media: "image",
		},
	],
	mount: mountVideo,
});
