export function fitValue(value: unknown): "cover" | "contain" {
	return value === "contain" ? "contain" : "cover";
}

export function positionValue(value: unknown): string {
	switch (value) {
		case "top":
			return "center top";
		case "bottom":
			return "center bottom";
		case "left":
			return "left center";
		case "right":
			return "right center";
		default:
			return "center center";
	}
}

export function applyMediaStyle(
	element: HTMLElement,
	fit: unknown,
	position: unknown = "center",
): void {
	element.style.objectFit = fitValue(fit);
	element.style.objectPosition = positionValue(position);
}

export function appendLayer(container: HTMLElement, element: HTMLElement): void {
	element.style.position = "absolute";
	element.style.inset = "0";
	element.style.width = "100%";
	element.style.height = "100%";
	container.append(element);
}
