import type { ActionType } from "../action-types";
import type { App, Category } from "../../interfaces";

export interface ImportContentAction {
	type: ActionType.importContent;
	payload: {
		apps: Array<App>;
		categories: Array<Category>;
	};
}
