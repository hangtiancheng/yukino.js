import type { DependencyList } from "react";

export function depsAreSame(oldDeps: DependencyList, deps: DependencyList) {
  if (oldDeps === deps) {
    return true;
  }

  if (oldDeps.length !== deps.length) return false;
  for (let i = 0; i < oldDeps.length; i++) {
    if (!Object.is(oldDeps[i], deps[i])) {
      return false;
    }
  }
  return true;
}
