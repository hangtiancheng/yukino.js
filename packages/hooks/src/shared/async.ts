import {
  useMemo,
  useRef,
  useEffect,
  useState,
  type DependencyList,
} from "react";
import useMemoizedFn from "../use-memorized-fn/index.js";
import useCreation from "../use-creation/index.js";

// https://github.com/hangtiancheng/yukino.js
export function useTask(
  start: (signal: AbortSignal) => PromiseLike<void>,
  deps: DependencyList,
) {
  const token = useCreation(() => ({}), deps);
  const execute = useMemoizedFn(start);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    void (async () => execute(controller.signal))().catch((reason) => {
      if (!controller.signal.aborted) setError(() => reason);
    });
    return () => controller.abort();
  }, [execute, token]);
  return error;
}

// https://github.com/hangtiancheng/yukino-dev-agent
export function useMarkdown(
  text: string,
  render: (value: string) => Promise<string>,
) {
  const [result, set] = useState<{ text: string; html: string }>();
  const error = useTask(
    async (signal) => {
      const html = await render(text);
      if (!signal.aborted) set({ text, html });
    },
    [text],
  );
  return { html: result?.text === text ? result.html : null, error };
}

// https://github.com/hangtiancheng/yukino-codegen
export function useSlashMatches<
  T extends { name: string; aliases?: readonly string[] },
>(value: string, candidates: readonly T[], limit = 8) {
  return useMemo(() => {
    if (!/^\/\S*$/.test(value)) return [];
    const query = value.slice(1).toLowerCase();
    return candidates
      .filter((item) =>
        [item.name, ...(item.aliases ?? [])].some((name) =>
          name.toLowerCase().startsWith(query),
        ),
      )
      .slice(0, limit);
  }, [value, candidates, limit]);
}

// https://github.com/hangtiancheng/yukino-code
// https://github.com/hangtiancheng/yukino-codegen
export function useWebSocket(
  url: string | null,
  onMessage: (event: MessageEvent) => void,
) {
  const ref = useRef<WebSocket | null>(null);
  const [readyState, set] = useState<number>(3);
  const [error, setError] = useState<unknown>();
  const receive = useMemoizedFn(onMessage);
  useEffect(() => {
    setError(undefined);
    if (!url) {
      set(3);
      return;
    }
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch (err) {
      setError(err);
      set(3);
      return;
    }
    ref.current = socket;
    const sync = () => set(socket.readyState);
    sync();
    socket.onopen = socket.onclose = sync;
    socket.onmessage = receive;
    socket.onerror = (event) => setError(event);
    return () => {
      ref.current = null;
      socket.onopen = socket.onclose = socket.onmessage = socket.onerror = null;
      socket.close();
    };
  }, [url, receive]);
  const send = useMemoizedFn((message: Parameters<WebSocket["send"]>[0]) => {
    if (ref.current?.readyState !== 1) return false;
    ref.current.send(message);
    return true;
  });
  return { readyState, send, error };
}

// https://github.com/hangtiancheng/wanproxy
// https://github.com/hangtiancheng/yukino-code
export function useMonitor<T>(
  load: (signal: AbortSignal) => Promise<T>,
  intervalMs: number | null = 2000,
) {
  const [status, setStatus] = useState<T>();
  const [error, setError] = useState<unknown>();
  const read = useMemoizedFn(load);
  useEffect(() => {
    if (intervalMs === null) return;
    const delay = intervalMs;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const next = await read(signal);
        if (!signal.aborted) {
          setStatus(() => next);
          setError(undefined);
        }
      } catch (reason) {
        if (!signal.aborted) setError(() => reason);
      }
      if (!signal.aborted) timer = setTimeout(poll, delay);
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [intervalMs, read]);
  return { status, error };
}

// https://github.com/hangtiancheng/yukino-code
export function useUpdateNotice(
  check: (signal: AbortSignal) => Promise<string | undefined>,
) {
  const [version, set] = useState<string>();
  const error = useTask(async (signal) => {
    const release = await check(signal);
    if (!signal.aborted) set(release);
  }, []);
  return { noticeVersion: version, error, dismissNotice: () => set(undefined) };
}

// https://github.com/hangtiancheng/r
export function useConnectedStore<T extends { connect(): void | (() => void) }>(
  create: () => T,
) {
  const [store] = useState(create);
  useEffect(() => store.connect(), [store]);
  return store;
}
