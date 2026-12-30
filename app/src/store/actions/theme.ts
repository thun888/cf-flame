import type { ActionType } from "../action-types";
import type { Theme, ThemeColors } from "../../interfaces";

export interface SetThemeAction {
	type: ActionType.setTheme;
	payload: ThemeColors;
}

export interface FetchThemesAction {
	type: ActionType.fetchThemes;
	payload: Array<Theme>;
}

export interface AddThemeAction {
	type: ActionType.addTheme;
	payload: Theme;
}

export interface DeleteThemeAction {
	type: ActionType.deleteTheme;
	payload: Array<Theme>;
}

export interface UpdateThemeAction {
	type: ActionType.updateTheme;
	payload: Array<Theme>;
}

export interface EditThemeAction {
	type: ActionType.editTheme;
	payload: Theme | null;
}
