import type { BackgroundEventBus, BackgroundEventMap, BackgroundEventName } from "./contract";

type Handler = (payload: unknown) => void;

export class BackgroundEventHub implements BackgroundEventBus {
	private listeners = new Map<BackgroundEventName, Set<Handler>>();

	on<K extends BackgroundEventName>(
		name: K,
		handler: (payload: BackgroundEventMap[K]) => void,
	): () => void {
		let set = this.listeners.get(name);
		if (!set) {
			set = new Set();
			this.listeners.set(name, set);
		}
		set.add(handler as Handler);
		return () => {
			set?.delete(handler as Handler);
		};
	}

	emit<K extends BackgroundEventName>(name: K, payload: BackgroundEventMap[K]): void {
		const set = this.listeners.get(name);
		if (!set) {
			return;
		}
		for (const handler of [...set]) {
			try {
				handler(payload);
			} catch (error) {
				console.error("background event handler failed", name, error);
			}
		}
	}

	clear(): void {
		this.listeners.clear();
	}
}
