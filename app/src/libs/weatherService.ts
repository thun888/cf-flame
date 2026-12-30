import type { BackgroundWeatherApi, BackgroundWeatherSnapshot } from "../backgrounds/contract";
import type { WeatherSettings } from "../interfaces";
import { WEATHER_CACHE_TTL_MS } from "../constants";
import { fetchWeatherNow } from "./weather";

const MIN_REFRESH_MS = WEATHER_CACHE_TTL_MS;

class WeatherService implements BackgroundWeatherApi {
	private settings: WeatherSettings | null = null;
	private settingsKey = "";
	private snapshot: BackgroundWeatherSnapshot | null = null;
	private listeners = new Set<(snapshot: BackgroundWeatherSnapshot | null) => void>();
	private inFlight: Promise<BackgroundWeatherSnapshot | null> | null = null;

	configure(settings: WeatherSettings): void {
		const key = JSON.stringify(settings);
		if (key === this.settingsKey) {
			return;
		}
		this.settingsKey = key;
		this.settings = { ...settings };
		this.snapshot = null;
		this.emit();
	}

	getSnapshot(): BackgroundWeatherSnapshot | null {
		return this.snapshot;
	}

	subscribe(listener: (snapshot: BackgroundWeatherSnapshot | null) => void): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	refresh(): Promise<BackgroundWeatherSnapshot | null> {
		const settings = this.settings;
		if (!settings || !settings.enabled || !settings.apiKey.trim() || !settings.locationId) {
			return Promise.resolve(null);
		}
		const now = Date.now();
		if (this.snapshot && now - this.snapshot.fetchedAt < MIN_REFRESH_MS) {
			return Promise.resolve(this.snapshot);
		}
		if (this.inFlight) {
			return this.inFlight;
		}
		const key = this.settingsKey;
		this.inFlight = fetchWeatherNow(settings)
			.then((result) => {
				if (this.settingsKey !== key) {
					return this.snapshot;
				}
				if (result.ok) {
					this.setSnapshot({
						weather: result.weather,
						stale: result.stale,
						fetchedAt: result.fetchedAt,
						unit: settings.unit,
						locationName: settings.locationName,
					});
				}
				return this.snapshot;
			})
			.finally(() => {
				this.inFlight = null;
			});
		return this.inFlight;
	}

	private setSnapshot(snapshot: BackgroundWeatherSnapshot | null): void {
		this.snapshot = snapshot;
		this.emit();
	}

	private emit(): void {
		for (const listener of [...this.listeners]) {
			try {
				listener(this.snapshot);
			} catch (error) {
				console.error("weather listener failed", error);
			}
		}
	}
}

export const weatherService = new WeatherService();
