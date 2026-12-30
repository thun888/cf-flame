import React from "react";
import { createRoot } from "react-dom/client";
import "./index.css";

import { Provider } from "react-redux";
import { store } from "./store/store";

import { App } from "./App";
import { initPWA } from "./libs/pwa";
import { ActionType } from "./store/action-types";

initPWA({
	onUpdateAvailable: () => {
		store.dispatch({
			type: ActionType.createNotification,
			payload: {
				title: "提示",
				message: "应用已更新，刷新页面后加载新版本。",
			},
		});
	},
});

const container = document.getElementById("root");
if (container) {
	createRoot(container).render(
		<Provider store={store}>
			<App />
		</Provider>,
	);
}
