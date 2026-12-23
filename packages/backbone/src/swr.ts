import { computed, signal, type ReadonlySignal } from "@preact/signals-core";
import { hashKey, QueryClient, QueryObserver, type QueryKey } from "@tanstack/query-core";
import { useEffect, useMemo } from "./hooks.js";

export { QueryClient };
const shared = new QueryClient();

export interface SWROptions {
  client?: QueryClient;
  /** Milliseconds before a cached result is eligible for background refresh. */
  staleTime?: number;
  refreshInterval?: number;
  revalidateOnFocus?: boolean;
  revalidateOnReconnect?: boolean;
  retry?: boolean | number;
}

export interface SWRResult<T> {
  readonly data: ReadonlySignal<T | undefined>;
  readonly error: ReadonlySignal<unknown>;
  readonly isLoading: ReadonlySignal<boolean>;
  readonly isValidating: ReadonlySignal<boolean>;
  revalidate(): Promise<T | undefined>;
  mutate(value: T | ((previous: T | undefined) => T)): Promise<void>;
}

function normalize(key: string | QueryKey | null) {
  return typeof key === "string" ? [key] : key;
}

/** Keys are shared per client. Use null to pause and detach the current request. */
export function useSWR<T, const K extends string | QueryKey = string>(
  key: K | null,
  fetcher: (key: K, signal: AbortSignal) => T | Promise<T>,
  {
    client = shared,
    staleTime = 0,
    refreshInterval = 0,
    revalidateOnFocus = true,
    revalidateOnReconnect = true,
    retry = false,
  }: SWROptions = {},
): SWRResult<T> {
  const queryKey = normalize(key);
  const hash = queryKey && hashKey(queryKey);
  const resource = useMemo(() => {
    const latest = { current: fetcher };
    const observer =
      queryKey && key !== null
        ? new QueryObserver<T, unknown>(client, {
            queryKey,
            queryFn: ({ signal }) => latest.current(key, signal),
            staleTime,
            refetchInterval: refreshInterval,
            retry,
            refetchOnWindowFocus: revalidateOnFocus,
            refetchOnReconnect: revalidateOnReconnect,
          })
        : null;
    const result = signal(observer?.getCurrentResult());
    const api: SWRResult<T> = {
      data: computed(() => result.value?.data),
      error: computed(() => result.value?.error ?? null),
      isLoading: computed(() => result.value?.isPending === true && !result.value.isPaused),
      isValidating: computed(() => result.value?.isFetching ?? false),
      async revalidate() {
        return (await observer?.refetch({ cancelRefetch: false, throwOnError: true }))?.data;
      },
      async mutate(value) {
        if (!queryKey) return;
        await client.cancelQueries({ queryKey, exact: true });
        client.setQueryData<T>(queryKey, value);
      },
    };
    return { api, observer, result, latest };
  }, [
    client,
    hash,
    typeof key,
    staleTime,
    refreshInterval,
    retry,
    revalidateOnFocus,
    revalidateOnReconnect,
  ]);

  useEffect(() => {
    resource.latest.current = fetcher;
  });
  useEffect(() => {
    const { observer, result } = resource;
    if (!observer) return;
    client.mount();
    const stop = observer.subscribe((next) => {
      result.value = next;
    });
    result.value = observer.getCurrentResult();
    return () => {
      stop();
      client.unmount();
    };
  }, [resource]);
  return resource.api;
}
