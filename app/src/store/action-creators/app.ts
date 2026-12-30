import { ActionType } from "../action-types";
import type { Dispatch } from "redux";
import type { App, AppGroup, NewApp } from "../../interfaces";
import type { GetAppGroupsAction, GetAppsAction, SetEditAppAction } from "../actions/app";
import {
	AddAppAction,
	AddAppGroupAction,
	DeleteAppAction,
	DeleteAppGroupAction,
	PinAppAction,
	ReorderAppGroupsAction,
	ReorderAppsAction,
	UpdateAppAction,
	UpdateAppGroupAction,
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
						groupId: formData.groupId ?? "",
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
		const groupId = state.apps.groups.some((group) => group.id === parsed.groupId)
			? parsed.groupId
			: "";
		const app: App = {
			id: newId(),
			name: parsed.name,
			url: parsed.url,
			icon: parsed.icon,
			description: parsed.description,
			groupId,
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
						groupId: formData.groupId ?? "",
						isPublic: formData.isPublic,
					};
		const groupId = getState().apps.groups.some((group) => group.id === parsed.groupId)
			? parsed.groupId
			: "";
		const updated: App = {
			...existing,
			...parsed,
			groupId,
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

const groupNameExists = (groups: Array<AppGroup>, name: string, exceptId?: string): boolean =>
	groups.some(
		(group) =>
			group.id !== exceptId && group.name.trim().toLowerCase() === name.trim().toLowerCase(),
	);

export const getAppGroups =
	() => (dispatch: Dispatch<GetAppGroupsAction>, getState: () => State) => {
		dispatch({
			type: ActionType.getAppGroupsSuccess,
			payload: getState().apps.groups,
		});
	};

export const addAppGroup = (name: string) => (dispatch: any, getState: () => State) => {
	const trimmed = name.trim();
	if (!trimmed) {
		dispatch(createNotification({ title: "错误", message: "请填写分组名称" }));
		return;
	}
	if (trimmed.length > 100) {
		dispatch(createNotification({ title: "错误", message: "分组名称不能超过 100 个字符" }));
		return;
	}
	const state = getState();
	if (groupNameExists(state.apps.groups, trimmed)) {
		dispatch(createNotification({ title: "错误", message: "已存在同名分组" }));
		return;
	}
	const now = new Date().toISOString();
	const group: AppGroup = {
		id: newId(),
		name: trimmed,
		orderId: nextOrder(state.apps.groups),
		createdAt: now,
		updatedAt: now,
	};
	dispatch({
		type: ActionType.addAppGroup,
		payload: group,
	});
	dispatch(createNotification({ title: "成功", message: `分组“${trimmed}”已创建` }));
};

export const updateAppGroup =
	(id: string, name: string) => (dispatch: any, getState: () => State) => {
		const state = getState();
		const existing = state.apps.groups.find((group) => group.id === id);
		if (!existing) {
			dispatch(createNotification({ title: "错误", message: "未找到该分组" }));
			return;
		}
		const trimmed = name.trim();
		if (!trimmed) {
			dispatch(createNotification({ title: "错误", message: "请填写分组名称" }));
			return;
		}
		if (trimmed.length > 100) {
			dispatch(createNotification({ title: "错误", message: "分组名称不能超过 100 个字符" }));
			return;
		}
		if (groupNameExists(state.apps.groups, trimmed, id)) {
			dispatch(createNotification({ title: "错误", message: "已存在同名分组" }));
			return;
		}
		const updated: AppGroup = {
			...existing,
			name: trimmed,
			updatedAt: new Date().toISOString(),
		};
		dispatch({
			type: ActionType.updateAppGroup,
			payload: updated,
		});
		dispatch(createNotification({ title: "成功", message: `分组“${trimmed}”已更新` }));
	};

export const deleteAppGroup = (id: string) => (dispatch: any, getState: () => State) => {
	const existing = getState().apps.groups.find((group) => group.id === id);
	if (!existing) {
		return;
	}
	dispatch({
		type: ActionType.deleteAppGroup,
		payload: id,
	});
	dispatch(
		createNotification({
			title: "成功",
			message: `分组“${existing.name}”已删除，组内应用已移到未分组`,
		}),
	);
};

export const reorderAppGroups = (groups: Array<AppGroup>) => (dispatch: any) => {
	const now = new Date().toISOString();
	const updated = groups.map((group, index) => ({
		...group,
		orderId: index + 1,
		updatedAt: now,
	}));
	dispatch({
		type: ActionType.reorderAppGroups,
		payload: updated,
	});
};
