import type { GeneralForm, ThemeSettingsForm, UISettingsForm, WeatherForm } from "../../interfaces";
import { defaultWeatherSettings } from "../../libs/snapshot";

export const uiSettingsTemplate: UISettingsForm = {
	customTitle: typeof document !== "undefined" ? document.title : "Flame",
	hideGreeting: false,
	hideWeather: false,
	hideApps: false,
	hideCategories: false,
	useAmericanDate: false,
	greetingsSchema: "晚上好！;下午好！;早上好！;夜深了！",
	daySchema: "星期日;星期一;星期二;星期三;星期四;星期五;星期六",
	monthSchema: "1月;2月;3月;4月;5月;6月;7月;8月;9月;10月;11月;12月",
	showTime: false,
	hideDate: false,
	hideSearch: false,
	disableAutofocus: false,
};

export const weatherSettingsTemplate: WeatherForm = { ...defaultWeatherSettings };

export const generalSettingsTemplate: GeneralForm = {
	searchSameTab: false,
	defaultSearchProvider: "l",
	secondarySearchProvider: "d",
	pinAppsByDefault: true,
	pinCategoriesByDefault: true,
	useOrdering: "createdAt",
	appsSameTab: false,
	bookmarksSameTab: false,
};

export const themeSettingsTemplate: ThemeSettingsForm = {
	defaultTheme: "#EFFBFF;#6EE2FF;#242B33",
};
