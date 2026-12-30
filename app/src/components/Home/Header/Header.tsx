import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

// Redux
import { useSelector } from "react-redux";
import type { State } from "../../../store/reducers";

// CSS
import classes from "./Header.module.css";

// Components
import { WeatherWidget } from "../../Widgets/WeatherWidget/WeatherWidget";

// Utils
import { getDateTime } from "./functions/getDateTime";
import { greeter } from "./functions/greeter";

export const Header = (): JSX.Element => {
	const { hideGreeting, hideWeather, hideSearch, hideDate, showTime } = useSelector(
		(state: State) => state.config.config,
	);

	const weatherInSearchRow = hideGreeting && !hideWeather && !hideSearch;
	const showGreeting = !hideGreeting;
	const showWeatherInHeader = !hideWeather && !weatherInSearchRow;

	const [dateTime, setDateTime] = useState<string>(getDateTime());
	const [greeting, setGreeting] = useState<string>(greeter());

	useEffect(() => {
		let dateTimeInterval: ReturnType<typeof setInterval>;

		dateTimeInterval = setInterval(() => {
			setDateTime(getDateTime());
			setGreeting(greeter());
		}, 1000);

		return () => window.clearInterval(dateTimeInterval);
	}, []);

	return (
		<header className={classes.Header}>
			{(!hideDate || showTime) && <p>{dateTime}</p>}

			<Link to="/settings" className={classes.SettingsLink}>
				前往设置
			</Link>

			{showGreeting || showWeatherInHeader ? (
				<span
					className={`${classes.HeaderMain} ${!showGreeting ? classes.HeaderMainWeatherOnly : ""}`}
				>
					{showGreeting && <h1>{greeting}</h1>}
					{showWeatherInHeader && <WeatherWidget />}
				</span>
			) : null}
		</header>
	);
};
