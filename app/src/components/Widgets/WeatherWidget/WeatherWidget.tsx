import { useState, useEffect } from "react";

import { useSelector } from "react-redux";

import classes from "./WeatherWidget.module.css";

import { WeatherIcon } from "../../UI";
import type { State } from "../../../store/reducers";
import type { BackgroundWeatherSnapshot } from "../../../backgrounds/contract";

import { weatherService } from "../../../libs/weatherService";
import { WEATHER_CACHE_TTL_MS } from "../../../constants";

export const WeatherWidget = (): JSX.Element | null => {
	const { config } = useSelector((state: State) => state.config);
	const weatherCfg = config.weather;

	const [state, setState] = useState<BackgroundWeatherSnapshot | null>(null);
	const [nowTick, setNowTick] = useState<number>(Date.now());

	const settingsKey = JSON.stringify(weatherCfg);

	useEffect(() => {
		let cancelled = false;
		let timer: ReturnType<typeof setInterval> | null = null;

		weatherService.configure(weatherCfg);
		const update = (snapshot: BackgroundWeatherSnapshot | null) => {
			if (!cancelled) {
				setState(snapshot);
			}
		};
		const unsubscribe = weatherService.subscribe(update);
		update(weatherService.getSnapshot());

		const enabled = Boolean(
			weatherCfg.enabled && weatherCfg.apiKey.trim() && weatherCfg.locationId,
		);
		if (enabled) {
			void weatherService.refresh();
			timer = setInterval(() => {
				void weatherService.refresh();
			}, WEATHER_CACHE_TTL_MS);
		}

		return () => {
			cancelled = true;
			unsubscribe();
			if (timer) {
				clearInterval(timer);
			}
		};
	}, [settingsKey]);

	useEffect(() => {
		const tick = setInterval(() => setNowTick(Date.now()), 30_000);
		return () => clearInterval(tick);
	}, []);

	if (!state) {
		return null;
	}

	const { weather, stale, fetchedAt } = state;
	const ageMinutes = Math.max(0, Math.floor((nowTick - fetchedAt) / 60_000));
	const isImperial = state.unit === "imperial";

	return (
		<div className={classes.WeatherWidget}>
			<div className={classes.WeatherIcon}>
				<WeatherIcon weatherStatusCode={weather.conditionCode} isDay={weather.isDay} />
			</div>
			<div className={classes.WeatherDetails}>
				{isImperial ? (
					<span>{Math.round(weather.tempF)}°F</span>
				) : (
					<span>{Math.round(weather.tempC)}°C</span>
				)}

				<span>{weather[config.weatherData]}%</span>

				{stale && (
					<span
						style={{ fontSize: "10px", opacity: 0.65, borderBottom: "none", paddingTop: "2px" }}
						title="正在显示缓存的天气数据"
					>
						更新于 {ageMinutes} 分钟前
					</span>
				)}
			</div>
		</div>
	);
};
