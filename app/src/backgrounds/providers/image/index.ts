import type { BackgroundInstance, BackgroundMountContext } from "../../contract";
import { defineBackgroundProvider } from "../../contract";
import { applyMediaStyle } from "../media";

function mountImage(ctx: BackgroundMountContext): BackgroundInstance {
	let config = ctx.config;
	let disposed = false;
	let reducedMotion = ctx.reducedMotion;
	let hidden = ctx.visibility.hidden;
	let currentRef = "";
	let token = 0;
	let loaded = false;
	let lastError: string | null = null;
	let animation: Animation | null = null;

	const root = document.createElement("div");
	root.style.position = "absolute";
	root.style.inset = "0";
	root.style.overflow = "hidden";

	const img = document.createElement("img");
	img.alt = "";
	img.draggable = false;
	img.decoding = "async";
	img.style.position = "absolute";
	img.style.inset = "0";
	img.style.width = "100%";
	img.style.height = "100%";
	img.style.display = "none";
	img.style.userSelect = "none";
	img.style.willChange = "transform";

	root.append(img);
	ctx.container.append(root);

	const stopMotion = () => {
		animation?.cancel();
		animation = null;
		img.style.transform = "";
	};

	const applyMotion = () => {
		stopMotion();
		if (!loaded || hidden || reducedMotion || config.kenBurns !== true) {
			return;
		}
		const intensity = Math.min(0.15, Math.max(0.02, Number(config.kenBurnsIntensity) || 0.06));
		const drift = Math.min(1.5, intensity * 18);
		animation = img.animate(
			[
				{ transform: "scale(1) translate3d(0, 0, 0)" },
				{ transform: `scale(${1 + intensity}) translate3d(${drift}%, ${-drift}%, 0)` },
			],
			{
				duration: 26_000,
				iterations: Infinity,
				direction: "alternate",
				easing: "ease-in-out",
				fill: "both",
			},
		);
	};

	const applyStyle = () => {
		root.style.backgroundColor =
			typeof config.fallbackColor === "string" ? config.fallbackColor : "#1f242b";
		applyMediaStyle(img, config.fit, config.position);
		applyMotion();
	};

	const loadSource = async (ref: string) => {
		currentRef = ref;
		const myToken = ++token;
		loaded = false;
		lastError = null;
		if (!ref) {
			img.style.display = "none";
			img.removeAttribute("src");
			applyMotion();
			return;
		}
		const resolved = await ctx.assets.resolve(ref);
		if (disposed || myToken !== token) {
			return;
		}
		if (!resolved) {
			img.style.display = "none";
			lastError = "背景图片不可用";
			applyMotion();
			return;
		}
		img.onload = () => {
			if (disposed || myToken !== token) {
				return;
			}
			loaded = true;
			lastError = null;
			img.style.display = "block";
			applyMotion();
		};
		img.onerror = () => {
			if (disposed || myToken !== token) {
				return;
			}
			loaded = false;
			lastError = "背景图片加载失败";
			img.style.display = "none";
			applyMotion();
		};
		img.src = resolved.url;
	};

	const offVisibility = ctx.events.on("visibility-change", ({ hidden: nextHidden }) => {
		hidden = nextHidden;
		applyMotion();
	});
	const offReducedMotion = ctx.events.on("reduced-motion-change", ({ reduced }) => {
		reducedMotion = reduced;
		applyMotion();
	});

	applyStyle();
	void loadSource(typeof config.source === "string" ? config.source.trim() : "");

	return {
		update(next) {
			const previous = config;
			config = next;
			applyMediaStyle(img, config.fit, config.position);
			root.style.backgroundColor =
				typeof config.fallbackColor === "string" ? config.fallbackColor : "#1f242b";
			const nextRef = typeof config.source === "string" ? config.source.trim() : "";
			if (nextRef !== currentRef) {
				void loadSource(nextRef);
			} else if (
				previous.kenBurns !== config.kenBurns ||
				previous.kenBurnsIntensity !== config.kenBurnsIntensity
			) {
				applyMotion();
			}
		},
		getStatus() {
			if (!currentRef) {
				return { ready: true, detail: "未选择图片，显示兜底颜色" };
			}
			return {
				ready: loaded,
				detail: loaded ? undefined : "图片加载中",
				error: lastError ?? undefined,
			};
		},
		destroy() {
			disposed = true;
			token += 1;
			offVisibility();
			offReducedMotion();
			stopMotion();
			img.onload = null;
			img.onerror = null;
			img.removeAttribute("src");
			root.remove();
		},
	};
}

export const imageBackgroundProvider = defineBackgroundProvider({
	meta: {
		id: "image",
		name: "图片",
		description: "静态或动态图片，可选缓慢缩放动效",
		apiVersion: 1,
		order: 10,
		capabilities: { media: ["image"], respectsReducedMotion: true, localAssets: true },
	},
	settings: [
		{
			key: "source",
			type: "media",
			label: "背景图片",
			description: "支持 JPG、PNG、WebP、AVIF 与 GIF/APNG 动图；可上传本地文件或填写图片地址",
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
			key: "position",
			type: "select",
			label: "对齐位置",
			defaultValue: "center",
			options: [
				{ label: "居中", value: "center" },
				{ label: "顶部", value: "top" },
				{ label: "底部", value: "bottom" },
				{ label: "左侧", value: "left" },
				{ label: "右侧", value: "right" },
			],
		},
		{
			key: "kenBurns",
			type: "boolean",
			label: "缓慢缩放动效",
			defaultValue: false,
		},
		{
			key: "kenBurnsIntensity",
			type: "number",
			label: "动效强度",
			defaultValue: 0.06,
			min: 0.02,
			max: 0.15,
			step: 0.01,
			control: "slider",
			visibleWhen: (config) => config.kenBurns === true,
		},
		{
			key: "fallbackColor",
			type: "color",
			label: "兜底颜色",
			defaultValue: "#1f242b",
		},
	],
	mount: mountImage,
});
