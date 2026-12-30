import type { Model } from ".";

export interface NewApp {
	name: string;
	url: string;
	icon: string;
	isPublic: boolean;
	description: string;
	groupId: string;
}

export interface App extends Model, NewApp {
	orderId: number;
	isPinned: boolean;
}

export interface AppGroup extends Model {
	name: string;
	orderId: number;
}
