import type { ActionType } from "../action-types";
import type { App, AppGroup, Category } from "../../interfaces";

export interface ImportContentAction {
	type: ActionType.importContent;
	payload: {
		apps: Array<App>;
		categories: Array<Category>;
		appGroups: Array<AppGroup>;
	};
}
