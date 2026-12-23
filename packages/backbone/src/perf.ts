import type { Scope } from "./hooks.js";
import { untracked } from "@preact/signals-core";

export interface PerfEvent {
  readonly phase: "render" | "commit" | "effect" | "dispose" | "binding";
  readonly name: string;
  readonly startTime: number;
  readonly duration: number;
  readonly failed: boolean;
}

type Observer = (event: PerfEvent) => void;
const observers = new Set<Observer>();

export function observing(): boolean {
  return observers.size > 0;
}

export function observePerformance(observer: Observer): () => void {
  observers.add(observer);
  return () => observers.delete(observer);
}

// No clock reads, event objects or performance timeline entries without subscribers.
export function measure<T>(
  phase: PerfEvent["phase"],
  name: string,
  run: () => T,
  profile?: Scope["profile"],
  mounted?: boolean,
): T {
  if (!observers.size && !profile) return run();
  const startTime = performance.now();
  let failed = true;
  try {
    const result = run();
    failed = false;
    return result;
  } finally {
    const event = { phase, name, startTime, duration: performance.now() - startTime, failed };
    untracked(() => {
      for (let scope = profile; scope; scope = scope.parent) {
        const { id, onRender } = scope.props;
        try {
          onRender(id, mounted ? "update" : "mount", event.duration, startTime, name);
        } catch (error) {
          console.error(error);
        }
      }
      for (const observer of observers) {
        try {
          observer(event);
        } catch (error) {
          console.error(error);
        }
      }
    });
  }
}
