import type {
	BackgroundAssetMeta,
	BackgroundAssetRef,
	BackgroundAssetsApi,
	BackgroundMediaKind,
	BackgroundResolvedAsset,
} from "./contract";
import { newId } from "../libs/ids";
import { repository } from "../libs/repository";

const ASSET_PREFIX = "bgasset://";
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

const MIME_KIND: Record<string, BackgroundMediaKind> = {
	"image/jpeg": "image",
	"image/jpg": "image",
	"image/png": "image",
	"image/webp": "image",
	"image/avif": "image",
	"image/gif": "image",
	"image/apng": "image",
	"video/mp4": "video",
	"video/webm": "video",
};

const EXT_MIME: Record<string, string> = {
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	png: "image/png",
	webp: "image/webp",
	avif: "image/avif",
	gif: "image/gif",
	apng: "image/apng",
	mp4: "video/mp4",
	webm: "video/webm",
};

const objectUrls = new Map<string, { url: string; meta: BackgroundAssetMeta }>();

function resolveMime(file: File): string {
	const inline = file.type.trim().toLowerCase();
	if (inline) {
		return inline === "image/jpg" ? "image/jpeg" : inline;
	}
	const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
	return EXT_MIME[ext] ?? "";
}

function kindOfMime(mime: string): BackgroundMediaKind | null {
	return MIME_KIND[mime] ?? null;
}

export function assetIdFromRef(ref: BackgroundAssetRef): string | null {
	if (!ref.startsWith(ASSET_PREFIX)) {
		return null;
	}
	const id = ref.slice(ASSET_PREFIX.length).trim();
	return id || null;
}

function probeImage(file: File): Promise<{ width?: number; height?: number }> {
	if (typeof Image === "undefined") {
		return Promise.resolve({});
	}
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(url);
			resolve({
				width: img.naturalWidth || undefined,
				height: img.naturalHeight || undefined,
			});
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error("无法解析图片文件"));
		};
		img.src = url;
	});
}

function probeVideo(file: File): Promise<{ width?: number; height?: number; durationMs?: number }> {
	if (typeof document === "undefined") {
		return Promise.resolve({});
	}
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(file);
		const video = document.createElement("video");
		const cleanup = () => {
			window.clearTimeout(timer);
			video.onloadedmetadata = null;
			video.onerror = null;
			video.removeAttribute("src");
			video.load();
			URL.revokeObjectURL(url);
		};
		const timer = window.setTimeout(() => {
			cleanup();
			reject(new Error("读取视频信息超时"));
		}, 6000);
		video.preload = "metadata";
		video.onloadedmetadata = () => {
			const width = video.videoWidth || undefined;
			const height = video.videoHeight || undefined;
			const durationMs = Number.isFinite(video.duration)
				? Math.round(video.duration * 1000)
				: undefined;
			cleanup();
			resolve({ width, height, durationMs });
		};
		video.onerror = () => {
			cleanup();
			reject(new Error("无法解析视频文件"));
		};
		video.src = url;
	});
}

async function checkQuota(file: File): Promise<void> {
	if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
		return;
	}
	let usage = 0;
	let quota = 0;
	try {
		const estimate = await navigator.storage.estimate();
		usage = estimate.usage ?? 0;
		quota = estimate.quota ?? 0;
	} catch {
		return;
	}
	if (quota <= 0) {
		return;
	}
	if (usage / quota > 0.8 || usage + file.size > quota * 0.95) {
		throw new Error("存储空间不足，请先清理本地素材或浏览器存储");
	}
}

async function importAsset(
	file: File,
): Promise<{ ref: BackgroundAssetRef; meta: BackgroundAssetMeta }> {
	const mime = resolveMime(file);
	const kind = kindOfMime(mime);
	if (!kind) {
		throw new Error("不支持的素材类型，仅支持常见图片与 MP4/WebM 视频");
	}
	if (kind === "image" && file.size > MAX_IMAGE_BYTES) {
		throw new Error("图片不能超过 15 MiB");
	}
	if (kind === "video" && file.size > MAX_VIDEO_BYTES) {
		throw new Error("视频不能超过 200 MiB");
	}
	await checkQuota(file);
	const id = newId();
	let width: number | undefined;
	let height: number | undefined;
	let durationMs: number | undefined;
	if (kind === "image") {
		const probed = await probeImage(file);
		width = probed.width;
		height = probed.height;
	} else {
		const probed = await probeVideo(file);
		width = probed.width;
		height = probed.height;
		durationMs = probed.durationMs;
	}
	const meta: BackgroundAssetMeta = {
		id,
		kind,
		mime,
		size: file.size,
		name: file.name || undefined,
		width,
		height,
		durationMs,
		createdAt: Date.now(),
	};
	await repository.putAsset({ id, blob: file, meta });
	return { ref: `${ASSET_PREFIX}${id}`, meta };
}

async function resolveAsset(ref: BackgroundAssetRef): Promise<BackgroundResolvedAsset | null> {
	const trimmed = ref.trim();
	if (!trimmed) {
		return null;
	}
	if (/^https?:\/\//i.test(trimmed)) {
		return { kind: "remote", url: trimmed };
	}
	const id = assetIdFromRef(trimmed);
	if (!id) {
		return null;
	}
	const cached = objectUrls.get(id);
	if (cached) {
		return { kind: "local", url: cached.url, meta: cached.meta };
	}
	const record = await repository.getAsset(id);
	if (!record) {
		return null;
	}
	const url = URL.createObjectURL(record.blob);
	objectUrls.set(id, { url, meta: record.meta });
	return { kind: "local", url, meta: record.meta };
}

async function removeAsset(id: string): Promise<void> {
	const cached = objectUrls.get(id);
	if (cached) {
		URL.revokeObjectURL(cached.url);
		objectUrls.delete(id);
	}
	await repository.deleteAsset(id);
}

async function listAssets(): Promise<Array<BackgroundAssetMeta>> {
	const records = await repository.listAssets();
	return records.map((r) => r.meta).sort((a, b) => b.createdAt - a.createdAt);
}

export const backgroundAssets: BackgroundAssetsApi = {
	import: importAsset,
	resolve: resolveAsset,
	remove: removeAsset,
	list: listAssets,
};
