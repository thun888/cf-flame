export type Id = string;

export interface Model {
	id: Id;
	createdAt: string;
	updatedAt: string;
}

export interface ApiResponse<T> {
	success: boolean;
	data: T;
}
