import type { App, NewApp } from "../../interfaces";

export const newAppTemplate: NewApp = {
	name: "",
	url: "",
	icon: "",
	isPublic: true,
	description: "",
	groupId: "",
};

export const appTemplate: App = {
	...newAppTemplate,
	isPinned: false,
	orderId: 0,
	id: "",
	createdAt: new Date().toISOString(),
	updatedAt: new Date().toISOString(),
};
