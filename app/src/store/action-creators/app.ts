import { ActionType } from "../action-types";
import type { Dispatch } from "redux";
import type { App, NewApp } from "../../interfaces";
import type { GetAppsAction, SetEditAppAction } from "../actions/app";
import {
	AddAppAction,
	DeleteAppAction,
	PinAppAction,
	ReorderAppsAction,
	UpdateAppAction,
} from "../actions/app";
import { newId } from "../../libs/ids";
import { parseAppFormData } from "../../libs/formData";
import { createNotification } from "./notification";
import type { State } from "../reducers";

const nextOrder = (apps: Array<{ orderId: number }>): number =>
	apps.reduce((max, item) => Math.max(max, item.orderId ?? 0), 0) + 1;

export const getApps =
	() => (dispatch: Dispatch<GetAppsAction<undefined | Array<App>>>, getState: () => State) => {
		dispatch({
			type: ActionType.getAppsSuccess,
			payload: getState().apps.apps,
		});
	};

export const pinApp = (app: App) => (dispatch: any) => {
	const updated: App = {
		...app,
		isPinned: !app.isPinned,
		updatedAt: new Date().toISOString(),
	};

	dispatch({
		type: ActionType.pinApp,
		payload: updated,
	});

	const status = app.isPinned ? "已取消主页置顶" : "已置顶到主页";

	dispatch(
		createNotification({
			title: "成功",
			message: `应用 ${app.name} ${status}`,
		}),
	);
};

export const addApp =
	(formData: NewApp | FormData) => async (dispatch: any, getState: () => State) => {
		const parsed =
			formData instanceof FormData
				? await parseAppFormData(formData)
				: {
						name: formData.name.trim(),
						url: formData.url.trim(),
						icon: formData.icon,
						description: formData.description ?? "",
						isPublic: formData.isPublic,
					};

		if (!parsed.name || !parsed.url || !parsed.icon) {
			dispatch(
				createNotification({
					title: "错误",
					message: "名称、网址和图标不能为空",
				}),
			);
			return;
		}

		const state = getState();
		const now = new Date().toISOString();
		const app: App = {
			id: newId(),
			name: parsed.name,
			url: parsed.url,
			icon: parsed.icon,
			description: parsed.description,
			isPublic: parsed.isPublic,
			isPinned: state.config.config.pinAppsByDefault,
			orderId: nextOrder(state.apps.apps),
			createdAt: now,
			updatedAt: now,
		};

		dispatch({
			type: ActionType.addAppSuccess,
			payload: app,
		});
		dispatch(createNotification({ title: "成功", message: "应用已添加" }));
		dispatch(sortApps());
	};

export const deleteApp = (id: string) => (dispatch: any) => {
	dispatch({
		type: ActionType.deleteApp,
		payload: id,
	});
	dispatch(createNotification({ title: "成功", message: "应用已删除" }));
};

export const updateApp =
	(id: string, formData: NewApp | FormData) => async (dispatch: any, getState: () => State) => {
		const existing = getState().apps.apps.find((app) => app.id === id);
		if (!existing) {
			return;
		}
		const parsed =
			formData instanceof FormData
				? await parseAppFormData(formData)
				: {
						name: formData.name.trim(),
						url: formData.url.trim(),
						icon: formData.icon,
						description: formData.description ?? "",
						isPublic: formData.isPublic,
					};
		const updated: App = {
			...existing,
			...parsed,
			updatedAt: new Date().toISOString(),
		};
		dispatch({
			type: ActionType.updateApp,
			payload: updated,
		});
		dispatch(createNotification({ title: "成功", message: "应用已更新" }));
		dispatch(sortApps());
	};

export const reorderApps = (apps: Array<App>) => (dispatch: any) => {
	const now = new Date().toISOString();
	const updated = apps.map((app, index) => ({
		...app,
		orderId: index + 1,
		updatedAt: now,
	}));
	dispatch({
		type: ActionType.reorderApps,
		payload: updated,
	});
};

export const sortApps = () => (dispatch: any, getState: () => State) => {
	dispatch({
		type: ActionType.sortApps,
		payload: getState().config.config.useOrdering,
	});
};

export const setEditApp = (app: App | null) => (dispatch: Dispatch<SetEditAppAction>) => {
	dispatch({
		type: ActionType.setEditApp,
		payload: app,
	});
};
