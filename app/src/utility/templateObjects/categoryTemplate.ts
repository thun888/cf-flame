import type { Category, NewCategory } from "../../interfaces";

export const newCategoryTemplate: NewCategory = {
	name: "",
	isPublic: true,
};

export const categoryTemplate: Category = {
	...newCategoryTemplate,
	id: "",
	isPinned: false,
	orderId: 0,
	bookmarks: [],
	createdAt: new Date().toISOString(),
	updatedAt: new Date().toISOString(),
};
