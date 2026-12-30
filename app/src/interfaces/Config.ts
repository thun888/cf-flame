import type { BackgroundConfig } from "../backgrounds/contract";

export type WeatherData = "cloud" | "humidity";

export interface WeatherSettings {
	enabled: boolean;
	apiKey: string;
	apiHost?: string;
	locationId: string;
	locationName: string;
	unit: "metric" | "imperial";
}

export interface Config {
	customTitle: string;
	defaultTheme: string;
	customCss: string;
	weather: WeatherSettings;
	background: BackgroundConfig;
	pinAppsByDefault: boolean;
	pinCategoriesByDefault: boolean;
	/** @deprecated 兼容旧快照：等价于 hideGreeting && hideWeather */
	hideHeader: boolean;
	hideGreeting: boolean;
	hideWeather: boolean;
	useOrdering: string;
	appsSameTab: boolean;
	bookmarksSameTab: boolean;
	searchSameTab: boolean;
	hideApps: boolean;
	hideCategories: boolean;
	hideSearch: boolean;
	defaultSearchProvider: string;
	secondarySearchProvider: string;
	dockerApps: boolean;
	dockerHost: string;
	kubernetesApps: boolean;
	unpinStoppedApps: boolean;
	useAmericanDate: boolean;
	disableAutofocus: boolean;
	greetingsSchema: string;
	daySchema: string;
	monthSchema: string;
	showTime: boolean;
	isKilometer: boolean;
	weatherData: WeatherData;
	hideDate: boolean;
}
