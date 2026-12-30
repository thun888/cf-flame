import { NavLink, Link, Switch, Route } from "react-router-dom";

// Typescript
import type { Route as SettingsRoute } from "../../interfaces";

// CSS
import classes from "./Settings.module.css";

// Components
import { Themer } from "./Themer/Themer";
import { WeatherSettings } from "./WeatherSettings/WeatherSettings";
import { BackgroundSettings } from "./BackgroundSettings/BackgroundSettings";
import { UISettings } from "./UISettings/UISettings";
import { AppDetails } from "./AppDetails/AppDetails";
import { StyleSettings } from "./StyleSettings/StyleSettings";
import { GeneralSettings } from "./GeneralSettings/GeneralSettings";
import { SyncSettings } from "./SyncSettings/SyncSettings";
import { AiImportSettings } from "./AiImportSettings/AiImportSettings";

// UI
import { Container, Headline } from "../UI";

// Data
import clientRoutes from "./settings.json";

export const Settings = (): JSX.Element => {
	const routes = clientRoutes.routes;

	const tabs = routes;

	return (
		<Container>
			<Headline title="设置" subtitle={<Link to="/">返回主页</Link>} />
			<div className={classes.Settings}>
				{/* NAVIGATION MENU */}
				<nav className={classes.SettingsNav}>
					{tabs.map(({ name, dest }: SettingsRoute, idx) => (
						<NavLink
							className={classes.SettingsNavLink}
							activeClassName={classes.SettingsNavLinkActive}
							exact
							to={dest}
							key={idx}
						>
							{name}
						</NavLink>
					))}
				</nav>

				{/* ROUTES */}
				<section className={classes.SettingsContent}>
					<Switch>
						<Route exact path="/settings" component={Themer} />
						<Route path="/settings/background" component={BackgroundSettings} />
						<Route path="/settings/weather" component={WeatherSettings} />
						<Route path="/settings/general" component={GeneralSettings} />
						<Route path="/settings/interface" component={UISettings} />
						<Route path="/settings/sync" component={SyncSettings} />
						<Route path="/settings/ai-import" component={AiImportSettings} />
						<Route path="/settings/css" component={StyleSettings} />
						<Route path="/settings/app" component={AppDetails} />
					</Switch>
				</section>
			</div>
		</Container>
	);
};
