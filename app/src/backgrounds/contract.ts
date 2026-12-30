/**
 * Flame 背景系统契约（Background API v1）。
 *
 * 本文件只包含类型与一个恒等辅助函数，不包含宿主实现。
 * 宿主（BackgroundHost / BackgroundController）、内置 Provider 与后续新增 Provider
 * 都必须遵守这里的接口。规范文档见 docs/背景系统规范.md。
 */
import type { Weather } from "../interfaces/Weather";

/** 契约主版本。破坏性变更时递增，并保留旧版本兼容层。 */
export const BACKGROUND_API_VERSION = 1 as const;
export type BackgroundApiVersion = typeof BACKGROUND_API_VERSION;

/* ------------------------------------------------------------------ */
/* 持久化配置（config.background，随快照同步）                          */
/* ------------------------------------------------------------------ */

/** 宿主统一叠加在背景层之上的可读性调节，对任何 Provider 生效。 */
export interface BackgroundOverlayConfig {
	/** 压暗层不透明度 0–1，用于保证前景文字对比度。 */
	dim: number;
	/** 模糊半径 0–40（px），施加在 Provider 容器上。 */
	blur: number;
	/** 饱和度 0–200（%）。 */
	saturate: number;
}

export interface BackgroundConfig {
	/** 总开关。关闭时宿主不挂载任何 Provider，退回主题背景色。 */
	enabled: boolean;
	/** 当前启用的 Provider id，例如 "image" / "video" / "wallpaper"。 */
	providerId: string;
	/** 宿主级可读性调节。 */
	overlay: BackgroundOverlayConfig;
	/** 各 Provider 的持久化配置，按 Provider id 索引。 */
	providers: Record<string, Record<string, unknown>>;
}

/* ------------------------------------------------------------------ */
/* 素材引用与素材中心                                                   */
/* ------------------------------------------------------------------ */

export type BackgroundMediaKind = "image" | "video";

/**
 * 素材引用：
 * - `https://...` / `http://...`：远程 URL，随 config 同步到其他设备；
 * - `bgasset://<id>`：当前设备 IndexedDB `assets` store 中的本地素材，不随快照同步。
 */
export type BackgroundAssetRef = string;

export interface BackgroundAssetMeta {
	id: string;
	kind: BackgroundMediaKind;
	mime: string;
	size: number;
	name?: string;
	width?: number;
	height?: number;
	durationMs?: number;
	createdAt: number;
}

export type BackgroundResolvedAsset =
	| { kind: "remote"; url: string }
	| { kind: "local"; url: string; meta: BackgroundAssetMeta };

export interface BackgroundAssetsApi {
	/** 导入本地素材（校验 MIME/大小/配额）并返回 `bgasset://<id>` 引用。仅当前设备可见。 */
	import(file: File): Promise<{ ref: BackgroundAssetRef; meta: BackgroundAssetMeta }>;
	/** 解析引用为可直接赋给 img.src / video.src 的 URL；本地素材缺失时返回 null。 */
	resolve(ref: BackgroundAssetRef): Promise<BackgroundResolvedAsset | null>;
	remove(id: string): Promise<void>;
	list(): Promise<Array<BackgroundAssetMeta>>;
}

/* ------------------------------------------------------------------ */
/* 设置 Schema（前端据此自动生成表单，也可直接用来校验 updateConfig）   */
/* ------------------------------------------------------------------ */

interface BackgroundFieldCommon {
	/** Provider 配置对象内的字段名。 */
	key: string;
	/** 中文标签。 */
	label: string;
	description?: string;
	/** 高级选项默认折叠。 */
	advanced?: boolean;
	/** 根据当前配置决定是否显示。 */
	visibleWhen?: (config: Readonly<Record<string, unknown>>) => boolean;
}

export interface BackgroundTextField extends BackgroundFieldCommon {
	type: "text" | "textarea";
	defaultValue: string;
	placeholder?: string;
	maxLength?: number;
}

export interface BackgroundNumberField extends BackgroundFieldCommon {
	type: "number";
	defaultValue: number;
	min?: number;
	max?: number;
	step?: number;
	unit?: string;
	control?: "input" | "slider";
}

export interface BackgroundBooleanField extends BackgroundFieldCommon {
	type: "boolean";
	defaultValue: boolean;
}

export interface BackgroundSelectField extends BackgroundFieldCommon {
	type: "select";
	defaultValue: string;
	options: ReadonlyArray<{ label: string; value: string }>;
}

export interface BackgroundColorField extends BackgroundFieldCommon {
	type: "color";
	/** `#RRGGBB` 或 `#RRGGBBAA`。 */
	defaultValue: string;
}

export interface BackgroundMediaField extends BackgroundFieldCommon {
	type: "media";
	/** 空字符串表示未选择。 */
	defaultValue: string;
	media: BackgroundMediaKind;
	allowUrl?: boolean;
	allowUpload?: boolean;
	/** 覆盖默认的 accept，例如 "image/png,image/webp"。 */
	accept?: string;
}

export interface BackgroundMediaListField extends BackgroundFieldCommon {
	type: "mediaList";
	defaultValue: Array<BackgroundAssetRef>;
	media: "image";
	allowUrl?: boolean;
	allowUpload?: boolean;
	maxItems?: number;
}

export type BackgroundSettingField =
	| BackgroundTextField
	| BackgroundNumberField
	| BackgroundBooleanField
	| BackgroundSelectField
	| BackgroundColorField
	| BackgroundMediaField
	| BackgroundMediaListField;

/* ------------------------------------------------------------------ */
/* 运行环境与事件                                                       */
/* ------------------------------------------------------------------ */

export interface BackgroundWeatherSnapshot {
	weather: Weather;
	stale: boolean;
	fetchedAt: number;
	unit: "metric" | "imperial";
	locationName: string;
}

export interface BackgroundWeatherApi {
	getSnapshot(): BackgroundWeatherSnapshot | null;
	/** 请求宿主共享天气服务刷新；宿主负责去抖/限频（至少间隔 10 分钟或命中缓存）。 */
	refresh(): Promise<BackgroundWeatherSnapshot | null>;
	subscribe(listener: (snapshot: BackgroundWeatherSnapshot | null) => void): () => void;
}

export interface BackgroundTheme {
	name: string;
	colors: { background: string; primary: string; accent: string };
	/** 主题序列化值（parseThemeToPAB 输出），与 localStorage.theme 一致。 */
	pab: string;
}

export interface BackgroundThemeApi {
	get(): BackgroundTheme;
	subscribe(listener: (theme: BackgroundTheme) => void): () => void;
}

export interface BackgroundRouteInfo {
	pathname: string;
	search: string;
	hash: string;
}

export interface BackgroundRouteApi {
	get(): BackgroundRouteInfo;
	subscribe(listener: (route: BackgroundRouteInfo) => void): () => void;
}

export interface BackgroundViewport {
	width: number;
	height: number;
	dpr: number;
}

export interface BackgroundSyncStatus {
	online: boolean;
	syncing: boolean;
	revision: number;
	dirty: boolean;
}

/** 应用层可向背景广播自定义页面事件，例如 "search-opened" / "notification-shown"。 */
export interface BackgroundAppEvent {
	name: string;
	detail?: unknown;
}

export interface BackgroundEventMap {
	/** 当前 Provider 的配置变更（来自设置页、Controller 或 Provider 自身 update）。 */
	"config-change": {
		providerId: string;
		config: Readonly<Record<string, unknown>>;
		previous: Readonly<Record<string, unknown>>;
	};
	"theme-change": BackgroundTheme;
	"route-change": BackgroundRouteInfo;
	"weather-update": BackgroundWeatherSnapshot | null;
	"visibility-change": { hidden: boolean };
	"online-change": { online: boolean };
	"viewport-change": BackgroundViewport;
	"reduced-motion-change": { reduced: boolean };
	"sync-status-change": BackgroundSyncStatus;
	"app-event": BackgroundAppEvent;
}

export type BackgroundEventName = keyof BackgroundEventMap;

export interface BackgroundEventBus {
	/** 订阅事件，返回取消订阅函数。Host 在 Provider destroy 后也会统一清理。 */
	on<K extends BackgroundEventName>(
		name: K,
		handler: (payload: BackgroundEventMap[K]) => void,
	): () => void;
}

export interface BackgroundStorageApi {
	get<T = unknown>(key: string): Promise<T | undefined>;
	set<T = unknown>(key: string, value: T): Promise<void>;
	remove(key: string): Promise<void>;
}

export interface BackgroundConfigApi {
	/** 当前 Provider 配置的只读快照。 */
	get(): Readonly<Record<string, unknown>>;
	/**
	 * 合并式更新当前 Provider 配置：按设置 Schema 校验 → 写入 config.background →
	 * 持久化并同步 → 触发当前实例 update()。前端或 Provider 都可用它调节配置。
	 */
	update(patch: Record<string, unknown>): Promise<void>;
}

/* ------------------------------------------------------------------ */
/* 挂载上下文、实例与 Provider                                         */
/* ------------------------------------------------------------------ */

export interface BackgroundMountContext {
	readonly providerId: string;
	/** Host 提供的全屏容器；Provider 只应在此容器内创建/管理 DOM。 */
	readonly container: HTMLElement;
	/** 挂载时的配置快照；后续变更通过 update() 与 config-change 事件获得。 */
	readonly config: Readonly<Record<string, unknown>>;
	readonly assets: BackgroundAssetsApi;
	readonly weather: BackgroundWeatherApi;
	readonly theme: BackgroundThemeApi;
	readonly route: BackgroundRouteApi;
	readonly events: BackgroundEventBus;
	readonly configApi: BackgroundConfigApi;
	readonly storage: BackgroundStorageApi;
	readonly viewport: BackgroundViewport;
	readonly reducedMotion: boolean;
	readonly visibility: { hidden: boolean };
	/** Provider 切换/禁用/页面卸载时中止。 */
	readonly signal: AbortSignal;
	/** 上报非致命错误；Host 记录并最多提示一次，不自动卸载 Provider。 */
	readonly reportError: (message: string, error?: unknown) => void;
}

export interface BackgroundRuntimeStatus {
	ready: boolean;
	detail?: string;
	error?: string;
}

export interface BackgroundInstance {
	/** 配置变更时调用；必须可重复调用且幂等。 */
	update?(
		nextConfig: Readonly<Record<string, unknown>>,
		previous: Readonly<Record<string, unknown>>,
	): void | Promise<void>;
	/** 供设置页展示的运行时状态（可选）。 */
	getStatus?(): BackgroundRuntimeStatus;
	/** 必须释放所有定时器、监听器、RAF、Blob URL、DOM 节点引用。Host 随后清空容器。 */
	destroy(): void;
}

export interface BackgroundProviderCapabilities {
	/** 信息用途：该 Provider 会使用的媒体类型。 */
	media?: Array<BackgroundMediaKind>;
	/** 需要读取天气；未配置天气时 Provider 应自行降级。 */
	requiresWeather?: boolean;
	/** 可能需要用户手势才能播放（例如带声音的媒体，协议上仍禁止背景发声）。 */
	needsUserGesture?: boolean;
	/** 是否实现了 reducedMotion 降级。 */
	respectsReducedMotion?: boolean;
	/** 是否使用本地素材（bgasset://）。 */
	localAssets?: boolean;
}

export interface BackgroundProviderMeta {
	/** 唯一 id：小写字母/数字/连字符，2–32 位，例如 "image"、"canvas-rain"。 */
	id: string;
	/** 设置页显示的中文名称。 */
	name: string;
	description?: string;
	apiVersion: BackgroundApiVersion;
	/** Provider 自身配置结构版本，默认 1；变更时通过 migrate() 提供迁移。 */
	configVersion?: number;
	/** MDI 图标名（可选）。 */
	icon?: string;
	order?: number;
	capabilities?: BackgroundProviderCapabilities;
}

export interface BackgroundProvider {
	readonly meta: BackgroundProviderMeta;
	/** 声明式配置 Schema；默认值、校验与设置页表单都来自这里。 */
	readonly settings: ReadonlyArray<BackgroundSettingField>;
	/** 额外业务校验，返回中文错误信息；null 表示通过。 */
	validate?(config: Readonly<Record<string, unknown>>): string | null;
	/** 配置结构版本迁移：返回迁移后的完整配置。 */
	migrate?(previous: Record<string, unknown>, fromVersion: number): Record<string, unknown>;
	/** 挂载背景；宿主在容器内创建背景层。允许异步，失败时走降级。 */
	mount(context: BackgroundMountContext): BackgroundInstance | Promise<BackgroundInstance>;
}

/** 用于获得类型推导与统一校验的 Provider 定义辅助函数。 */
export function defineBackgroundProvider<T extends BackgroundProvider>(provider: T): T {
	return provider;
}

/* ------------------------------------------------------------------ */
/* 宿主状态与对前端暴露的 Controller                                    */
/* ------------------------------------------------------------------ */

export type BackgroundRuntimeState =
	| { status: "disabled" }
	| { status: "loading"; providerId: string }
	| { status: "ready"; providerId: string; runtime?: BackgroundRuntimeStatus }
	| { status: "error"; providerId: string; message: string };

export interface BackgroundState {
	config: BackgroundConfig;
	providers: Array<BackgroundProviderMeta>;
	runtime: BackgroundRuntimeState;
}

export interface BackgroundGlobalPatch {
	enabled?: boolean;
	providerId?: string;
	overlay?: Partial<BackgroundOverlayConfig>;
}

/**
 * 宿主控制器：任意前端组件（设置页、快捷键、控制台调试面板等）都可直接调用。
 * 后续会以 `backgroundController` 单例与 `useBackground()` Hook 暴露。
 */
export interface BackgroundController {
	getState(): BackgroundState;
	listProviders(): Array<BackgroundProviderMeta>;
	getProviderSchema(providerId: string): ReadonlyArray<BackgroundSettingField> | null;
	subscribe(listener: (state: BackgroundState) => void): () => void;
	/** 修改 Provider 配置（按 Schema 校验并持久化，立即应用到运行中的实例）。 */
	updateConfig(providerId: string, patch: Record<string, unknown>): Promise<void>;
	/** 修改全局配置：启用状态、当前 Provider、overlay 压暗/模糊/饱和度。 */
	updateGlobalConfig(patch: BackgroundGlobalPatch): Promise<void>;
	setEnabled(enabled: boolean): Promise<void>;
	setProvider(providerId: string, options?: { config?: Record<string, unknown> }): Promise<void>;
	/** 重新挂载当前 Provider（例如本地素材补齐或手动重试）。 */
	reload(): Promise<void>;
	/** 向背景广播一次性页面事件（对应事件名 "app-event"）。 */
	emit(name: string, detail?: unknown): void;
	readonly assets: BackgroundAssetsApi;
}
