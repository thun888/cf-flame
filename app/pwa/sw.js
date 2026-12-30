const BUILD_VERSION = "__FLAME_SW_VERSION__";
const CACHE_PREFIX = "flame-shell-";
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_VERSION}`;
const INDEX_KEY = "/index.html";
const CORE_URLS = [
	"/manifest.json",
	"/robots.txt",
	"/icons/favicon.ico",
	"/icons/apple-touch-icon.png",
	"/icons/apple-touch-icon-180x180.png",
	"/icons/pwa-192.png",
	"/icons/pwa-512.png",
	"/icons/pwa-maskable-192.png",
	"/icons/pwa-maskable-512.png",
];
const HTML_ASSET_RE = /(?:src|href)="(\/[^"]+)"/g;
const CSS_URL_RE = /url\((['"]?)(\/[^)'"]+)\1\)/g;

async function fetchAndCache(cache, url) {
	try {
		const response = await fetch(new Request(url, { cache: "reload" }));
		if (response && response.ok) {
			await cache.put(url, response.clone());
			return response;
		}
	} catch {
		// Missing optional asset; index still controls installation.
	}
	return null;
}

async function precache() {
	const cache = await caches.open(CACHE_NAME);
	const indexResponse = await fetch(new Request(INDEX_KEY, { cache: "no-store" }));
	if (!indexResponse || !indexResponse.ok) {
		throw new Error("Index unavailable during service worker install");
	}
	const html = await indexResponse.clone().text();
	await cache.put(INDEX_KEY, indexResponse);

	const urls = new Set(CORE_URLS);
	for (const match of html.matchAll(HTML_ASSET_RE)) {
		const raw = match[1].split("?")[0].split("#")[0];
		if (raw.startsWith("/assets/") || raw.startsWith("/icons/")) {
			urls.add(raw);
		}
	}
	const cssUrls = [...urls].filter((url) => url.startsWith("/assets/") && url.endsWith(".css"));
	await Promise.all([...urls].map((url) => fetchAndCache(cache, url)));

	const fonts = new Set();
	for (const cssUrl of cssUrls) {
		const cached = await cache.match(cssUrl);
		if (!cached) {
			continue;
		}
		const text = await cached.text();
		for (const match of text.matchAll(CSS_URL_RE)) {
			const raw = match[2].split("?")[0].split("#")[0];
			if (raw.startsWith("/assets/")) {
				fonts.add(raw);
			}
		}
	}
	await Promise.all([...fonts].map((url) => fetchAndCache(cache, url)));
}

self.addEventListener("install", (event) => {
	event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		(async () => {
			const keys = await caches.keys();
			await Promise.all(
				keys
					.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
					.map((key) => caches.delete(key)),
			);
			await self.clients.claim();
		})(),
	);
});

async function handleNavigation(request) {
	const cache = await caches.open(CACHE_NAME);
	try {
		const response = await fetch(request);
		if (response && response.ok && response.type === "basic") {
			await cache.put(INDEX_KEY, response.clone()).catch(() => undefined);
		}
		return response;
	} catch {
		const cached = await cache.match(INDEX_KEY);
		if (cached) {
			return cached;
		}
		return new Response(
			"\u5f53\u524d\u5904\u4e8e\u79bb\u7ebf\u72b6\u6001\uff0c\u4e14\u5e94\u7528\u5c1a\u672a\u7f13\u5b58\uff0c\u8bf7\u8054\u7f51\u540e\u518d\u8bd5\u3002",
			{
				status: 503,
				headers: { "Content-Type": "text/plain; charset=utf-8" },
			},
		);
	}
}

async function cacheFirst(request) {
	const cache = await caches.open(CACHE_NAME);
	const cached = await cache.match(request);
	if (cached) {
		return cached;
	}
	const response = await fetch(request);
	if (response && response.ok && response.type === "basic") {
		await cache.put(request, response.clone()).catch(() => undefined);
	}
	return response;
}

self.addEventListener("fetch", (event) => {
	const request = event.request;
	if (request.method !== "GET") {
		return;
	}
	const url = new URL(request.url);
	if (url.origin !== self.location.origin) {
		return;
	}
	if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") {
		return;
	}
	if (request.headers.has("range")) {
		return;
	}
	if (request.mode === "navigate") {
		event.respondWith(handleNavigation(request));
		return;
	}
	if (
		url.pathname.startsWith("/assets/") ||
		url.pathname.startsWith("/icons/") ||
		url.pathname === "/manifest.json" ||
		url.pathname === "/robots.txt"
	) {
		event.respondWith(cacheFirst(request));
	}
});
