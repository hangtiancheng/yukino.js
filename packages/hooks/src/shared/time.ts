import { useEffect, useState } from "react";
import useMemoizedFn from "../use-memorized-fn/index.js";

// https://github.com/hangtiancheng/h
export function useTimeout(callback: () => void, delay: number | null) {
  const fire = useMemoizedFn(callback);
  useEffect(() => {
    if (delay === null) return;
    const timer = setTimeout(fire, delay);
    return () => clearTimeout(timer);
  }, [delay, fire]);
}

// https://github.com/hangtiancheng/h
export function useInterval(callback: () => void, delay: number | null) {
  const fire = useMemoizedFn(callback);
  useEffect(() => {
    if (delay === null) return;
    const timer = setInterval(fire, delay);
    return () => clearInterval(timer);
  }, [delay, fire]);
}

// https://github.com/hangtiancheng/yukino-chat
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [result, set] = useState(() => value);
  useEffect(() => {
    const id = setTimeout(() => set(() => value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return result;
}

// https://github.com/hangtiancheng/yukino-chat
export function useElapsedSeconds(since: number | null) {
  const [now, set] = useState(Date.now);
  useEffect(() => set(Date.now()), [since]);
  useInterval(() => set(Date.now()), since === null ? null : 1000);
  return since === null ? 0 : Math.max(0, Math.floor((now - since) / 1000));
}

// https://github.com/hangtiancheng/yukino.js
export function useAbortSignal() {
  const [controller, set] = useState(() => new AbortController());
  useEffect(() => {
    if (controller.signal.aborted) {
      set(new AbortController());
      return;
    }
    return () => controller.abort();
  }, [controller]);
  return controller.signal;
}

// https://github.com/hangtiancheng/wanproxy
export function usePageSignal() {
  const signal = useAbortSignal();
  return useMemoizedFn(() => signal);
}
