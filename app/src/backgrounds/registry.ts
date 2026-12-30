import type { BackgroundProvider } from "./contract";
import { imageBackgroundProvider } from "./providers/image";
import { lifeBackgroundProvider } from "./providers/life";
import { videoBackgroundProvider } from "./providers/video";
import { wallpaperBackgroundProvider } from "./providers/wallpaper";

export const backgroundProviders: ReadonlyArray<BackgroundProvider> = [
	imageBackgroundProvider,
	videoBackgroundProvider,
	wallpaperBackgroundProvider,
	lifeBackgroundProvider,
];

const providerMap = new Map<string, BackgroundProvider>(
	backgroundProviders.map((provider) => [provider.meta.id, provider]),
);

export function getBackgroundProvider(id: string): BackgroundProvider | undefined {
	return providerMap.get(id);
}

export function listBackgroundProviders(): Array<BackgroundProvider["meta"]> {
	return [...backgroundProviders]
		.sort((a, b) => (a.meta.order ?? 100) - (b.meta.order ?? 100))
		.map((provider) => provider.meta);
}
