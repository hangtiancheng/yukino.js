import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type SetStateAction,
} from "react";
import useMemoizedFn from "../use-memorized-fn/index.js";

// https://github.com/hangtiancheng/yukino-chat
// https://github.com/hangtiancheng/yukino-codegen
export function useMediaQuery(query: string, serverValue = false) {
  const media = useMemo(
    () =>
      typeof window === "undefined" ? undefined : window.matchMedia?.(query),
    [query],
  );
  const subscribe = useCallback(
    (notify: () => void) => {
      media?.addEventListener("change", notify);
      return () => media?.removeEventListener("change", notify);
    },
    [media],
  );
  return useSyncExternalStore(
    subscribe,
    () => media?.matches ?? serverValue,
    () => serverValue,
  );
}

// https://github.com/hangtiancheng/wanproxy
// https://github.com/hangtiancheng/yukino-chat
// https://github.com/hangtiancheng/yukino-dev-agent
export const useIsMobile = () => useMediaQuery("(max-width: 47.9375rem)");

// https://github.com/hangtiancheng/yukino-chat
export const useIsTouch = () => useMediaQuery("(pointer: coarse)");

function subscribeStorage(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("yukino:storage", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("yukino:storage", notify);
  };
}
function read(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

// https://github.com/hangtiancheng/h
export function useLocalStorage<T>(key: string, initial: T) {
  const raw = useSyncExternalStore(
    subscribeStorage,
    () => read(key),
    () => null,
  );
  const [fallback, setFallback] = useState<{ key: string; value: T }>();
  const decode = useCallback(
    (value: string | null): T => {
      if (fallback?.key === key) return fallback.value;
      if (value !== null)
        try {
          return JSON.parse(value) as T;
        } catch {
          return initial;
        }
      return initial;
    },
    [initial, key, fallback],
  );
  const value = useMemo(() => decode(raw), [raw, decode]);
  const set = useMemoizedFn((action: SetStateAction<T>) => {
    const next =
      typeof action === "function"
        ? (action as (prev: T) => T)(decode(read(key)))
        : action;
    try {
      if (next === undefined) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(next));
      setFallback(undefined);
      window.dispatchEvent(new Event("yukino:storage"));
    } catch {
      setFallback({ key, value: next });
    }
  });
  return [value, set] as const;
}
export type Theme = "light" | "dark" | "system";

// https://github.com/hangtiancheng/fe260228
// https://github.com/hangtiancheng/r
// https://github.com/hangtiancheng/wanproxy
// https://github.com/hangtiancheng/yukino-chat
// https://github.com/hangtiancheng/yukino-code
// https://github.com/hangtiancheng/yukino-dev-agent
export function useTheme(key = "yukino-theme") {
  const [saved, changeTheme] = useLocalStorage<Theme>(key, "system");
  const theme = saved === "light" || saved === "dark" ? saved : "system";
  const dark = useMediaQuery("(prefers-color-scheme: dark)");
  const resolvedTheme = theme === "system" ? (dark ? "dark" : "light") : theme;
  return { theme, resolvedTheme, changeTheme } as const;
}

function subscribeHistory(notify: () => void) {
  window.addEventListener("popstate", notify);
  window.addEventListener("hashchange", notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener("hashchange", notify);
  };
}
function navigate(method: "pushState" | "replaceState", url: string) {
  window.history[method](window.history.state, "", url);
  window.dispatchEvent(
    new PopStateEvent("popstate", { state: window.history.state }),
  );
}

// https://github.com/hangtiancheng/h
export function useHistory() {
  const url = useSyncExternalStore(
    subscribeHistory,
    () => window.location.href,
    () => "",
  );
  return [
    url,
    useCallback((url: string) => navigate("pushState", url), []),
    useCallback((url: string) => navigate("replaceState", url), []),
  ] as const;
}

// https://github.com/hangtiancheng/h
export function useCookie(key: string, initial = "") {
  const name = encodeURIComponent(key) + "=";
  const [value, set] = useState(initial);
  useEffect(() => {
    const found = document.cookie.split(/;\s*/).find((v) => v.startsWith(name));
    try {
      set(found ? decodeURIComponent(found.slice(name.length)) : initial);
    } catch {
      set(initial);
    }
  }, [name, initial]);
  const write = useMemoizedFn((next: string, maxAge?: number) => {
    document.cookie =
      name +
      encodeURIComponent(next) +
      "; Path=/; SameSite=Lax" +
      (maxAge === undefined ? "" : "; Max-Age=" + Math.floor(maxAge));
    set(maxAge !== undefined && maxAge <= 0 ? "" : next);
  });
  return [value, write, useMemoizedFn(() => write("", 0))] as const;
}

// https://github.com/hangtiancheng/yukino-codegen
export function useWindowMessage<T>(
  origin: string,
  accept: (value: unknown) => value is T,
  receive: (value: T) => void,
  source?: Window | null,
) {
  const handle = useMemoizedFn((event: MessageEvent) => {
    if (
      event.origin === origin &&
      (source === undefined || source === event.source) &&
      accept(event.data)
    )
      receive(event.data);
  });
  useEffect(() => {
    window.addEventListener("message", handle);
    return () => window.removeEventListener("message", handle);
  }, [handle]);
}
