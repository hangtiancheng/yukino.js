import { computed, signal, type ReadonlySignal } from "@preact/signals-core";
import {
  createStore,
  type StateCreator,
  type StoreApi,
  type Mutate,
  type StoreMutatorIdentifier,
} from "zustand/vanilla";
import { useMemo } from "./hooks.js";
import { externalSignal } from "./external.js";

export { createStore, type StoreApi, type StateCreator, type ExtractState } from "zustand/vanilla";
export { shallow } from "zustand/vanilla/shallow";
export { subscribeWithSelector, persist, createJSONStorage, combine } from "zustand/middleware";

type Selector<T, U> = (state: T) => U;
type Equal<U> = (a: U, b: U) => boolean;
type Source<T> = Pick<StoreApi<T>, "getState" | "subscribe">;
const sources = new WeakMap<object, ReadonlySignal<unknown>>();
const identity = <T>(value: T) => value;

function select<T, U>(
  state: ReadonlySignal<T>,
  selector: Selector<T, U>,
  equal: Equal<U> = Object.is,
) {
  let previous: { value: U } | undefined;
  return computed(() => {
    const next = selector(state.value);
    if (!previous || !equal(previous.value, next)) previous = { value: next };
    // Core signals use !==. Preserve the selector comparator for NaN and signed zero.
    return previous;
  });
}

export function useStore<T>(store: Source<T>): T;
export function useStore<T, U>(store: Source<T>, selector: Selector<T, U>, equal?: Equal<U>): U;
export function useStore<T, U>(
  store: Source<T>,
  selector: Selector<T, U | T> = identity,
  equal?: Equal<U | T>,
): U | T {
  return useMemo(() => {
    let state = sources.get(store);
    if (!state) {
      state = externalSignal(store.getState, store.subscribe);
      sources.set(store, state);
    }
    return select(state as ReadonlySignal<T>, selector, equal);
  }, [store, selector, equal]).value.value;
}

type Middleware = [StoreMutatorIdentifier, unknown][];
export type BoundStore<T, M extends Middleware = []> = Mutate<StoreApi<T>, M> & {
  (): T;
  <U>(selector: Selector<T, U>, equal?: Equal<U>): U;
  select<U>(selector: Selector<T, U>, equal?: Equal<U>): ReadonlySignal<U>;
};

export function create<T>(): <M extends Middleware = []>(
  initializer: StateCreator<T, [], M>,
) => BoundStore<T, M>;
export function create<T, M extends Middleware = []>(
  initializer: StateCreator<T, [], M>,
): BoundStore<T, M>;
export function create<T>(initializer?: StateCreator<T>) {
  if (!initializer) return (init: StateCreator<T>) => create(init);
  const store = createStore(initializer);
  // Standalone selectors also support peek() between mounts.
  const state = signal(store.getState());
  store.subscribe((value) => {
    state.value = value;
  });
  sources.set(store, state);
  const bound = <U>(selector: Selector<T, U | T> = identity, equal?: Equal<U | T>) =>
    useStore(store, selector, equal);
  const api = Object.assign(bound, store, {
    select: <U>(selector: Selector<T, U>, equal?: Equal<U>) => {
      const selection = select(state, selector, equal);
      return computed(() => selection.value.value);
    },
  });
  sources.set(api, state);
  return api;
}
