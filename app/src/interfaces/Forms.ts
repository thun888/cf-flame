import type { WeatherData, WeatherSettings } from "./Config";

export type WeatherForm = WeatherSettings;

export interface GeneralForm {
	defaultSearchProvider: string;
	secondarySearchProvider: string;
	searchSameTab: boolean;
	pinAppsByDefault: boolean;
	pinCategoriesByDefault: boolean;
	useOrdering: string;
	appsSameTab: boolean;
	bookmarksSameTab: boolean;
}

export interface UISettingsForm {
	customTitle: string;
	hideGreeting: boolean;
	hideWeather: boolean;
	hideApps: boolean;
	hideCategories: boolean;
	useAmericanDate: boolean;
	greetingsSchema: string;
	daySchema: string;
	monthSchema: string;
	showTime: boolean;
	hideDate: boolean;
	hideSearch: boolean;
	disableAutofocus: boolean;
}

export interface ThemeSettingsForm {
	defaultTheme: string;
}

export interface WeatherExtraForm {
	weatherData: WeatherData;
}
