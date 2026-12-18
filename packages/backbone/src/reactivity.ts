import { effect, Signal, untracked } from "@preact/signals-core";
import type { ReadonlySignal } from "@preact/signals-core";
import { withDocument } from "./document.js";

export function isSignal(value: unknown): value is ReadonlySignal<unknown> {
  return value instanceof Signal;
}

export class SignalSubscription<Value> {
  #active = true;
  #dispose: (() => void) | undefined;

  constructor(readonly source: ReadonlySignal<Value>) {}

  start(update: (value: Value) => void, document?: Document): void {
    const dispose = effect(() => {
      if (!this.#active) return;
      const value = document ? withDocument(document, () => this.source.value) : this.source.value;
      untracked(() => {
        if (this.#active) update(value);
      });
    });
    if (this.#active) this.#dispose = dispose;
    else dispose();
  }

  stop(): void {
    this.#active = false;
    this.#dispose?.();
  }
}
