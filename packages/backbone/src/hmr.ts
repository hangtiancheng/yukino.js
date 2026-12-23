import type { Component } from "./jsx-types.js";

type Type = Component<never>;
interface Family {
  current: Type;
  body: string;
  signature: string;
  listeners: Set<(reset: boolean) => void>;
}

const families = new WeakMap<Type, Family>();

export function familyOf(type: Type): Family | undefined {
  return families.get(type);
}

export function sameComponent(left: Type, right: Type): boolean {
  return left === right || (families.has(left) && families.get(left) === families.get(right));
}

interface Boundary {
  exports: string;
  shared: string;
  components: Map<string, Family>;
}

interface Hot {
  data?: { backbone?: Boundary };
  dispose(callback: (data: { backbone?: Boundary }) => void): void;
  invalidate(): void;
}

type Registration = readonly [id: string, component: Type, body: string, signature: string];

// Vite and webpack both carry dispose data across evaluations of the same ESM module.
export function refresh(
  hot: Hot,
  exports: string,
  shared: string,
  entries: readonly Registration[],
): void {
  const previous = hot.data?.backbone;
  if (previous && (!exports || exports !== previous.exports)) {
    hot.invalidate();
    return;
  }
  if (!exports) return;
  // An unchanged module can be re-evaluated because an imported helper changed.
  const sharedChanged =
    previous?.shared !== shared ||
    entries.every(([id, , body]) => previous.components.get(id)?.body === body);
  const components = new Map<string, Family>();
  for (const [id, current, body, signature] of entries) {
    const family = previous?.components.get(id) ?? {
      current,
      body,
      signature,
      listeners: new Set(),
    };
    const changed = sharedChanged || family.body !== body;
    const reset = family.signature !== signature;
    Object.assign(family, { current, body, signature });
    families.set(current, family);
    components.set(id, family);
    if (changed) for (const notify of family.listeners) notify(reset);
  }
  hot.dispose((data) => {
    data.backbone = { exports, shared, components };
  });
}
