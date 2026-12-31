import { useEffect, useRef, useState } from "react";
import useMemoizedFn from "../use-memorized-fn/index.js";
import type { RequestState, Service } from "./types.js";

// https://github.com/hangtiancheng/fe260228
// https://github.com/hangtiancheng/yukino.js
export default function useRequest<T, P extends unknown[]>(
  service: Service<T, P>,
) {
  const [state, set] = useState<RequestState<T>>({
    loading: false,
    data: undefined,
    error: undefined,
  });
  const sequence = useRef(0);
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );
  const cancel = useMemoizedFn(() => {
    sequence.current++;
    set((prev) => ({ ...prev, loading: false }));
  });
  const runAsync = useMemoizedFn(async (...params: P) => {
    const id = ++sequence.current;
    set((prev) => ({ ...prev, loading: true, error: undefined }));
    try {
      const data = await service(...params);
      if (id === sequence.current)
        set({ data, loading: false, error: undefined });
      return data;
    } catch (error) {
      if (id === sequence.current)
        set((prev) => ({ ...prev, loading: false, error }));
      throw error;
    }
  });
  const run = useMemoizedFn((...params: P) => {
    void runAsync(...params).catch(() => {
      /* Error is exposed in state. */
    });
  });
  return { ...state, run, runAsync, cancel };
}
