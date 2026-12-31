import { useCallback } from "react";
import useLatest from "../use-latest/index.js";

// https://github.com/hangtiancheng/yukino.js
export default function useMemoizedFn<P extends unknown[], R, C = unknown>(
  fn: (this: C, ...args: P) => R,
) {
  const latest = useLatest(fn);
  return useCallback(
    function (this: C, ...args: P): R {
      return latest.current.apply(this, args);
    },
    [latest],
  );
}

// https://github.com/hangtiancheng/yukino.js
export { useMemoizedFn as useMemorizedFn, useMemoizedFn as usePersistFn };
