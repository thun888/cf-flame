import { useSyncExternalStore } from "react";
import { backgroundController } from "./controller";

export function useBackground() {
	const state = useSyncExternalStore(
		(listener) => backgroundController.subscribe(listener),
		() => backgroundController.getState(),
		() => backgroundController.getState(),
	);
	return { state, controller: backgroundController };
}
