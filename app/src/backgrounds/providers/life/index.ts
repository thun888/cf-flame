import type { BackgroundInstance, BackgroundMountContext } from "../../contract";
import { defineBackgroundProvider } from "../../contract";
import { createLifeScene } from "./scene";
import type { LifeConfig, LifeRule, LifeTheme } from "./scene";

function readNumber(value: unknown, fallback: number, min: number, max: number): number {
	return typeof value === "number" && Number.isFinite(value)
		? Math.min(max, Math.max(min, value))
		: fallback;
}

function readBoolean(value: unknown, fallback: boolean): boolean {
	return typeof value === "boolean" ? value : fallback;
}

function readLifeConfig(raw: Readonly<Record<string, unknown>>): LifeConfig {
	const theme: LifeTheme = raw.theme === "light" ? "light" : "dark";
	const rule: LifeRule =
		raw.rule === "highlife" || raw.rule === "seeds" || raw.rule === "daynight"
			? raw.rule
			: "classic";
	return {
		theme,
		cell: Math.round(readNumber(raw.cell, 14, 8, 40)),
		speed: Math.round(readNumber(raw.speed, 10, 1, 60)),
		animDur: Math.round(readNumber(raw.animDur, 300, 0, 800)),
		density: Math.round(readNumber(raw.density, 28, 5, 70)),
		rule,
		trails: readBoolean(raw.trails, true),
		wrap: readBoolean(raw.wrap, true),
		grid: readBoolean(raw.grid, true),
		auto: readBoolean(raw.auto, true),
		running: readBoolean(raw.running, true),
	};
}

function mountLife(ctx: BackgroundMountContext): BackgroundInstance {
	let config = readLifeConfig(ctx.config);
	const scene = createLifeScene(
		ctx.container,
		{ width: ctx.viewport.width, height: ctx.viewport.height, dpr: ctx.viewport.dpr },
		config,
		{
			reducedMotion: ctx.reducedMotion,
			hidden: ctx.visibility.hidden,
			onError: (message, error) => ctx.reportError(message, error),
		},
	);

	if (!scene) {
		return {
			getStatus: () => ({ ready: false, error: "当前浏览器不支持 Canvas 2D" }),
			destroy() {},
		};
	}

	const offViewport = ctx.events.on("viewport-change", (next) => {
		scene.setViewport(next);
	});
	const offVisibility = ctx.events.on("visibility-change", ({ hidden }) => {
		scene.setHidden(hidden);
	});
	const offReducedMotion = ctx.events.on("reduced-motion-change", ({ reduced }) => {
		scene.setReducedMotion(reduced);
	});

	return {
		update(next) {
			const previous = config;
			config = readLifeConfig(next);
			scene.update(config, previous);
		},
		getStatus: () => scene.getStatus(),
		destroy() {
			offViewport();
			offVisibility();
			offReducedMotion();
			scene.destroy();
		},
	};
}

export const lifeBackgroundProvider = defineBackgroundProvider({
	meta: {
		id: "life",
		name: "生命游戏",
		description: "实时演化的康威生命游戏细胞背景，可调细胞尺寸、演化速度、密度与规则",
		apiVersion: 1,
		order: 40,
		capabilities: { respectsReducedMotion: true },
	},
	settings: [
		{
			key: "theme",
			type: "select",
			label: "配色主题",
			description: "背景自身的明暗配色，独立于应用主题",
			defaultValue: "dark",
			options: [
				{ label: "深色", value: "dark" },
				{ label: "浅色", value: "light" },
			],
		},
		{
			key: "cell",
			type: "number",
			label: "细胞尺寸",
			description: "拖动调整方块大小，网格会按新尺寸重新播种",
			defaultValue: 14,
			min: 8,
			max: 40,
			step: 1,
			unit: " px",
			control: "slider",
		},
		{
			key: "speed",
			type: "number",
			label: "演化速度",
			description: "每秒自动演化的世代数",
			defaultValue: 10,
			min: 1,
			max: 60,
			step: 1,
			unit: " 代/秒",
			control: "slider",
		},
		{
			key: "animDur",
			type: "number",
			label: "动画时长",
			description: "细胞诞生、消亡、变色时缓入缓出的过渡时长；0 为关闭过渡动画",
			defaultValue: 300,
			min: 0,
			max: 800,
			step: 10,
			unit: " ms",
			control: "slider",
		},
		{
			key: "density",
			type: "number",
			label: "播种密度",
			description: "随机播种时每个方块存活的概率，调整后立即重新播种",
			defaultValue: 28,
			min: 5,
			max: 70,
			step: 1,
			unit: "%",
			control: "slider",
		},
		{
			key: "rule",
			type: "select",
			label: "演化规则",
			description: "不同规则会产生完全不同的演化形态，切换后重新播种",
			defaultValue: "classic",
			options: [
				{ label: "经典（B3/S23）", value: "classic" },
				{ label: "高生命（B36/S23）", value: "highlife" },
				{ label: "种子（B2/S）", value: "seeds" },
				{ label: "昼夜（B3678/S34678）", value: "daynight" },
			],
		},
		{
			key: "trails",
			type: "boolean",
			label: "余晖拖尾",
			description: "保留细胞演化留下的残影",
			defaultValue: true,
		},
		{
			key: "wrap",
			type: "boolean",
			label: "环绕边界",
			description: "细胞可以从一侧边缘穿到对侧",
			defaultValue: true,
		},
		{
			key: "grid",
			type: "boolean",
			label: "网格底板",
			description: "显示空格子的方块矩阵",
			defaultValue: true,
		},
		{
			key: "auto",
			type: "boolean",
			label: "自动重播",
			description: "当演化趋于停滞或过于稀疏时，自动重新随机播种",
			defaultValue: true,
		},
		{
			key: "running",
			type: "boolean",
			label: "自动演化",
			description: "关闭后暂停演化；系统开启减弱动态效果时同样会暂停",
			defaultValue: true,
		},
	],
	mount: mountLife,
});
