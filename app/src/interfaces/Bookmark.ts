import type { Id, Model } from ".";

export interface NewBookmark {
	name: string;
	url: string;
	categoryId: Id;
	icon: string;
	isPublic: boolean;
}

export interface Bookmark extends Model, NewBookmark {
	orderId: number;
}
