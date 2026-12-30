export function fileToDataUrl(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result ?? ""));
		reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
		reader.readAsDataURL(file);
	});
}

export interface ParsedAppInput {
	name: string;
	url: string;
	icon: string;
	description: string;
	isPublic: boolean;
}

export interface ParsedBookmarkInput {
	name: string;
	url: string;
	icon: string;
	categoryId?: string;
	isPublic: boolean;
}

export async function parseAppFormData(formData: FormData): Promise<ParsedAppInput> {
	const iconFile = formData.get("icon");
	let icon = "";
	if (iconFile instanceof File && iconFile.size > 0) {
		icon = await fileToDataUrl(iconFile);
	} else if (typeof iconFile === "string") {
		icon = iconFile;
	}
	const isPublicRaw = formData.get("isPublic");
	return {
		name: String(formData.get("name") ?? ""),
		url: String(formData.get("url") ?? ""),
		icon,
		description: String(formData.get("description") ?? ""),
		isPublic: isPublicRaw === null ? true : isPublicRaw === "1" || isPublicRaw === "true",
	};
}

export async function parseBookmarkFormData(formData: FormData): Promise<ParsedBookmarkInput> {
	const iconFile = formData.get("icon");
	let icon = "";
	if (iconFile instanceof File && iconFile.size > 0) {
		icon = await fileToDataUrl(iconFile);
	} else if (typeof iconFile === "string") {
		icon = iconFile;
	}
	const isPublicRaw = formData.get("isPublic");
	const categoryIdRaw = formData.get("categoryId");
	return {
		name: String(formData.get("name") ?? ""),
		url: String(formData.get("url") ?? ""),
		icon,
		categoryId: categoryIdRaw === null ? undefined : String(categoryIdRaw),
		isPublic: isPublicRaw === null ? true : isPublicRaw === "1" || isPublicRaw === "true",
	};
}
