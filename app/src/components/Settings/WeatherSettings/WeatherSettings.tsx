import type { ChangeEvent, FormEvent } from "react";
import { useState, useEffect } from "react";

// Redux
import { useDispatch, useSelector } from "react-redux";
import { bindActionCreators } from "redux";
import { actionCreators } from "../../../store";
import type { State } from "../../../store/reducers";

// Typescript
import type { WeatherSettings as WeatherSettingsModel, WeatherData } from "../../../interfaces";

// UI
import { InputGroup, Button, SettingsHeadline } from "../../UI";

// Libs
import { defaultWeatherSettings } from "../../../libs/snapshot";
import {
	fetchWeatherNow,
	lookupCity,
	normalizeApiHost,
	weatherErrorMessage,
} from "../../../libs/weather";
import type { CityLocation } from "../../../libs/weather";

// CSS
import classes from "./WeatherSettings.module.css";

const LOCATION_RE = /^\d{6,9}$/;

export const WeatherSettings = (): JSX.Element => {
	const { config } = useSelector((state: State) => state.config);

	const dispatch = useDispatch();
	const { createNotification, updateConfig } = bindActionCreators(actionCreators, dispatch);

	const [formData, setFormData] = useState<WeatherSettingsModel>({
		...defaultWeatherSettings,
		...config.weather,
	});
	const [weatherData, setWeatherData] = useState<WeatherData>(config.weatherData);
	const [cityQuery, setCityQuery] = useState("");
	const [results, setResults] = useState<Array<CityLocation>>([]);
	const [searching, setSearching] = useState(false);
	const [noResultMessage, setNoResultMessage] = useState<string | null>(null);

	// Reload form when synced config changes.
	useEffect(() => {
		setFormData({ ...defaultWeatherSettings, ...config.weather });
		setWeatherData(config.weatherData);
	}, [config.weather, config.weatherData]);

	const inputChangeHandler = (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
		const { name, value } = e.target;
		if (name === "enabled") {
			setFormData({ ...formData, enabled: value === "1" });
		} else if (name === "unit") {
			setFormData({ ...formData, unit: value === "imperial" ? "imperial" : "metric" });
		} else {
			setFormData({ ...formData, [name]: value });
		}
	};

	const handleSearchCity = async () => {
		if (searching) {
			return;
		}
		if (!cityQuery.trim()) {
			createNotification({ title: "错误", message: "请先输入城市名称" });
			return;
		}
		if (!formData.apiKey.trim()) {
			createNotification({
				title: "错误",
				message: "搜索城市前需要先填写和风天气 API Key",
			});
			return;
		}
		setSearching(true);
		setNoResultMessage(null);
		const query = cityQuery.trim();
		try {
			const result = await lookupCity(query, {
				apiKey: formData.apiKey,
				apiHost: formData.apiHost,
			});
			if (result.ok) {
				setResults(result.locations);
				if (!result.locations.length) {
					setNoResultMessage(
						`未找到与“${query}”匹配的城市，请尝试更完整的城市名，或手动填写 Location ID。`,
					);
				}
			} else if (result.error === "WX_NO_RESULT") {
				setResults([]);
				setNoResultMessage(
					`未找到与“${query}”匹配的城市，请尝试更完整的城市名，或手动填写 Location ID。`,
				);
			} else {
				setResults([]);
				createNotification({ title: "错误", message: weatherErrorMessage(result.error) });
			}
		} finally {
			setSearching(false);
		}
	};

	const selectCity = (loc: CityLocation) => {
		const label = [loc.name, loc.adm1, loc.country].filter(Boolean).join(" · ");
		setFormData({
			...formData,
			locationId: loc.id,
			locationName: label,
		});
		setCityQuery(loc.name);
		setResults([]);
		setNoResultMessage(null);
	};

	const formSubmitHandler = async (e: FormEvent) => {
		e.preventDefault();

		const apiHost = (formData.apiHost ?? "").trim();
		if (apiHost && normalizeApiHost(apiHost) === null) {
			createNotification({
				title: "错误",
				message: "API Host 必须是有效的 qweatherapi.com 专属域名或 api.qweather.com",
			});
			return;
		}

		const next: WeatherSettingsModel = {
			...formData,
			apiKey: formData.apiKey.trim(),
			apiHost,
			locationId: formData.locationId.trim(),
			locationName: formData.locationName.trim(),
		};

		if (next.enabled) {
			if (!next.apiKey) {
				createNotification({ title: "错误", message: "请填写和风天气 API Key" });
				return;
			}
			if (!LOCATION_RE.test(next.locationId)) {
				createNotification({
					title: "错误",
					message: "请搜索城市，或填写 6-9 位数字的 Location ID",
				});
				return;
			}
		}

		updateConfig({ weather: next, weatherData } as never);

		if (next.enabled) {
			const result = await fetchWeatherNow(next);
			if (result.ok) {
				createNotification({ title: "成功", message: "天气数据已更新" });
			} else {
				createNotification({ title: "错误", message: weatherErrorMessage(result.error) });
			}
		}
	};

	return (
		<form onSubmit={(e) => formSubmitHandler(e)}>
			<SettingsHeadline text="和风天气（QWeather）" />
			<InputGroup>
				<label htmlFor="enabled">启用天气小组件</label>
				<select
					id="enabled"
					name="enabled"
					value={formData.enabled ? 1 : 0}
					onChange={(e) => inputChangeHandler(e)}
				>
					<option value={1}>开启</option>
					<option value={0}>关闭</option>
				</select>
			</InputGroup>

			<InputGroup>
				<label htmlFor="apiKey">和风天气 API Key</label>
				<input
					type="password"
					id="apiKey"
					name="apiKey"
					placeholder="输入你的和风天气 API Key"
					autoComplete="off"
					value={formData.apiKey}
					onChange={(e) => inputChangeHandler(e)}
				/>
				<span>保存在同步快照中。请在和风天气控制台获取 API Key 与 API Host。</span>
			</InputGroup>

			<InputGroup>
				<label htmlFor="apiHost">API Host</label>
				<input
					type="text"
					id="apiHost"
					name="apiHost"
					placeholder="h2a9cf3mhs.xy.qweatherapi.com"
					value={formData.apiHost ?? ""}
					onChange={(e) => inputChangeHandler(e)}
				/>
				<span>
					在 和风天气控制台 → 设置 中复制你的 API Host（形如
					h2a9cf3mhs.xy.qweatherapi.com）。城市搜索（GeoAPI）必须填写专属 API
					Host；留空仅使用公共域名 devapi.qweather.com，GeoAPI 会返回 404。
				</span>
			</InputGroup>

			<SettingsHeadline text="地理位置" />
			<InputGroup>
				<label htmlFor="cityQuery">搜索城市</label>
				<div className={classes.CitySearchRow}>
					<input
						type="text"
						id="cityQuery"
						name="cityQuery"
						placeholder="输入城市名，例如：广州"
						value={cityQuery}
						onChange={(e) => {
							setCityQuery(e.target.value);
							setNoResultMessage(null);
						}}
						onKeyDown={(e) => {
							if (e.key === "Enter") {
								e.preventDefault();
								void handleSearchCity();
							} else if (e.key === "Escape") {
								setResults([]);
							}
						}}
					/>
					<Button
						type="button"
						click={() => {
							void handleSearchCity();
						}}
					>
						{searching ? "搜索中…" : "搜索城市"}
					</Button>
				</div>
				{noResultMessage && (
					<div className={classes.NoResults} role="status">
						{noResultMessage}
					</div>
				)}
				{results.length > 0 && (
					<div className={classes.ResultsPanel}>
						<div className={classes.ResultsMeta}>找到 {results.length} 个结果，点击选择</div>
						<div className={classes.ResultsList} role="listbox" aria-label="城市搜索结果">
							{results.map((loc) => {
								const region = [
									loc.adm2 && loc.adm2 !== loc.name ? loc.adm2 : "",
									loc.adm1,
									loc.country,
								]
									.filter(Boolean)
									.join(" · ");
								const selected = loc.id === formData.locationId;
								return (
									<button
										key={loc.id}
										type="button"
										role="option"
										aria-selected={selected}
										className={`${classes.ResultItem} ${
											selected ? classes.ResultItemSelected : ""
										}`}
										onClick={() => selectCity(loc)}
									>
										<span className={classes.ResultMain}>
											<span className={classes.ResultName}>{loc.name}</span>
											{region && <span className={classes.ResultRegion}>{region}</span>}
										</span>
										<span className={classes.ResultId}>{loc.id}</span>
									</button>
								);
							})}
						</div>
					</div>
				)}
			</InputGroup>

			<InputGroup>
				<label htmlFor="locationName">地点名称</label>
				<input
					type="text"
					id="locationName"
					name="locationName"
					placeholder="北京"
					value={formData.locationName}
					onChange={(e) => inputChangeHandler(e)}
				/>
			</InputGroup>

			<InputGroup>
				<label htmlFor="locationId">Location ID</label>
				<input
					type="text"
					id="locationId"
					name="locationId"
					placeholder="101010100"
					value={formData.locationId}
					onChange={(e) => inputChangeHandler(e)}
				/>
				<span>
					仅限 6-9 位数字，用于 <code>/v7/weather/now?location=...</code>。如果城市搜索被 CORS
					拦截，可手动填写。
				</span>
			</InputGroup>

			<SettingsHeadline text="其他" />
			<InputGroup>
				<label htmlFor="unit">温度单位</label>
				<select id="unit" name="unit" value={formData.unit} onChange={(e) => inputChangeHandler(e)}>
					<option value="metric">摄氏度（°C）</option>
					<option value="imperial">华氏度（°F）</option>
				</select>
			</InputGroup>

			<InputGroup>
				<label htmlFor="weatherData">附加天气数据</label>
				<select
					id="weatherData"
					name="weatherData"
					value={weatherData}
					onChange={(e) => setWeatherData(e.target.value as WeatherData)}
				>
					<option value="cloud">云量</option>
					<option value="humidity">湿度</option>
				</select>
			</InputGroup>

			<Button>保存更改</Button>
		</form>
	);
};
