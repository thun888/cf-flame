import type { Bookmark, NewBookmark } from "../../interfaces";

export const newBookmarkTemplate: NewBookmark = {
	name: "",
	url: "",
	categoryId: "",
	icon: "",
	isPublic: true,
};

export const bookmarkTemplate: Bookmark = {
	...newBookmarkTemplate,
	id: "",
	createdAt: new Date().toISOString(),
	updatedAt: new Date().toISOString(),
	orderId: 0,
};
