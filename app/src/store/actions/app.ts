import type { ActionType } from "../action-types";
import type { App } from "../../interfaces";

export interface GetAppsAction<T> {
	type: ActionType.getApps | ActionType.getAppsSuccess | ActionType.getAppsError;
	payload: T;
}
export interface PinAppAction {
	type: ActionType.pinApp;
	payload: App;
}

export interface AddAppAction {
	type: ActionType.addAppSuccess;
	payload: App;
}
export interface DeleteAppAction {
	type: ActionType.deleteApp;
	payload: string;
}

export interface UpdateAppAction {
	type: ActionType.updateApp;
	payload: App;
}

export interface ReorderAppsAction {
	type: ActionType.reorderApps;
	payload: Array<App>;
}

export interface SortAppsAction {
	type: ActionType.sortApps;
	payload: string;
}

export interface SetEditAppAction {
	type: ActionType.setEditApp;
	payload: App | null;
}
