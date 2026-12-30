import type { Middleware } from "redux";
import { bus } from "../../libs/bus";
import { repository } from "../../libs/repository";
import { buildSnapshotFromState } from "../../libs/syncEngine";
import { ActionType } from "../action-types";
import type { State } from "../reducers";

/**
 * Structural actions only. Transient UI state (edit targets, notifications,
 * theme previews, auth state) never enters IndexedDB or triggers sync.
 */
const PERSISTED_ACTIONS: ReadonlySet<string> = new Set([
	ActionType.pinApp,
	ActionType.addAppSuccess,
	ActionType.deleteApp,
	ActionType.updateApp,
	ActionType.reorderApps,
	ActionType.sortApps,
	ActionType.addCategory,
	ActionType.pinCategory,
	ActionType.deleteCategory,
	ActionType.updateCategory,
	ActionType.sortCategories,
	ActionType.reorderCategories,
	ActionType.addBookmark,
	ActionType.deleteBookmark,
	ActionType.updateBookmark,
	ActionType.reorderBookmarks,
	ActionType.sortBookmarks,
	ActionType.updateConfig,
	ActionType.importContent,
	ActionType.addAppGroup,
	ActionType.updateAppGroup,
	ActionType.deleteAppGroup,
	ActionType.reorderAppGroups,
	ActionType.addQuery,
	ActionType.deleteQuery,
	ActionType.updateQuery,
	ActionType.addTheme,
	ActionType.deleteTheme,
	ActionType.updateTheme,
]);

export const createPersistenceMiddleware = (): Middleware<object, State> => {
	return (api) => {
		let queue: Promise<void> = Promise.resolve();

		return (next) => (action) => {
			const result = next(action);
			if (
				action &&
				typeof action === "object" &&
				"type" in action &&
				typeof (action as { type: unknown }).type === "string" &&
				PERSISTED_ACTIONS.has((action as { type: string }).type)
			) {
				// Capture the snapshot synchronously so queued writes keep order
				// even when several actions are dispatched back-to-back.
				const snapshot = buildSnapshotFromState(api.getState());
				queue = queue
					.then(() => repository.saveSnapshot(snapshot))
					.then(() => {
						bus.emit("flame:local-change");
					})
					.catch((error) => {
						console.error("failed to persist snapshot", error);
					});
			}
			return result;
		};
	};
};
