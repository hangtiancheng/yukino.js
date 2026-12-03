import { batch, signal } from "@preact/signals-core";
import type { ReadonlySignal, Signal } from "@preact/signals-core";
import { EventEmitter } from "./event-emitter.js";

export interface DataChange<Data extends object> {
  readonly keys: readonly (keyof Data)[];
  readonly previous: Readonly<Partial<Data>>;
  readonly current: Readonly<Partial<Data>>;
}

interface DataEvents<Data extends object> {
  changed: DataChange<Data>;
}

function enumerableKeys<Data extends object>(data: Partial<Data>): (keyof Data)[] {
  return Reflect.ownKeys(data).filter((key) =>
    Object.prototype.propertyIsEnumerable.call(data, key),
  ) as (keyof Data)[];
}

function copyData<Data extends object>(data: Partial<Data>): Partial<Data> {
  const result = { ...data };
  Object.setPrototypeOf(result, null);
  return result;
}

export class State<Data extends object> extends EventEmitter<DataEvents<Data>> {
  readonly #fields: { [Key in keyof Data]?: Signal<Partial<Data>[Key]> } = {};
  readonly #current: Signal<Readonly<Partial<Data>>>;
  readonly #references = new Map<keyof Data, number>();
  #lastChange: DataChange<Data> | undefined;

  constructor(initial: Partial<Data> = {}) {
    super();
    Object.setPrototypeOf(this.#fields, null);
    this.#current = signal(Object.freeze(copyData(initial)));
  }

  readonly snapshot = (): Readonly<Partial<Data>> => this.#current.value;

  readonly subscribe = (listener: () => void): (() => void) => this.on("changed", listener);

  select<Key extends keyof Data>(key: Key): ReadonlySignal<Partial<Data>[Key]> {
    return (this.#fields[key] ??= signal(this.#current.peek()[key]));
  }

  get<Key extends keyof Data>(key: Key): Partial<Data>[Key] {
    return this.select(key).value;
  }

  set(patch: Partial<Data>): DataChange<Data> | undefined {
    const previous = this.#current.peek();
    const next = copyData(previous);
    const keys: (keyof Data)[] = [];
    for (const key of enumerableKeys(patch)) {
      const value = patch[key];
      if (
        Object.hasOwn(previous, key) &&
        (previous[key] === value || Object.is(previous[key], value))
      )
        continue;
      next[key] = value;
      keys.push(key);
    }
    if (keys.length === 0) return undefined;
    return this.#commit(previous, next, keys);
  }

  diff(): DataChange<Data> | undefined {
    return this.#lastChange;
  }

  retain(keys: readonly (keyof Data)[]): () => void {
    const retained = new Set(keys);
    for (const key of retained) this.#references.set(key, (this.#references.get(key) ?? 0) + 1);

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const previous = this.#current.peek();
      const removed: (keyof Data)[] = [];

      for (const key of retained) {
        const count = this.#references.get(key);
        if (count === 1) {
          this.#references.delete(key);
          if (Object.hasOwn(previous, key)) removed.push(key);
        } else if (count !== undefined) {
          this.#references.set(key, count - 1);
        }
      }
      if (removed.length === 0) return;
      const current = copyData(previous);
      for (const key of removed) Reflect.deleteProperty(current, key);
      this.#commit(previous, current, removed);
    };
  }

  #commit(
    previous: Readonly<Partial<Data>>,
    next: Partial<Data>,
    keys: (keyof Data)[],
  ): DataChange<Data> {
    const current = Object.freeze(next);
    const change = Object.freeze({ keys: Object.freeze(keys), previous, current });
    this.#lastChange = change;
    batch(() => {
      this.#current.value = current;
      for (const key of keys) {
        const field = this.#fields[key];
        if (field) field.value = current[key];
      }
      this.emit("changed", change);
    });
    return change;
  }
}
