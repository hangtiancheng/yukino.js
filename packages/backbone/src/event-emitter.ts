export type EventListener<Payload> = (payload: Payload) => void;
type Subscriptions<Payload> = Map<EventListener<Payload>, () => void>;

export class EventEmitter<Events extends object> {
  readonly #channels: { [Name in keyof Events]?: Subscriptions<Events[Name]> } =
    Object.create(null);

  on<Name extends keyof Events>(name: Name, listener: EventListener<Events[Name]>): () => void {
    const channel = (this.#channels[name] ??= new Map());
    const existing = channel.get(listener);
    if (existing) return existing;

    const unsubscribe = () => {
      if (channel.get(listener) !== unsubscribe) return;
      channel.delete(listener);
      if (channel.size === 0) delete this.#channels[name];
    };
    channel.set(listener, unsubscribe);
    return unsubscribe;
  }

  once<Name extends keyof Events>(name: Name, listener: EventListener<Events[Name]>): () => void {
    const unsubscribe = this.on(name, (payload) => {
      unsubscribe();
      listener(payload);
    });
    return unsubscribe;
  }

  off<Name extends keyof Events>(name: Name, listener?: EventListener<Events[Name]>): void {
    const channel = this.#channels[name];
    if (!channel) return;
    if (listener) channel.get(listener)?.();
    else {
      channel.clear();
      delete this.#channels[name];
    }
  }

  emit<Name extends keyof Events>(name: Name, payload: Events[Name]): void {
    const channel = this.#channels[name];
    if (!channel) return;
    // A listener removed and re-added during dispatch belongs to the next emission.
    const snapshot = [...channel];
    for (const [listener, subscription] of snapshot) {
      if (channel.get(listener) === subscription) listener(payload);
    }
  }
}
