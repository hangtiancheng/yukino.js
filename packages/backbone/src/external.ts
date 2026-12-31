import { signal } from "@preact/signals-core";

// A single upstream subscription serves all mounted consumers. Refresh on reattachment.
export function externalSignal<T>(
  read: () => T,
  subscribe: (update: (value: T) => void) => () => void,
) {
  let off: () => void;
  return signal(read(), {
    watched() {
      off = subscribe((value) => {
        this.value = value;
      });
      this.value = read();
    },
    unwatched() {
      off();
    },
  });
}
