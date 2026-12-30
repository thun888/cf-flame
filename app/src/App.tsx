import { useEffect, useState } from "react";
import { BrowserRouter, Route, Switch } from "react-router-dom";
import "external-svg-loader";

// Redux
import { useSelector } from "react-redux";
import { useDispatch } from "./store/hooks";
import { autoLogin, createNotification } from "./store/action-creators";
import { store } from "./store";
import type { State } from "./store/reducers";

// Libs
import { bootstrapLocalData } from "./libs/bootstrap";
import { syncEngine } from "./libs/syncEngine";

// Routes
import { Home } from "./components/Home/Home";
import { Apps } from "./components/Apps/Apps";
import { Settings } from "./components/Settings/Settings";
import { Bookmarks } from "./components/Bookmarks/Bookmarks";
import { NotificationCenter } from "./components/NotificationCenter/NotificationCenter";
import { BackgroundHost } from "./backgrounds/BackgroundHost";

export const App = (): JSX.Element => {
	const { config } = useSelector((state: State) => state.config);
	const dispatch = useDispatch();
	const [booted, setBooted] = useState(false);

	// Local-first bootstrap: IndexedDB → migration → store → sync engine.
	useEffect(() => {
		let cancelled = false;

		const run = async () => {
			await syncEngine.init(store as any);
			const result = await bootstrapLocalData();
			await syncEngine.hydrateFromSnapshot(result.snapshot);
			// Resolves after optimistic auth state is restored (network check runs in background).
			await dispatch(autoLogin());
			if (cancelled) {
				return;
			}
			setBooted(true);

			if (result.migrationError) {
				dispatch(
					createNotification({
						title: "错误",
						message: `本地数据迁移失败：${result.migrationError}。原数据已备份到冲突记录。`,
					}),
				);
			}
		};

		void run();

		return () => {
			cancelled = true;
		};
	}, []);

	// Inject custom CSS from snapshot config (text-only style element).
	useEffect(() => {
		let style = document.getElementById("flame-custom-css") as HTMLStyleElement | null;
		if (!style) {
			style = document.createElement("style");
			style.id = "flame-custom-css";
			document.head.append(style);
		}
		style.textContent = config.customCss || "";
	}, [config.customCss]);

	useEffect(() => {
		if (config.customTitle) {
			document.title = config.customTitle;
		}
	}, [config.customTitle]);

	if (!booted) {
		return <div />;
	}

	return (
		<>
			<BrowserRouter>
				<BackgroundHost />
				<Switch>
					<Route exact path="/" component={Home} />
					<Route path="/settings" component={Settings} />
					<Route path="/applications" component={Apps} />
					<Route path="/bookmarks" component={Bookmarks} />
				</Switch>
			</BrowserRouter>
			<NotificationCenter />
		</>
	);
};
