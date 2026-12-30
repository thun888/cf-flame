import type { Dispatch } from "redux";
import type {
	DeleteQueryAction,
	FetchQueriesAction,
	GetConfigAction,
	UpdateQueryAction,
} from "../actions/config";
import { AddQueryAction, UpdateConfigAction } from "../actions/config";
import type { ApiResponse } from "../../interfaces";
import type { Config, Query } from "../../interfaces";
import { ActionType } from "../action-types";
import { storeUIConfig } from "../../utility";
import type { ConfigFormData } from "../../types";
import { normalizeConfig } from "../../libs/snapshot";
import { createNotification } from "./notification";
import type { State } from "../reducers";

const keys: Array<keyof Config> = [
	"useAmericanDate",
	"greetingsSchema",
	"daySchema",
	"monthSchema",
	"showTime",
	"hideDate",
];

function applyUIConfig(config: Config): void {
	if (typeof document !== "undefined") {
		document.title = config.customTitle || "Flame";
	}
	for (const key of keys) {
		try {
			storeUIConfig(key, config);
		} catch {
			// ignore storage errors
		}
	}
}

export const getConfig = () => (dispatch: Dispatch<GetConfigAction>, getState: () => State) => {
	const config = getState().config.config;
	applyUIConfig(config);
	dispatch({
		type: ActionType.getConfig,
		payload: config,
	});
};

export const updateConfig =
	(formData: ConfigFormData, options?: { silent?: boolean }) =>
	(dispatch: any, getState: () => State) => {
		const current = getState().config.config;
		const patch = formData as Partial<Config>;
		const merged = normalizeConfig({
			...current,
			...patch,
			weather: patch.weather ? { ...current.weather, ...patch.weather } : current.weather,
		});

		dispatch({
			type: ActionType.updateConfig,
			payload: merged,
		});

		applyUIConfig(merged);

		if (!options?.silent) {
			dispatch(createNotification({ title: "成功", message: "设置已更新" }));
		}
	};

export const fetchQueries =
	() => (dispatch: Dispatch<FetchQueriesAction>, getState: () => State) => {
		dispatch({
			type: ActionType.fetchQueries,
			payload: getState().config.customQueries,
		});
	};

export const addQuery = (query: Query) => (dispatch: any, getState: () => State) => {
	if (!query.name.trim() || !query.prefix.trim() || !query.template.trim()) {
		dispatch(createNotification({ title: "错误", message: "搜索引擎的所有字段均为必填" }));
		return;
	}
	const existing = getState().config.customQueries;
	if (existing.some((q) => q.prefix === query.prefix)) {
		dispatch(createNotification({ title: "错误", message: "该前缀的搜索引擎已存在" }));
		return;
	}
	dispatch({
		type: ActionType.addQuery,
		payload: query,
	});
};

export const deleteQuery =
	(prefix: string) => (dispatch: Dispatch<DeleteQueryAction>, getState: () => State) => {
		const remaining = getState().config.customQueries.filter((q) => q.prefix !== prefix);
		dispatch({
			type: ActionType.deleteQuery,
			payload: remaining,
		});
	};

export const updateQuery =
	(query: Query, oldPrefix: string) =>
	(dispatch: Dispatch<UpdateQueryAction>, getState: () => State) => {
		const updated = getState().config.customQueries.map((q) =>
			q.prefix === oldPrefix ? query : q,
		);
		dispatch({
			type: ActionType.updateQuery,
			payload: updated,
		});
	};

export type { ApiResponse };
