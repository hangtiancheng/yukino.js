import { useRef, type DependencyList } from "react";
import { depsAreSame } from "../utils/deps-are-same.js";

// https://github.com/hangtiancheng/yukino.js
export default function useCreation<T>(
  factory: () => T,
  deps: DependencyList,
): T {
  const cache = useRef<{ deps: DependencyList; value: T } | null>(null);
  if (!cache.current || !depsAreSame(cache.current.deps, deps))
    cache.current = { deps, value: factory() };
  return cache.current.value;
}
