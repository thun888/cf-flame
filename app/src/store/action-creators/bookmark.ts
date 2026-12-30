import { ActionType } from "../action-types";
import type { Bookmark, Category, NewBookmark, NewCategory } from "../../interfaces";
import type {
	GetCategoriesAction,
	SetEditBookmarkAction,
	SetEditCategoryAction,
} from "../actions/bookmark";
import {
	AddBookmarkAction,
	AddCategoryAction,
	DeleteBookmarkAction,
	DeleteCategoryAction,
	PinCategoryAction,
	ReorderBookmarksAction,
	ReorderCategoriesAction,
	SortCategoriesAction,
	UpdateCategoryAction,
} from "../actions/bookmark";
import type { Dispatch } from "redux";
import { newId } from "../../libs/ids";
import { parseBookmarkFormData } from "../../libs/formData";
import { createNotification } from "./notification";
import type { State } from "../reducers";

const nextCategoryOrder = (categories: Array<{ orderId: number }>): number =>
	categories.reduce((max, item) => Math.max(max, item.orderId ?? 0), 0) + 1;

const nextBookmarkOrder = (bookmarks: Array<{ orderId: number }>): number =>
	bookmarks.reduce((max, item) => Math.max(max, item.orderId ?? 0), 0) + 1;

export const getCategories =
	() =>
	(dispatch: Dispatch<GetCategoriesAction<undefined | Array<Category>>>, getState: () => State) => {
		dispatch({
			type: ActionType.getCategoriesSuccess,
			payload: getState().bookmarks.categories,
		});
	};

export const addCategory = (formData: NewCategory) => (dispatch: any, getState: () => State) => {
	if (!formData.name.trim()) {
		dispatch(createNotification({ title: "错误", message: "请填写分类名称" }));
		return;
	}
	const state = getState();
	const now = new Date().toISOString();
	const category: Category = {
		id: newId(),
		name: formData.name.trim(),
		isPublic: formData.isPublic,
		isPinned: state.config.config.pinCategoriesByDefault,
		orderId: nextCategoryOrder(state.bookmarks.categories),
		bookmarks: [],
		createdAt: now,
		updatedAt: now,
	};
	dispatch({
		type: ActionType.addCategory,
		payload: category,
	});
	dispatch(
		createNotification({
			title: "成功",
			message: `分类“${category.name}”已创建`,
		}),
	);
	dispatch(sortCategories());
};

export const addBookmark =
	(formData: NewBookmark | FormData) => async (dispatch: any, getState: () => State) => {
		const state = getState();
		const parsedRaw =
			formData instanceof FormData
				? await parseBookmarkFormData(formData)
				: { ...formData, categoryId: formData.categoryId };
		const categoryId = String(parsedRaw.categoryId ?? "");
		if (!categoryId) {
			dispatch(createNotification({ title: "错误", message: "请选择分类" }));
			return;
		}
		const category = state.bookmarks.categories.find((c) => c.id === categoryId);
		if (!category) {
			dispatch(createNotification({ title: "错误", message: "未找到该分类" }));
			return;
		}
		if (!parsedRaw.name.trim() || !parsedRaw.url.trim()) {
			dispatch(createNotification({ title: "错误", message: "书签名称和网址不能为空" }));
			return;
		}
		const now = new Date().toISOString();
		const bookmark: Bookmark = {
			id: newId(),
			name: parsedRaw.name.trim(),
			url: parsedRaw.url.trim(),
			categoryId,
			icon: parsedRaw.icon,
			isPublic: parsedRaw.isPublic,
			orderId: nextBookmarkOrder(category.bookmarks),
			createdAt: now,
			updatedAt: now,
		};
		dispatch({
			type: ActionType.addBookmark,
			payload: bookmark,
		});
		dispatch(createNotification({ title: "成功", message: "书签已创建" }));
		dispatch(sortBookmarks(categoryId));
	};

export const pinCategory = (category: Category) => (dispatch: any) => {
	const updated: Category = {
		...category,
		isPinned: !category.isPinned,
		updatedAt: new Date().toISOString(),
	};
	dispatch({
		type: ActionType.pinCategory,
		payload: updated,
	});
	const status = category.isPinned ? "已取消主页置顶" : "已置顶到主页";
	dispatch(
		createNotification({
			title: "成功",
			message: `分类 ${category.name} ${status}`,
		}),
	);
};

export const deleteCategory = (id: string) => (dispatch: any) => {
	dispatch({
		type: ActionType.deleteCategory,
		payload: id,
	});
	dispatch(createNotification({ title: "成功", message: "分类已删除" }));
};

export const updateCategory =
	(id: string, formData: NewCategory) => (dispatch: any, getState: () => State) => {
		const existing = getState().bookmarks.categories.find((c) => c.id === id);
		if (!existing) {
			return;
		}
		const updated: Category = {
			...existing,
			name: formData.name.trim() || existing.name,
			isPublic: formData.isPublic,
			updatedAt: new Date().toISOString(),
		};
		dispatch({
			type: ActionType.updateCategory,
			payload: updated,
		});
		dispatch(
			createNotification({
				title: "成功",
				message: `分类“${updated.name}”已更新`,
			}),
		);
		dispatch(sortCategories());
	};

export const deleteBookmark = (bookmarkId: string, categoryId: string) => (dispatch: any) => {
	dispatch({
		type: ActionType.deleteBookmark,
		payload: {
			bookmarkId,
			categoryId,
		},
	});
	dispatch(createNotification({ title: "成功", message: "书签已删除" }));
};

export const updateBookmark =
	(
		bookmarkId: string,
		formData: NewBookmark | FormData,
		category: { prev: string; curr: string },
	) =>
	async (dispatch: any, getState: () => State) => {
		const state = getState();
		let existing: Bookmark | undefined;
		for (const cat of state.bookmarks.categories) {
			const found = cat.bookmarks.find((b) => b.id === bookmarkId);
			if (found) {
				existing = found;
				break;
			}
		}
		if (!existing) {
			return;
		}

		const parsedRaw =
			formData instanceof FormData
				? await parseBookmarkFormData(formData)
				: { ...formData, categoryId: formData.categoryId };
		const currCategoryId = String(parsedRaw.categoryId ?? existing.categoryId);
		const targetCategory = state.bookmarks.categories.find((c) => c.id === currCategoryId);
		if (!targetCategory) {
			dispatch(createNotification({ title: "错误", message: "未找到该分类" }));
			return;
		}

		const updated: Bookmark = {
			...existing,
			name: parsedRaw.name.trim() || existing.name,
			url: parsedRaw.url.trim() || existing.url,
			icon: parsedRaw.icon ?? existing.icon,
			isPublic: parsedRaw.isPublic,
			categoryId: currCategoryId,
			orderId:
				currCategoryId === existing.categoryId
					? existing.orderId
					: nextBookmarkOrder(targetCategory.bookmarks),
			updatedAt: new Date().toISOString(),
		};

		if (category.curr !== category.prev || category.curr !== existing.categoryId) {
			dispatch({
				type: ActionType.deleteBookmark,
				payload: {
					bookmarkId,
					categoryId: existing.categoryId,
				},
			});
			dispatch({
				type: ActionType.addBookmark,
				payload: updated,
			});
		} else {
			dispatch({
				type: ActionType.updateBookmark,
				payload: updated,
			});
		}

		dispatch(createNotification({ title: "成功", message: "书签已更新" }));
		dispatch(sortBookmarks(updated.categoryId));
	};

export const sortCategories = () => (dispatch: any, getState: () => State) => {
	dispatch({
		type: ActionType.sortCategories,
		payload: getState().config.config.useOrdering,
	});
};

export const reorderCategories = (categories: Array<Category>) => (dispatch: any) => {
	const now = new Date().toISOString();
	const updated = categories.map((category, index) => ({
		...category,
		orderId: index + 1,
		updatedAt: now,
	}));
	dispatch({
		type: ActionType.reorderCategories,
		payload: updated,
	});
};

export const setEditCategory =
	(category: Category | null) => (dispatch: Dispatch<SetEditCategoryAction>) => {
		dispatch({
			type: ActionType.setEditCategory,
			payload: category,
		});
	};

export const setEditBookmark =
	(bookmark: Bookmark | null) => (dispatch: Dispatch<SetEditBookmarkAction>) => {
		dispatch({
			type: ActionType.setEditBookmark,
			payload: bookmark,
		});
	};

export const reorderBookmarks =
	(bookmarks: Array<Bookmark>, categoryId: string) => (dispatch: any) => {
		const updated = bookmarks.map((bookmark, index) => ({
			...bookmark,
			orderId: index + 1,
		}));
		dispatch({
			type: ActionType.reorderBookmarks,
			payload: { bookmarks: updated, categoryId },
		});
	};

export const sortBookmarks = (categoryId: string) => (dispatch: any, getState: () => State) => {
	const category = getState().bookmarks.categories.find((c) => c.id === categoryId);
	if (!category) {
		return;
	}
	dispatch({
		type: ActionType.sortBookmarks,
		payload: {
			orderType: getState().config.config.useOrdering,
			categoryId,
		},
	});
};

export const getAllBookmarks = (): Array<Bookmark> => [];
