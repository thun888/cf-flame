import type { Dispatch } from "redux";
import type {
	EditThemeAction,
	FetchThemesAction,
	SetThemeAction,
	UpdateThemeAction,
} from "../actions/theme";
import { AddThemeAction, DeleteThemeAction } from "../actions/theme";
import { ActionType } from "../action-types";
import type { Theme, ThemeColors } from "../../interfaces";
import { parseThemeToPAB } from "../../utility";
import { BUILTIN_THEMES } from "../../constants/themes";
import { createNotification } from "./notification";
import type { State } from "../reducers";

export const setTheme =
	(colors: ThemeColors, remeberTheme: boolean = true) =>
	(dispatch: Dispatch<SetThemeAction>) => {
		if (remeberTheme) {
			try {
				localStorage.setItem("theme", parseThemeToPAB(colors));
			} catch {
				// ignore storage failures
			}
		}

		for (const [key, value] of Object.entries(colors)) {
			document.body.style.setProperty(`--color-${key}`, value);
		}

		dispatch({
			type: ActionType.setTheme,
			payload: colors,
		});
	};

export const fetchThemes = () => (dispatch: Dispatch<FetchThemesAction>, getState: () => State) => {
	const userThemes = getState().theme.userThemes;
	dispatch({
		type: ActionType.fetchThemes,
		payload: [...BUILTIN_THEMES, ...userThemes],
	});
};

export const addTheme = (theme: Theme) => (dispatch: any, getState: () => State) => {
	if (!theme.name.trim()) {
		dispatch(createNotification({ title: "错误", message: "请填写主题名称" }));
		return;
	}
	const exists = getState().theme.userThemes.some((t) => t.name === theme.name);
	if (exists) {
		dispatch(createNotification({ title: "错误", message: "已存在同名主题" }));
		return;
	}
	dispatch({
		type: ActionType.addTheme,
		payload: theme,
	});
	dispatch(createNotification({ title: "成功", message: "主题已添加" }));
};

export const deleteTheme = (name: string) => (dispatch: any, getState: () => State) => {
	const remaining = getState().theme.userThemes.filter((t) => t.name !== name);
	dispatch({
		type: ActionType.deleteTheme,
		payload: remaining,
	});
	dispatch(createNotification({ title: "成功", message: "主题已删除" }));
};

export const editTheme = (theme: Theme | null) => (dispatch: Dispatch<EditThemeAction>) => {
	dispatch({
		type: ActionType.editTheme,
		payload: theme,
	});
};

export const updateTheme =
	(theme: Theme, originalName: string) =>
	(dispatch: Dispatch<UpdateThemeAction>, getState: () => State) => {
		const updated = getState().theme.userThemes.map((t) => (t.name === originalName ? theme : t));
		dispatch({
			type: ActionType.updateTheme,
			payload: updated,
		});
	};
