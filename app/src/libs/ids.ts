export const newId = (): string => {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}
	// Deterministic fallback for older runtimes.
	const random = Math.random().toString(36).slice(2, 10);
	return `${Date.now().toString(36)}-${random}`;
};
