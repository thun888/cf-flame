import type { IconKey } from "skycons-ts";

export enum TimeOfDay {
	day,
	night,
}

/**
 * Maps QWeather icon codes (e.g. 100, 150, 302, 400) to skycons icon keys.
 * Day/night variants are chosen from the code itself when available.
 */
export class IconMapping {
	mapIcon(weatherStatusCode: number, timeOfDay: TimeOfDay): IconKey {
		const night = timeOfDay === TimeOfDay.night;
		const code = Math.abs(weatherStatusCode || 0);

		if (code === 100) {
			return night ? "clear-night" : "clear-day";
		}
		if (code >= 150 && code <= 153) {
			return "partly-cloudy-night";
		}
		if (code === 101 || code === 102 || code === 103) {
			return night ? "partly-cloudy-night" : "partly-cloudy-day";
		}
		if (code === 104) {
			return "cloudy";
		}

		if (code >= 300 && code < 400) {
			if (code === 302 || code === 303) {
				return night ? "thunder-rain-night" : "thunder-rain-day";
			}
			if (code === 304) {
				return "hail";
			}
			if (code === 309) {
				return "sleet";
			}
			if (code === 350) {
				return "rain-snow";
			}
			if (code === 313 || code === 404 || code === 405 || code === 406) {
				return "sleet";
			}
			if (code === 302) {
				return night ? "thunder-rain-night" : "thunder-rain-day";
			}
			return night ? "rain-night" : "rain-day";
		}

		if (code >= 400 && code < 500) {
			if (code === 404 || code === 405 || code === 406 || code === 456 || code === 457) {
				return "sleet";
			}
			if (code === 410 || code === 413) {
				return "rain-snow";
			}
			return night ? "snow-night" : "snow-day";
		}

		if (code >= 500 && code < 600) {
			return "fog";
		}

		if (code === 900) {
			return "thunder";
		}
		if (code >= 900) {
			return night ? "clear-night" : "clear-day";
		}

		return night ? "clear-night" : "clear-day";
	}
}
