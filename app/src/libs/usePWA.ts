import { useSyncExternalStore } from "react";
import { getPwaState, subscribePwaState } from "./pwa";

export function usePwaState() {
	return useSyncExternalStore(subscribePwaState, getPwaState, getPwaState);
}
