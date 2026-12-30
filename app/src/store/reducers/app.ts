import { ActionType } from "../action-types";
import type { Action } from "../actions/index";
import type { App, AppGroup } from "../../interfaces";
import { sortData } from "../../utility/sortData";

interface AppsState {
	loading: boolean;
	apps: Array<App>;
	groups: Array<AppGroup>;
	errors: string | undefined;
	appInUpdate: App | null;
}

const initialState: AppsState = {
	loading: true,
	apps: [],
	groups: [],
	errors: undefined,
	appInUpdate: null,
};

export const appsReducer = (state: AppsState = initialState, action: Action): AppsState => {
	switch (action.type) {
		case ActionType.getApps: {
			return {
				...state,
				loading: true,
				errors: undefined,
			};
		}

		case ActionType.getAppsSuccess: {
			return {
				...state,
				loading: false,
				apps: action.payload || [],
			};
		}

		case ActionType.pinApp: {
			const appIdx = state.apps.findIndex((app) => app.id === action.payload.id);

			return {
				...state,
				apps: [...state.apps.slice(0, appIdx), action.payload, ...state.apps.slice(appIdx + 1)],
			};
		}

		case ActionType.addAppSuccess: {
			return {
				...state,
				apps: [...state.apps, action.payload],
			};
		}

		case ActionType.deleteApp: {
			return {
				...state,
				apps: [...state.apps].filter((app) => app.id !== action.payload),
			};
		}

		case ActionType.updateApp: {
			const appIdx = state.apps.findIndex((app) => app.id === action.payload.id);

			return {
				...state,
				apps: [...state.apps.slice(0, appIdx), action.payload, ...state.apps.slice(appIdx + 1)],
			};
		}

		case ActionType.reorderApps: {
			return {
				...state,
				apps: action.payload,
			};
		}

		case ActionType.sortApps: {
			return {
				...state,
				apps: sortData<App>(state.apps, action.payload),
			};
		}

		case ActionType.setEditApp: {
			return {
				...state,
				appInUpdate: action.payload,
			};
		}

		case ActionType.getAppGroupsSuccess: {
			return {
				...state,
				groups: action.payload || [],
			};
		}

		case ActionType.addAppGroup: {
			return {
				...state,
				groups: [...state.groups, action.payload],
			};
		}

		case ActionType.updateAppGroup: {
			return {
				...state,
				groups: state.groups.map((group) =>
					group.id === action.payload.id ? action.payload : group,
				),
			};
		}

		case ActionType.deleteAppGroup: {
			return {
				...state,
				groups: state.groups.filter((group) => group.id !== action.payload),
				apps: state.apps.map((app) =>
					app.groupId === action.payload ? { ...app, groupId: "" } : app,
				),
			};
		}

		case ActionType.reorderAppGroups: {
			return {
				...state,
				groups: action.payload,
			};
		}

		case ActionType.importContent: {
			return {
				...state,
				loading: false,
				apps: action.payload.apps,
				groups: action.payload.appGroups,
			};
		}

		default:
			return state;
	}
};
