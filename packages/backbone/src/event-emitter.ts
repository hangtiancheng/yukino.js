import mitt from "mitt";
import type { Emitter } from "mitt";

type EmitterFactory = <Events extends Record<string | symbol, unknown>>() => Emitter<Events>;

function resolveMitt(factory: EmitterFactory | { default: EmitterFactory }): EmitterFactory {
  return typeof factory === "function" ? factory : factory.default;
}

const createEmitter = resolveMitt(mitt);

export type EventListener<Payload> = (payload: Payload) => void;

interface EventChannel<Payload> {
  readonly emitter: Emitter<{ event: Payload }>;
  readonly subscriptions: Map<EventListener<Payload>, () => void>;
}

export class EventEmitter<Events extends object> {
  readonly #channels: { [Event in keyof Events]?: EventChannel<Events[Event]> } = {};

  constructor() {
    Object.setPrototypeOf(this.#channels, null);
  }

  on<Event extends keyof Events>(event: Event, listener: EventListener<Events[Event]>): () => void {
    const { emitter, subscriptions } = (this.#channels[event] ??= {
      emitter: createEmitter(),
      subscriptions: new Map(),
    });
    const existing = subscriptions.get(listener);
    if (existing) return existing;

    const deliver: EventListener<Events[Event]> = (payload) => {
      if (subscriptions.get(listener) === unsubscribe) listener(payload);
    };
    const unsubscribe = () => {
      if (subscriptions.get(listener) !== unsubscribe) return;
      subscriptions.delete(listener);
      emitter.off("event", deliver);
      if (subscriptions.size === 0) delete this.#channels[event];
    };
    subscriptions.set(listener, unsubscribe);
    emitter.on("event", deliver);
    return unsubscribe;
  }

  once<Event extends keyof Events>(
    event: Event,
    listener: EventListener<Events[Event]>,
  ): () => void {
    const unsubscribe = this.on(event, (payload) => {
      unsubscribe();
      listener(payload);
    });
    return unsubscribe;
  }

  off<Event extends keyof Events>(event: Event, listener?: EventListener<Events[Event]>): void {
    const subscriptions = this.#channels[event]?.subscriptions;
    if (!subscriptions) return;
    if (listener) subscriptions.get(listener)?.();
    else for (const unsubscribe of subscriptions.values()) unsubscribe();
  }

  emit<Event extends keyof Events>(event: Event, payload: Events[Event]): void {
    this.#channels[event]?.emitter.emit("event", payload);
  }
}
