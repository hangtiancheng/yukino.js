import { effect, untracked } from "@preact/signals-core";
import { withDocument } from "./document.js";
import { familyOf } from "./hmr.js";
import {
  type Scope,
  HookOrderError,
  createHooks,
  withHooks,
  commitHooks,
  disposeHooks,
} from "./hooks.js";
import type { Child, Component } from "./jsx-types.js";
import { runAll } from "./lifecycle.js";
import { measure } from "./perf.js";
import type { Scheduler } from "./scheduler.js";

export interface Invocation {
  type: Component<never>;
  props: object;
}

function equalProps(left: object, right: object): boolean {
  if (left === right) return true;
  const keys = Reflect.ownKeys(left);
  return (
    keys.length === Reflect.ownKeys(right).length &&
    keys.every(
      (key) =>
        Object.hasOwn(right, key) && Object.is(Reflect.get(left, key), Reflect.get(right, key)),
    )
  );
}

export function createInstance(
  { type: original, props }: Invocation,
  scheduler: Scheduler,
  document: Document,
  commit: (content: Child, scope: Scope) => void,
  parent?: Scope,
  immediate = false,
) {
  const family = familyOf(original);
  let hooks = createHooks(scheduler, parent);
  let stop: (() => void) | undefined;
  let dirty = true;
  let reset = false;

  function invalidate(remount: boolean) {
    reset ||= remount;
    hooks.refresh = dirty = true;
    scheduler.enqueue(render, hooks.depth);
  }
  family?.listeners.add(invalidate);

  function evaluate() {
    const type = family?.current ?? original;
    const name = type.name;
    const content = measure("render", name, () => withHooks(hooks, () => type(props as never)));
    if (hooks.disposed) return;
    untracked(() => {
      measure("commit", name, () => commit(content, hooks));
      if (hooks.disposed) return;
      if (hooks.pending.length) measure("effect", name, () => commitHooks(hooks));
      else hooks.mounted = true;
      hooks.refresh = false;
    });
  }

  function render() {
    if (hooks.disposed || !dirty) return;
    dirty = false;
    if (reset) {
      reset = false;
      const previous = hooks;
      hooks = createHooks(scheduler, parent);
      runAll([() => commit(null, hooks), () => disposeHooks(previous)]);
    }
    stop?.();
    // Keep the dependencies read by a failed render so a later signal can retry it.
    let initialRun = true;
    let failure: { error: unknown } | undefined;
    const dispose = effect(() => {
      if (!initialRun && !immediate) {
        dirty = true;
        scheduler.enqueue(render, hooks.depth);
        return;
      }
      try {
        withDocument(document, evaluate);
      } catch (error) {
        if (!initialRun) throw error;
        failure = { error };
      }
      initialRun = false;
    });
    if (hooks.disposed) dispose();
    else stop = dispose;
    // An imported custom hook can change order without altering this module's signature.
    if (failure?.error instanceof HookOrderError && hooks.refresh) {
      invalidate(true);
    } else if (failure) throw failure.error;
  }

  return {
    update(next: Invocation) {
      if (!equalProps(props, next.props)) {
        props = next.props;
        dirty = true;
      }
      render();
    },
    dispose() {
      scheduler.jobs.delete(render);
      family?.listeners.delete(invalidate);
      measure("dispose", original.name, () => runAll([() => stop?.(), () => disposeHooks(hooks)]));
    },
  };
}
