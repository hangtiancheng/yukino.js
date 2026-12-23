import { runAll } from "./lifecycle.js";
import type { ViewFrame } from "./view-frame.js";

// One microtask per renderer. A parent commit may consume or remove queued child work.
export class Scheduler {
  readonly jobs = new Map<() => void, number>();
  readonly tasks = new Set<Promise<void>>();
  #pending: Promise<void> | undefined;
  #scheduled = false;

  constructor(readonly frame?: ViewFrame) {}

  enqueue(job: () => void, depth: number): void {
    this.jobs.set(job, depth);
    if (this.#scheduled) return;
    this.#scheduled = true;
    this.#pending = Promise.resolve().then(() => {
      this.#scheduled = false;
      const jobs = [...this.jobs.keys()].sort((a, b) => this.jobs.get(a)! - this.jobs.get(b)!);
      this.jobs.clear();
      runAll(jobs);
    });
    void this.#pending.catch(this.frame?.reportError ?? console.error);
  }

  beginRender() {
    if (!this.#scheduled) this.#pending = undefined;
  }

  async whenReady(): Promise<void> {
    let pending;
    do {
      pending = this.#pending;
      await Promise.all([pending, ...this.tasks]);
    } while (pending !== this.#pending || this.tasks.size);
  }
}
