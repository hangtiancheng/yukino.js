import { renderEffect } from "./reactivity.js";
import { untracked } from "@preact/signals-core";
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
  mode: "component" | "factory" | (() => void) = "component",
) {
  const family = familyOf(original);
  let hooks = createHooks(scheduler, parent);
  const tracker = renderEffect(
    () => withDocument(document, evaluate),
    mode === "factory"
      ? undefined
      : () => {
          if (dirty) return;
          dirty = true;
          schedule();
        },
  );
  let dirty = true;
  let reset = false;
  let failed = false;

  // Virtual components must evaluate inside Preact's depth-ordered diff.
  function schedule() {
    if (typeof mode === "function") mode();
    else scheduler.enqueue(render, hooks.depth);
  }

  function invalidate(remount: boolean) {
    reset ||= remount;
    hooks.refresh = dirty = true;
    schedule();
  }
  family?.listeners.add(invalidate);

  function evaluate() {
    const type = family?.current ?? original;
    const name = type.name;
    const content = measure(
      "render",
      name,
      () => withHooks(hooks, () => type(props as never)),
      parent?.profile,
      hooks.mounted,
    );
    if (hooks.disposed) return;
    untracked(() => {
      measure("commit", name, () => commit(content, hooks));
      if (typeof mode !== "function") flush();
    });
  }

  // Preact calls this after diffing the subtree and installing its refs.
  function flush() {
    if (hooks.disposed) return;
    if (hooks.pending.length)
      measure("effect", (family?.current ?? original).name, () => commitHooks(hooks));
    else hooks.mounted = true;
    hooks.refresh = false;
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
    try {
      tracker.execute();
      failed = false;
    } catch (error) {
      // An imported custom hook can change order without changing this module.
      if (error instanceof HookOrderError && hooks.refresh) invalidate(true);
      else {
        failed = true;
        throw error;
      }
    }
  }

  return {
    flush,
    update(next: Invocation) {
      if (failed || !equalProps(props, next.props)) {
        props = next.props;
        dirty = true;
      }
      render();
    },
    dispose() {
      scheduler.jobs.delete(render);
      family?.listeners.delete(invalidate);
      measure("dispose", original.name, () => runAll([tracker.dispose, () => disposeHooks(hooks)]));
    },
  };
}
