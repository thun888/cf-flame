import type { BackgroundRuntimeStatus, BackgroundViewport } from "../../contract";
import styles from "./style.module.css";

export type LifeTheme = "dark" | "light";
export type LifeRule = "classic" | "highlife" | "seeds" | "daynight";

export interface LifeConfig {
	theme: LifeTheme;
	cell: number;
	speed: number;
	animDur: number;
	density: number;
	rule: LifeRule;
	trails: boolean;
	wrap: boolean;
	grid: boolean;
	auto: boolean;
	running: boolean;
}

export interface LifeSceneOptions {
	reducedMotion: boolean;
	hidden: boolean;
	onError: (message: string, error?: unknown) => void;
}

export interface LifeScene {
	update(next: LifeConfig, previous: LifeConfig): void;
	setViewport(viewport: BackgroundViewport): void;
	setReducedMotion(reduced: boolean): void;
	setHidden(hidden: boolean): void;
	getStatus(): BackgroundRuntimeStatus;
	destroy(): void;
}

interface LifeRuleSpec {
	born: ReadonlyArray<number>;
	survive: ReadonlyArray<number>;
}

const RULES: Record<LifeRule, LifeRuleSpec> = {
	classic: { born: [3], survive: [2, 3] },
	highlife: { born: [3, 6], survive: [2, 3] },
	seeds: { born: [2], survive: [] },
	daynight: { born: [3, 6, 7, 8], survive: [3, 4, 6, 7, 8] },
};

interface LifeStage {
	core: [number, number, number];
	halo: [number, number, number];
	haloA: number;
}

interface LifePalette {
	trailFade: number;
	tileFill: string;
	tileStroke: string;
	stages: Array<LifeStage>;
}

const THEMES: Record<LifeTheme, LifePalette> = {
	dark: {
		trailFade: 0.3,
		tileFill: "rgba(146, 174, 255, 0.058)",
		tileStroke: "rgba(166, 192, 255, 0.055)",
		stages: [
			{ core: [255, 212, 111], halo: [255, 180, 64], haloA: 0.28 },
			{ core: [131, 242, 216], halo: [104, 232, 206], haloA: 0.2 },
			{ core: [49, 201, 189], halo: [49, 201, 189], haloA: 0.16 },
			{ core: [92, 147, 236], halo: [92, 147, 236], haloA: 0.16 },
		],
	},
	light: {
		trailFade: 0.34,
		tileFill: "rgba(28, 54, 82, 0.055)",
		tileStroke: "rgba(28, 54, 82, 0.035)",
		stages: [
			{ core: [197, 124, 20], halo: [214, 140, 30], haloA: 0.2 },
			{ core: [17, 158, 138], halo: [17, 158, 138], haloA: 0.12 },
			{ core: [14, 124, 115], halo: [14, 124, 115], haloA: 0.1 },
			{ core: [44, 85, 130], halo: [44, 85, 130], haloA: 0.09 },
		],
	},
};

const PHASES = 12;
const SPRITE_COUNT = 3 * PHASES + 1;
const BIRTH_SCALE = 0.36;
const DEATH_SCALE = 0.36;

function easeInOutCubic(t: number): number {
	return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp(v: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, v));
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

function cellGap(cell: number): number {
	return cell >= 28 ? 3 : cell >= 12 ? 2 : 1;
}

function cellRadius(cell: number, gap: number): number {
	return Math.min(8, Math.max(1.2, (cell - gap) * 0.22));
}

function rr(
	c: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	radius: number,
): void {
	const r = Math.min(radius, w / 2, h / 2);
	c.beginPath();
	c.moveTo(x + r, y);
	c.arcTo(x + w, y, x + w, y + h, r);
	c.arcTo(x + w, y + h, x, y + h, r);
	c.arcTo(x, y + h, x, y, r);
	c.arcTo(x, y, x + w, y, r);
	c.closePath();
}

export function createLifeScene(
	container: HTMLElement,
	initialViewport: BackgroundViewport,
	initialConfig: LifeConfig,
	options: LifeSceneOptions,
): LifeScene | null {
	const state: LifeConfig = { ...initialConfig };
	let viewport: BackgroundViewport = { ...initialViewport };
	let reducedMotion = options.reducedMotion;
	let hidden = options.hidden;
	let disposed = false;

	const root = document.createElement("div");
	root.className = styles.root;
	root.dataset.theme = state.theme;
	root.dataset.grid = state.grid ? "true" : "false";

	const ambient = document.createElement("div");
	ambient.className = styles.ambient;

	const tileDark = document.createElement("div");
	tileDark.className = `${styles.tile} ${styles.tileDark}`;
	const tileLight = document.createElement("div");
	tileLight.className = `${styles.tile} ${styles.tileLight}`;
	const tiles: Record<LifeTheme, HTMLDivElement> = { dark: tileDark, light: tileLight };

	const trailCanvas = document.createElement("canvas");
	trailCanvas.className = `${styles.canvas} ${styles.trailCanvas}`;
	trailCanvas.setAttribute("aria-hidden", "true");
	const lifeCanvas = document.createElement("canvas");
	lifeCanvas.className = `${styles.canvas} ${styles.lifeCanvas}`;
	lifeCanvas.setAttribute("aria-hidden", "true");

	const scrim = document.createElement("div");
	scrim.className = styles.scrim;

	root.append(ambient, tileDark, tileLight, trailCanvas, lifeCanvas, scrim);

	const lifeContext = lifeCanvas.getContext("2d", { alpha: true });
	const trailContext = trailCanvas.getContext("2d", { alpha: true });
	if (!lifeContext || !trailContext) {
		options.onError("当前浏览器不支持 Canvas 2D");
		return null;
	}
	const ctx: CanvasRenderingContext2D = lifeContext;
	const trailCtx: CanvasRenderingContext2D = trailContext;

	container.append(root);

	const animDur = (): number => (reducedMotion ? 0 : state.animDur);

	let viewW = 0;
	let viewH = 0;
	let dpr = 1;
	let cols = 0;
	let rows = 0;
	let Wd = 0;
	let offsetX = 0;
	let offsetY = 0;
	let grid = new Uint8Array(0);
	let nextGrid = new Uint8Array(0);
	let age = new Uint8Array(0);
	const bornRule = new Uint8Array(9);
	const surviveRule = new Uint8Array(9);

	let birthStart = new Float64Array(0);
	let birthFromA = new Float32Array(0);
	let birthFromS = new Float32Array(0);
	let colFrom = new Float32Array(0);
	let colStart = new Float64Array(0);
	let deadStart = new Float64Array(0);
	let deadFromA = new Float32Array(0);
	let deadFromS = new Float32Array(0);
	let deadLevel = new Float32Array(0);
	let dyingPos = new Int32Array(0);
	let dying: Array<number> = [];

	let sprites: Array<HTMLCanvasElement> = [];
	let pad = 0;
	let spriteSize = 0;
	let generation = 0;
	let quietSteps = 0;
	let running = false;
	let needsRedraw = true;
	let acc = 0;
	let lastTime = performance.now();
	let animUntil = 0;
	let rafId = 0;
	let relayoutRaf = 0;

	function buildTiles(): void {
		const cell = state.cell;
		const gap = cellGap(cell);
		const radius = cellRadius(cell, gap);
		const px = Math.max(2, Math.round(cell * dpr));

		const makeURL = (theme: LifePalette): string => {
			const cvs = document.createElement("canvas");
			cvs.width = px;
			cvs.height = px;
			const c = cvs.getContext("2d");
			if (!c) {
				return "";
			}
			c.scale(px / cell, px / cell);
			rr(c, gap / 2, gap / 2, cell - gap, cell - gap, radius);
			c.fillStyle = theme.tileFill;
			c.fill();
			c.strokeStyle = theme.tileStroke;
			c.lineWidth = 0.7;
			c.stroke();
			return cvs.toDataURL("image/png");
		};

		(["dark", "light"] as const).forEach((key) => {
			const el = tiles[key];
			el.style.left = `${offsetX}px`;
			el.style.top = `${offsetY}px`;
			el.style.width = `${cols * cell}px`;
			el.style.height = `${rows * cell}px`;
			el.style.backgroundImage = `url("${makeURL(THEMES[key])}")`;
			el.style.backgroundSize = `${cell}px ${cell}px`;
		});
	}

	function buildSprites(): void {
		const cell = state.cell;
		const gap = cellGap(cell);
		const radius = cellRadius(cell, gap);
		const stages = THEMES[state.theme].stages;

		pad = Math.max(4, Math.round(cell * 0.62));
		spriteSize = cell + pad * 2;
		const px = Math.max(2, Math.round(spriteSize * dpr));

		sprites = new Array<HTMLCanvasElement>(SPRITE_COUNT);
		for (let i = 0; i < SPRITE_COUNT; i += 1) {
			const lv = i / PHASES;
			const ia = Math.min(3, Math.floor(lv));
			const ib = Math.min(3, ia + 1);
			const t = lv - ia;
			const a = stages[ia];
			const b = stages[ib];

			const cr = Math.round(lerp(a.core[0], b.core[0], t));
			const cg = Math.round(lerp(a.core[1], b.core[1], t));
			const cb = Math.round(lerp(a.core[2], b.core[2], t));
			const hr = Math.round(lerp(a.halo[0], b.halo[0], t));
			const hg = Math.round(lerp(a.halo[1], b.halo[1], t));
			const hb = Math.round(lerp(a.halo[2], b.halo[2], t));
			const ha = lerp(a.haloA, b.haloA, t);

			const cvs = document.createElement("canvas");
			cvs.width = px;
			cvs.height = px;
			const c = cvs.getContext("2d");
			if (c) {
				c.scale(px / spriteSize, px / spriteSize);

				const half = spriteSize / 2;
				const rad = c.createRadialGradient(half, half, cell * 0.15, half, half, half);
				rad.addColorStop(0, `rgba(${hr},${hg},${hb},${ha})`);
				rad.addColorStop(0.34, `rgba(${hr},${hg},${hb},${ha * 0.55})`);
				rad.addColorStop(0.66, `rgba(${hr},${hg},${hb},${ha * 0.16})`);
				rad.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
				c.fillStyle = rad;
				c.fillRect(0, 0, spriteSize, spriteSize);

				rr(c, pad + gap / 2, pad + gap / 2, cell - gap, cell - gap, radius);
				c.fillStyle = `rgb(${cr},${cg},${cb})`;
				c.fill();
				if (state.theme === "dark") {
					c.strokeStyle = "rgba(255,255,255,0.20)";
					c.lineWidth = 0.7;
					c.stroke();
				}
			}
			sprites[i] = cvs;
		}
	}

	function noteAnim(now: number): void {
		animUntil = Math.max(animUntil, now + animDur());
	}

	function colorLevelAt(idx: number, now: number): number {
		const target = age[idx];
		const st = colStart[idx];
		if (st > 0) {
			const dur = animDur();
			if (dur <= 0) {
				colStart[idx] = 0;
				return target;
			}
			const p = (now - st) / dur;
			if (p >= 1) {
				colStart[idx] = 0;
				return target;
			}
			if (p <= 0) {
				return colFrom[idx];
			}
			return colFrom[idx] + (target - colFrom[idx]) * easeInOutCubic(p);
		}
		return target;
	}

	function aliveVisual(idx: number, now: number): { alpha: number; scale: number; level: number } {
		let alpha = 1;
		let scale = 1;
		const bs = birthStart[idx];
		if (bs > 0) {
			const dur = animDur();
			if (dur <= 0) {
				birthStart[idx] = 0;
			} else {
				const p = (now - bs) / dur;
				if (p >= 1) {
					birthStart[idx] = 0;
				} else {
					const t = p <= 0 ? 0 : easeInOutCubic(p);
					alpha = birthFromA[idx] + (1 - birthFromA[idx]) * t;
					scale = birthFromS[idx] + (1 - birthFromS[idx]) * t;
				}
			}
		}
		return { alpha, scale, level: colorLevelAt(idx, now) };
	}

	function dyingVisual(
		idx: number,
		now: number,
	): { alpha: number; scale: number; level: number } | null {
		const dur = animDur();
		if (dur <= 0) {
			return null;
		}
		const p = (now - deadStart[idx]) / dur;
		if (p >= 1) {
			return null;
		}
		const t = p <= 0 ? 0 : easeInOutCubic(p);
		return {
			alpha: deadFromA[idx] * (1 - t),
			scale: deadFromS[idx] + (DEATH_SCALE - deadFromS[idx]) * t,
			level: deadLevel[idx],
		};
	}

	function removeDyingAt(pos: number): void {
		const idx = dying[pos];
		const last = dying.pop() as number;
		if (pos < dying.length) {
			dying[pos] = last;
			dyingPos[last] = pos;
		}
		dyingPos[idx] = -1;
		deadStart[idx] = 0;
	}

	function removeDying(idx: number): void {
		const pos = dyingPos[idx];
		if (pos >= 0) {
			removeDyingAt(pos);
		}
		deadStart[idx] = 0;
	}

	function beginBirth(idx: number, now: number): void {
		let fromA = 0;
		let fromS = BIRTH_SCALE;
		let fromL = 0;
		if (deadStart[idx] > 0) {
			const dv = dyingVisual(idx, now);
			if (dv) {
				fromA = dv.alpha;
				fromS = dv.scale;
				fromL = dv.level;
			}
		}
		removeDying(idx);
		age[idx] = 0;

		if (animDur() > 0 && (fromA < 0.999 || fromS < 0.999)) {
			birthStart[idx] = now;
			birthFromA[idx] = clamp(fromA, 0, 1);
			birthFromS[idx] = clamp(fromS, 0.2, 1);
			noteAnim(now);
		} else {
			birthStart[idx] = 0;
			birthFromA[idx] = 0;
			birthFromS[idx] = BIRTH_SCALE;
			needsRedraw = true;
		}

		if (animDur() > 0 && fromA > 0.01 && fromL > 0.01) {
			colFrom[idx] = fromL;
			colStart[idx] = now;
		} else {
			colFrom[idx] = 0;
			colStart[idx] = 0;
		}
	}

	function beginDeath(idx: number, now: number): void {
		const keep = animDur() > 0 ? aliveVisual(idx, now) : null;
		birthStart[idx] = 0;
		colStart[idx] = 0;
		age[idx] = 0;
		removeDying(idx);

		if (keep && keep.alpha > 0.015) {
			deadStart[idx] = now;
			deadFromA[idx] = keep.alpha;
			deadFromS[idx] = keep.scale;
			deadLevel[idx] = keep.level;
			dyingPos[idx] = dying.length;
			dying.push(idx);
			noteAnim(now);
		} else {
			needsRedraw = true;
		}
	}

	function resetAnimState(): void {
		birthStart.fill(0);
		birthFromA.fill(0);
		birthFromS.fill(0);
		colFrom.fill(0);
		colStart.fill(0);
		deadStart.fill(0);
		deadFromA.fill(0);
		deadFromS.fill(0);
		deadLevel.fill(0);
		dyingPos.fill(-1);
		dying.length = 0;
		animUntil = 0;
	}

	function syncBorders(arr: Uint8Array): void {
		const w = cols;
		const h = rows;
		const W = Wd;
		for (let x = 0; x < W; x += 1) {
			arr[x] = 0;
			arr[(h + 1) * W + x] = 0;
		}
		for (let y = 0; y <= h + 1; y += 1) {
			arr[y * W] = 0;
			arr[y * W + w + 1] = 0;
		}
		if (!state.wrap) {
			return;
		}
		for (let x = 1; x <= w; x += 1) {
			arr[x] = arr[h * W + x];
			arr[(h + 1) * W + x] = arr[W + x];
		}
		for (let y = 1; y <= h; y += 1) {
			arr[y * W] = arr[y * W + w];
			arr[y * W + w + 1] = arr[y * W + 1];
		}
		arr[0] = arr[h * W + w];
		arr[w + 1] = arr[h * W + 1];
		arr[(h + 1) * W] = arr[W + w];
		arr[(h + 1) * W + w + 1] = arr[W + 1];
	}

	function clearLayers(): void {
		trailCtx.clearRect(0, 0, viewW, viewH);
		ctx.clearRect(0, 0, viewW, viewH);
	}

	function seedGrid(): void {
		grid.fill(0);
		nextGrid.fill(0);
		age.fill(0);
		resetAnimState();

		const p = state.density / 100;
		let alive = 0;
		for (let y = 1; y <= rows; y += 1) {
			let idx = y * Wd + 1;
			for (let x = 1; x <= cols; x += 1, idx += 1) {
				if (Math.random() < p) {
					grid[idx] = 1;
					age[idx] = (Math.random() * 4) | 0;
					alive += 1;
				}
			}
		}
		syncBorders(grid);

		generation = 0;
		quietSteps = 0;
		acc = 0;

		clearLayers();
		needsRedraw = true;
	}

	function sizeLayer(cvs: HTMLCanvasElement, c: CanvasRenderingContext2D): void {
		cvs.width = Math.round(viewW * dpr);
		cvs.height = Math.round(viewH * dpr);
		cvs.style.width = `${viewW}px`;
		cvs.style.height = `${viewH}px`;
		c.setTransform(dpr, 0, 0, dpr, 0, 0);
	}

	function layout(): void {
		viewW = Math.max(240, viewport.width || 1200);
		viewH = Math.max(240, viewport.height || 800);
		dpr = Math.min(viewport.dpr || 1, 2);
		sizeLayer(lifeCanvas, ctx);
		sizeLayer(trailCanvas, trailCtx);

		const cell = state.cell;
		cols = Math.max(6, Math.floor(viewW / cell));
		rows = Math.max(6, Math.floor(viewH / cell));
		offsetX = Math.floor((viewW - cols * cell) / 2);
		offsetY = Math.floor((viewH - rows * cell) / 2);
		Wd = cols + 2;

		const n = Wd * (rows + 2);
		grid = new Uint8Array(n);
		nextGrid = new Uint8Array(n);
		age = new Uint8Array(n);
		birthStart = new Float64Array(n);
		birthFromA = new Float32Array(n);
		birthFromS = new Float32Array(n);
		colFrom = new Float32Array(n);
		colStart = new Float64Array(n);
		deadStart = new Float64Array(n);
		deadFromA = new Float32Array(n);
		deadFromS = new Float32Array(n);
		deadLevel = new Float32Array(n);
		dyingPos = new Int32Array(n);
		dying = [];
		animUntil = 0;

		buildTiles();
		buildSprites();
		seedGrid();
	}

	function scheduleRelayout(): void {
		if (relayoutRaf || disposed) {
			return;
		}
		relayoutRaf = requestAnimationFrame(() => {
			relayoutRaf = 0;
			if (!disposed) {
				layout();
			}
		});
	}

	function step(now: number): { alive: number; changed: number } {
		let alive = 0;
		let changed = 0;
		const anim = animDur() > 0;
		for (let y = 1; y <= rows; y += 1) {
			let idx = y * Wd + 1;
			for (let x = 1; x <= cols; x += 1, idx += 1) {
				const n =
					grid[idx - Wd - 1] +
					grid[idx - Wd] +
					grid[idx - Wd + 1] +
					grid[idx - 1] +
					grid[idx + 1] +
					grid[idx + Wd - 1] +
					grid[idx + Wd] +
					grid[idx + Wd + 1];
				if (grid[idx]) {
					if (surviveRule[n]) {
						nextGrid[idx] = 1;
						const oldAge = age[idx];
						if (oldAge < 3) {
							if (anim) {
								colFrom[idx] = colorLevelAt(idx, now);
								colStart[idx] = now;
								noteAnim(now);
							} else {
								colStart[idx] = 0;
							}
							age[idx] = oldAge + 1;
						}
						alive += 1;
					} else {
						beginDeath(idx, now);
						nextGrid[idx] = 0;
						changed += 1;
					}
				} else if (bornRule[n]) {
					beginBirth(idx, now);
					nextGrid[idx] = 1;
					alive += 1;
					changed += 1;
				} else {
					nextGrid[idx] = 0;
				}
			}
		}
		syncBorders(nextGrid);
		const tg = grid;
		grid = nextGrid;
		nextGrid = tg;
		return { alive, changed };
	}

	function maybeAutoReseed(res: { alive: number; changed: number }): boolean {
		if (!state.auto) {
			quietSteps = 0;
			return false;
		}
		const total = cols * rows;
		const lowDensity = res.alive / total < 0.07;
		const lowChange = res.changed <= Math.max(3, total * 0.0022);
		if (lowDensity && lowChange) {
			quietSteps += 1;
		} else {
			quietSteps = 0;
		}
		if (generation >= 36 && (res.alive === 0 || quietSteps >= 16)) {
			seedGrid();
			return true;
		}
		return false;
	}

	function trailSnapshot(now: number): void {
		const c = trailCtx;
		const cell = state.cell;
		const ox = offsetX;
		const oy = offsetY;
		const P = pad;
		const S = spriteSize;
		const W = Wd;
		const sp = sprites;
		const dur = animDur();

		c.globalCompositeOperation = "destination-out";
		c.fillStyle = `rgba(0,0,0,${THEMES[state.theme].trailFade})`;
		c.fillRect(0, 0, viewW, viewH);
		c.globalCompositeOperation = "source-over";

		for (let y = 0; y < rows; y += 1) {
			let idx = (y + 1) * W + 1;
			const dy = oy + y * cell - P;
			for (let x = 0; x < cols; x += 1, idx += 1) {
				if (!grid[idx]) {
					continue;
				}
				if (birthStart[idx] > 0 && dur > 0 && now - birthStart[idx] < dur) {
					continue;
				}
				const lvl = colStart[idx] > 0 ? colorLevelAt(idx, now) : age[idx];
				c.drawImage(sp[Math.round(lvl * PHASES)], ox + x * cell - P, dy, S, S);
			}
		}
	}

	function drawMotion(now: number): void {
		const c = ctx;
		const cell = state.cell;
		const ox = offsetX;
		const oy = offsetY;
		const P = pad;
		const S = spriteSize;
		const W = Wd;
		const sp = sprites;
		const dur = animDur();
		const half = cell * 0.5;

		c.globalAlpha = 1;
		c.clearRect(0, 0, viewW, viewH);
		let ga = 1;

		for (let y = 0; y < rows; y += 1) {
			let idx = (y + 1) * W + 1;
			const top = oy + y * cell - P;
			const cy = oy + y * cell + half;
			for (let x = 0; x < cols; x += 1, idx += 1) {
				if (!grid[idx]) {
					continue;
				}
				const bs = birthStart[idx];
				const cs = colStart[idx];

				if (bs === 0 && cs === 0) {
					if (ga !== 1) {
						ga = 1;
						c.globalAlpha = 1;
					}
					c.drawImage(sp[age[idx] * PHASES], ox + x * cell - P, top, S, S);
					continue;
				}

				let alpha = 1;
				let scale = 1;
				if (bs > 0) {
					if (dur <= 0) {
						birthStart[idx] = 0;
					} else {
						const p = (now - bs) / dur;
						if (p >= 1) {
							birthStart[idx] = 0;
						} else {
							const t = p <= 0 ? 0 : easeInOutCubic(p);
							alpha = birthFromA[idx] + (1 - birthFromA[idx]) * t;
							scale = birthFromS[idx] + (1 - birthFromS[idx]) * t;
						}
					}
				}
				const lvl = colStart[idx] > 0 ? colorLevelAt(idx, now) : age[idx];
				if (alpha <= 0.003) {
					continue;
				}

				const spr = sp[Math.round(lvl * PHASES)];
				if (alpha >= 0.999 && scale >= 0.999) {
					if (ga !== 1) {
						ga = 1;
						c.globalAlpha = 1;
					}
					c.drawImage(spr, ox + x * cell - P, top, S, S);
				} else {
					if (ga !== alpha) {
						ga = alpha;
						c.globalAlpha = alpha;
					}
					const s = S * scale;
					const cx = ox + x * cell + half;
					c.drawImage(spr, cx - s * 0.5, cy - s * 0.5, s, s);
				}
			}
		}

		for (let i = dying.length - 1; i >= 0; i -= 1) {
			const idx = dying[i];
			if (dur <= 0) {
				removeDyingAt(i);
				continue;
			}
			const p = (now - deadStart[idx]) / dur;
			if (p >= 1) {
				removeDyingAt(i);
				continue;
			}

			const t = p <= 0 ? 0 : easeInOutCubic(p);
			const alpha = deadFromA[idx] * (1 - t);
			if (alpha <= 0.003) {
				continue;
			}

			const scale = deadFromS[idx] + (DEATH_SCALE - deadFromS[idx]) * t;
			const cx = ox + ((idx % W) - 1) * cell + half;
			const cy = oy + Math.floor(idx / W) * cell - cell + half;
			const s = S * scale;
			if (ga !== alpha) {
				ga = alpha;
				c.globalAlpha = alpha;
			}
			c.drawImage(
				sp[Math.round(clamp(deadLevel[idx], 0, 3) * PHASES)],
				cx - s * 0.5,
				cy - s * 0.5,
				s,
				s,
			);
		}

		if (ga !== 1) {
			c.globalAlpha = 1;
		}
	}

	function frame(now: number): void {
		rafId = 0;
		if (disposed || hidden) {
			return;
		}
		rafId = requestAnimationFrame(frame);
		let dt = now - lastTime;
		lastTime = now;
		if (!(dt > 0)) {
			dt = 0;
		}
		if (dt > 100) {
			dt = 100;
		}

		if (running) {
			acc += (dt / 1000) * state.speed;
			let steps = Math.floor(acc);
			if (steps > 0) {
				acc -= steps;
				steps = Math.min(steps, 4);
				for (let i = 0; i < steps; i += 1) {
					if (state.trails) {
						trailSnapshot(now);
					}
					const res = step(now);
					generation += 1;
					if (maybeAutoReseed(res)) {
						break;
					}
				}
			}
		} else {
			acc = 0;
		}

		if (needsRedraw || now < animUntil || dying.length > 0) {
			drawMotion(now);
			needsRedraw = false;
		}
	}

	function startLoop(): void {
		if (disposed || hidden || rafId) {
			return;
		}
		lastTime = performance.now();
		acc = 0;
		rafId = requestAnimationFrame(frame);
	}

	function stopLoop(): void {
		if (rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
	}

	function applyRunning(): void {
		const next = state.running && !reducedMotion;
		if (next === running) {
			return;
		}
		running = next;
		acc = 0;
		lastTime = performance.now();
	}

	function applyRule(key: LifeRule): void {
		const rule = RULES[key] ?? RULES.classic;
		bornRule.fill(0);
		surviveRule.fill(0);
		for (const n of rule.born) {
			bornRule[n] = 1;
		}
		for (const n of rule.survive) {
			surviveRule[n] = 1;
		}
	}

	function applyGrid(): void {
		root.dataset.grid = state.grid ? "true" : "false";
	}

	applyRule(state.rule);
	layout();
	running = state.running && !reducedMotion;
	startLoop();

	return {
		update(next, previous) {
			if (disposed) {
				return;
			}
			const themeChanged = next.theme !== previous.theme;
			const cellChanged = next.cell !== previous.cell;
			const densityChanged = next.density !== previous.density;
			const ruleChanged = next.rule !== previous.rule;
			const speedChanged = next.speed !== previous.speed;
			const animChanged = next.animDur !== previous.animDur;
			const trailsChanged = next.trails !== previous.trails;
			const wrapChanged = next.wrap !== previous.wrap;
			const gridChanged = next.grid !== previous.grid;
			const autoChanged = next.auto !== previous.auto;
			const runningChanged = next.running !== previous.running;

			Object.assign(state, next);

			if (ruleChanged) {
				applyRule(state.rule);
			}
			if (gridChanged) {
				applyGrid();
			}
			if (themeChanged) {
				root.dataset.theme = state.theme;
				buildSprites();
				clearLayers();
				needsRedraw = true;
			}
			if (trailsChanged) {
				trailCtx.clearRect(0, 0, viewW, viewH);
				needsRedraw = true;
			}
			if (wrapChanged && grid.length) {
				syncBorders(grid);
				syncBorders(nextGrid);
			}
			if (autoChanged) {
				quietSteps = 0;
			}
			if (speedChanged) {
				acc = 0;
			}
			if (animChanged) {
				const now = performance.now();
				if (reducedMotion || state.animDur === 0) {
					animUntil = 0;
				} else if (now < animUntil || dying.length > 0) {
					animUntil = now + state.animDur;
				}
				needsRedraw = true;
			}
			if (runningChanged) {
				applyRunning();
			}
			if (cellChanged) {
				scheduleRelayout();
			} else if (ruleChanged || densityChanged) {
				seedGrid();
			}
		},
		setViewport(next) {
			if (disposed) {
				return;
			}
			viewport = { ...next };
			scheduleRelayout();
		},
		setReducedMotion(reduced) {
			if (disposed || reduced === reducedMotion) {
				return;
			}
			reducedMotion = reduced;
			if (reduced) {
				resetAnimState();
				needsRedraw = true;
			}
			applyRunning();
		},
		setHidden(nextHidden) {
			if (disposed || nextHidden === hidden) {
				return;
			}
			hidden = nextHidden;
			if (hidden) {
				stopLoop();
			} else {
				startLoop();
				needsRedraw = true;
			}
		},
		getStatus() {
			if (reducedMotion) {
				return { ready: true, detail: "已暂停演化（系统开启了减弱动态效果）" };
			}
			if (!state.running) {
				return { ready: true, detail: "已暂停演化" };
			}
			return { ready: true };
		},
		destroy() {
			disposed = true;
			stopLoop();
			if (relayoutRaf) {
				cancelAnimationFrame(relayoutRaf);
				relayoutRaf = 0;
			}
			sprites = [];
			dying = [];
			grid = new Uint8Array(0);
			nextGrid = new Uint8Array(0);
			age = new Uint8Array(0);
			lifeCanvas.width = 0;
			lifeCanvas.height = 0;
			trailCanvas.width = 0;
			trailCanvas.height = 0;
			root.remove();
		},
	};
}
