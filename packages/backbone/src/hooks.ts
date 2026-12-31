import {
  effect,
  signal,
  untracked,
  type SignalOptions,
  type Signal,
  type ReadonlySignal,
} from "@preact/signals-core";
import { externalSignal } from "./external.js";
import { computed } from "./document.js";
import { runAll } from "./lifecycle.js";
import type { Child, Component } from "./jsx-types.js";
import type { Scheduler } from "./scheduler.js";

type Deps = readonly unknown[];
type Cleanup = () => void;
type Setup = () => void | Cleanup;
interface Slot {
  kind: string;
  value?: unknown;
  deps?: Deps | undefined;
  cleanup?: Cleanup | undefined;
}
export interface Scope {
  readonly depth: number;
  parent?: Scope | undefined;
  profile?: Profile | undefined;
  values?: Map<object, Signal<unknown>>;
}
interface Hooks extends Scope {
  scheduler: Scheduler;
  slots: Slot[];
  cursor: number;
  pending: Cleanup[];
  mounted: boolean;
  disposed: boolean;
  refresh: boolean;
}
export class HookOrderError extends Error {}

let active: Hooks | undefined;

export function createHooks(scheduler: Scheduler, parent?: Scope): Hooks {
  return {
    scheduler,
    depth: (parent?.depth ?? -1) + 1,
    parent,
    profile: parent?.profile,
    slots: [],
    cursor: 0,
    pending: [],
    mounted: false,
    disposed: false,
    refresh: false,
  };
}

export function withHooks<T>(hooks: Hooks, render: () => T): T {
  const previous = active;
  active = hooks;
  hooks.cursor = hooks.pending.length = 0;
  try {
    const result = render();
    if (hooks.cursor !== hooks.slots.length) throw new HookOrderError("Fewer hooks than expected");
    return result;
  } finally {
    active = previous;
  }
}

export function commitHooks(hooks: Hooks): void {
  hooks.mounted = true;
  hooks.refresh = false;
  const effects = hooks.pending;
  hooks.pending = [];
  runAll(effects);
}

export function disposeHooks(hooks: Hooks): void {
  hooks.disposed = true;
  runAll(
    hooks.slots
      .slice()
      .reverse()
      .map((slot) => () => slot.cleanup?.()),
  );
}

function owner(): Hooks {
  if (!active) throw new Error("Hooks require a rendering function component");
  return active;
}

function slot(kind: string): Slot {
  const hooks = owner();
  const index = hooks.cursor++;
  const existing = hooks.slots[index];
  if (!existing && !hooks.mounted) return (hooks.slots[index] = { kind });
  if (existing?.kind !== kind) throw new HookOrderError("Hook order changed at " + kind);
  return existing;
}

function changed(entry: Slot, deps: Deps | undefined): boolean {
  return (
    owner().refresh ||
    !deps ||
    entry.deps?.length !== deps.length ||
    deps.some((dep, index) => !Object.is(dep, entry.deps![index]))
  );
}

export function useSignal<T = undefined>(): Signal<T | undefined>;
export function useSignal<T>(value: T, options?: SignalOptions<T>): Signal<T>;
export function useSignal<T>(value?: T, options?: SignalOptions<T>): Signal<T> {
  return (slot("signal").value ??= signal(value as T, options)) as Signal<T>;
}

export function useRef<T>(initial: T): { current: T };
export function useRef<T>(initial: T | null): { current: T | null };
export function useRef<T>(initial: T): { current: T } {
  return (slot("ref").value ??= { current: initial }) as { current: T };
}

export function useMemo<T>(factory: () => T, deps: Deps): T {
  const entry = slot("memo");
  if (changed(entry, deps)) {
    entry.value = untracked(factory);
    entry.deps = deps;
  }
  return entry.value as T;
}

export function useCallback<T extends (...args: never[]) => unknown>(callback: T, deps: Deps): T {
  return useMemo(() => callback, deps);
}

export function useComputed<T>(read: () => T, deps?: Deps): ReadonlySignal<T> {
  const entry = slot("computed");
  if (changed(entry, deps)) {
    entry.value = computed(read);
    entry.deps = deps;
  }
  return entry.value as ReadonlySignal<T>;
}

export function useEffect(setup: Setup, deps?: Deps): void {
  const hooks = owner();
  const entry = slot("effect");
  if (!changed(entry, deps)) return;
  hooks.pending.push(() => {
    if (hooks.disposed) return;
    const previous = entry.cleanup;
    entry.cleanup = entry.deps = undefined;
    previous?.();
    if (hooks.disposed) return;
    const cleanup = setup();
    if (hooks.disposed) cleanup?.();
    else {
      entry.cleanup = cleanup || undefined;
      entry.deps = deps;
    }
  });
}

export function useSignalEffect(setup: Setup, deps?: Deps): void {
  useEffect(() => effect(setup), deps);
}

export function useAbortSignal(): AbortSignal {
  const entry = slot("abort");
  if (!entry.value) {
    const controller = new AbortController();
    entry.value = controller.signal;
    entry.cleanup = () => controller.abort();
  }
  return entry.value as AbortSignal;
}

export function useTask(start: (signal: AbortSignal) => PromiseLike<void>, deps: Deps): void {
  const { scheduler } = owner();
  useEffect(() => {
    const controller = new AbortController();
    const cancel = Promise.withResolvers<void>();
    const task = Promise.race([start(controller.signal), cancel.promise]);
    scheduler.tasks.add(task);
    void task.then(
      () => scheduler.tasks.delete(task),
      (error) => {
        scheduler.tasks.delete(task);
        scheduler.onError(error);
      },
    );
    return () => {
      cancel.resolve();
      scheduler.tasks.delete(task);
      controller.abort();
    };
  }, deps);
}

let nextId = 0;
export function useId(): string {
  return (slot("id").value ??= "bb-" + nextId++) as string;
}

export function useSyncExternalStore<T>(
  subscribe: (notify: () => void) => Cleanup,
  getSnapshot: () => T,
): T {
  return useMemo(
    () => externalSignal(getSnapshot, (update) => subscribe(() => update(getSnapshot()))),
    [subscribe, getSnapshot],
  ).value;
}

export interface ProfilerProps {
  id: string;
  children?: Child;
  onRender: (
    id: string,
    phase: "mount" | "update",
    duration: number,
    startTime: number,
    component: string,
  ) => void;
}

interface Profile {
  parent: Profile | undefined;
  props: ProfilerProps;
}

export function Profiler(props: ProfilerProps): Child {
  const hooks = owner();
  const profile = useRef({ parent: hooks.parent?.profile, props });
  profile.current.props = props;
  hooks.profile = profile.current;
  return props.children;
}

export interface Context<T> {
  defaultValue: T;
  Provider: Component<{ value: T; children?: Child }>;
}

export function createContext<T>(defaultValue: T): Context<T> {
  const context: Context<T> = {
    defaultValue,
    Provider({ value, children }) {
      const hooks = owner();
      const state = useSignal(value);
      (hooks.values ??= new Map()).set(context, state);
      state.value = value;
      return children;
    },
  };
  return context;
}

export function useContext<T>(context: Context<T>): T {
  let scope = owner().parent;
  while (scope) {
    const state = scope.values?.get(context);
    if (state) return state.value as T;
    scope = scope.parent;
  }
  return context.defaultValue;
}
