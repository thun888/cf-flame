type Listener<T = unknown> = (payload?: T) => void;

const listeners = new Map<string, Set<Listener>>();

/** Tiny in-app event bus used to decouple redraw layers from the sync engine. */
export const bus = {
	on<T = unknown>(event: string, listener: Listener<T>): () => void {
		let set = listeners.get(event);
		if (!set) {
			set = new Set();
			listeners.set(event, set);
		}
		set.add(listener as Listener);
		return () => {
			set?.delete(listener as Listener);
		};
	},
	emit<T = unknown>(event: string, payload?: T): void {
		const set = listeners.get(event);
		if (!set) {
			return;
		}
		for (const listener of [...set]) {
			try {
				listener(payload);
			} catch (error) {
				console.error("bus listener failed", event, error);
			}
		}
	},
};
