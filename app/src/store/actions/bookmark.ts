import type { Bookmark, Category } from "../../interfaces";
import type { ActionType } from "../action-types";

export interface GetCategoriesAction<T> {
	type: ActionType.getCategories | ActionType.getCategoriesSuccess | ActionType.getCategoriesError;
	payload: T;
}

export interface AddCategoryAction {
	type: ActionType.addCategory;
	payload: Category;
}

export interface AddBookmarkAction {
	type: ActionType.addBookmark;
	payload: Bookmark;
}

export interface PinCategoryAction {
	type: ActionType.pinCategory;
	payload: Category;
}

export interface DeleteCategoryAction {
	type: ActionType.deleteCategory;
	payload: string;
}

export interface UpdateCategoryAction {
	type: ActionType.updateCategory;
	payload: Category;
}

export interface DeleteBookmarkAction {
	type: ActionType.deleteBookmark;
	payload: {
		bookmarkId: string;
		categoryId: string;
	};
}

export interface UpdateBookmarkAction {
	type: ActionType.updateBookmark;
	payload: Bookmark;
}

export interface SortCategoriesAction {
	type: ActionType.sortCategories;
	payload: string;
}

export interface ReorderCategoriesAction {
	type: ActionType.reorderCategories;
	payload: Array<Category>;
}

export interface SetEditCategoryAction {
	type: ActionType.setEditCategory;
	payload: Category | null;
}

export interface SetEditBookmarkAction {
	type: ActionType.setEditBookmark;
	payload: Bookmark | null;
}

export interface ReorderBookmarksAction {
	type: ActionType.reorderBookmarks;
	payload: {
		bookmarks: Array<Bookmark>;
		categoryId: string;
	};
}

export interface SortBookmarksAction {
	type: ActionType.sortBookmarks;
	payload: {
		orderType: string;
		categoryId: string;
	};
}
