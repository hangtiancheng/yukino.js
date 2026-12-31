import {
  useRef,
  useContext,
  useEffect,
  useState,
  type Context,
  type RefObject,
  type SetStateAction,
} from "react";
import useMemoizedFn from "../use-memorized-fn/index.js";

// https://github.com/hangtiancheng/fe260228
// https://github.com/hangtiancheng/wanproxy
// https://github.com/hangtiancheng/yukino-code
// https://github.com/hangtiancheng/yukino-codegen
// https://github.com/hangtiancheng/yukino-dev-agent
// https://github.com/hangtiancheng/yukino-sentry
export function useRequiredContext<T>(context: Context<T | null>) {
  const value = useContext(context);
  if (value == null)
    throw new Error(
      "Missing provider for " + (context.displayName ?? "context"),
    );
  return value;
}

// https://github.com/hangtiancheng/yukino-code
// https://github.com/hangtiancheng/yukino-codegen
export function useSubscription<T>(
  subscribe: (notify: (value: T) => void) => () => void,
  initial: T,
) {
  const [value, set] = useState(() => initial);
  useEffect(() => subscribe((next) => set(() => next)), [subscribe]);
  return value;
}

// https://github.com/hangtiancheng/yukino-code
export function useInputDraft<T>(
  initial: T,
  saved?: RefObject<T | null>,
  onChange?: (value: T) => void,
) {
  const [draft, set] = useState(() => saved?.current ?? initial);
  const latest = useRef(draft);
  const update = useMemoizedFn((action: SetStateAction<T>) => {
    const next =
      typeof action === "function"
        ? (action as (prev: T) => T)(latest.current)
        : action;
    latest.current = next;
    if (saved) saved.current = next;
    set(() => next);
    onChange?.(next);
  });
  return [draft, update] as const;
}
