import classes from "./AppGrid.module.css";
import { Link } from "react-router-dom";
import type { App } from "../../../interfaces/App";

import { AppCard } from "../AppCard/AppCard";
import { Message } from "../../UI";

interface Props {
	apps: Array<App>;
	totalApps?: number;
	searching: boolean;
}

export const AppGrid = (props: Props): JSX.Element => {
	let apps: JSX.Element;

	if (props.searching || props.apps.length) {
		if (!props.apps.length) {
			apps = <Message>没有符合搜索条件的应用</Message>;
		} else {
			apps = (
				<div className={classes.AppGrid}>
					{props.apps.map((app: App): JSX.Element => {
						return <AppCard key={app.id} app={app} />;
					})}
				</div>
			);
		}
	} else {
		if (props.totalApps) {
			apps = (
				<Message>
					尚无置顶应用。你可以前往 <Link to="/applications">应用</Link> 页面将应用置顶
				</Message>
			);
		} else {
			apps = (
				<Message>
					还没有任何应用。你可以前往 <Link to="/applications">应用</Link> 页面添加
				</Message>
			);
		}
	}

	return apps;
};
