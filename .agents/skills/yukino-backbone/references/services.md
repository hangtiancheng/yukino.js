# Services, caching, and request lifetimes

## SWR

Import `useSWR` and optional `QueryClient` from `@yukino.js/backbone/swr`.
Call `useSWR(key, (key, signal) => load(key, signal), options)` inside a function component.
Use string or array keys including every request input, or pass null to disable a query.
Read the signals `data`, `error`, `isLoading` and `isValidating`. Bind them directly in JSX
where possible. A stale result remains visible during refresh. Call `await revalidate()`
for a manual refresh, or `await mutate(valueOrUpdater)` to update cached data.
Use `options.client` to isolate users and `options.staleTime` for freshness in milliseconds.
See `src/swr.ts` and `tests/swr.test.tsx`.

## Registered requests

Share a `ServiceClient<Request, Data>` across consumers to reuse a transport,
request definitions, cached responses, and in-flight work. Create a
`ServiceQueue` per consumer to serialize batches and control cancellation.
A `ServiceResult` exposes `response.data` when `ok` is true and `request` and
`error` on failure.

```ts
import {
  ServiceClient,
  ServiceQueue,
  type ServiceRequest,
} from "@yukino.js/backbone/service";

interface NoteRequest extends ServiceRequest {
  readonly name: "note";
  readonly id: number;
}

interface Note {
  readonly title: string;
}

function createNoteQueue(load: (id: number) => Promise<Note>) {
  const client = new ServiceClient<NoteRequest, Note>(({ id }) => load(id));
  client.register({ request: { name: "note", id: 1, cacheTtlMs: 10_000 } });
  return new ServiceQueue(client);
}
```

Register defaults with `client.register({ request, before, after, invalidates })`.
Pass a registered name to `client.request("note")` or supply an object to
override defaults. An unknown string name rejects the operation. An object request can run without registration. Use
`client.getDefinition(name)` to inspect the registered definition. The `before`
hook runs before transport, and `after` receives the response. A successful
request can invalidate named caches.

## Cache and concurrency

- Set positive `cacheTtlMs` to enable caching and in-flight deduplication. The cache is bounded by `capacity`. The default cache key uses stable serialization. Include every field that affects the result and the caller scope in a custom `cacheKey`.
- Use `client.getCached(target)` for a cache lookup. Pass `{ refresh: true }` to `request` or `batch` to bypass a stored response while reusing matching in-flight work.
- `client.invalidate(...names)` evicts matching responses and prevents pending work from repopulating them. With no arguments it invalidates all names. Running requests can still settle for their original callers.
- `queue.batch([target], { onResult })` returns results in input order. Requests within a batch run concurrently. The callback receives each result in completion order, its original index and a flag for the last completion. The queue waits for all requests and asynchronous callbacks before starting the next batch, including when a callback fails.
- `queue.destroy()` aborts the queue and stops delivery of further results. Use the `AbortSignal` passed to `queue.enqueue(task)` for cancelable work. A shared transport can outlive a queue. Use `useEffect(() => () => queue.destroy(), [queue])` for a component-owned queue.

See `src/service.ts`, `tests/core.test.ts`, and `tests/service.test.ts` for hook ordering, expiry, deduplication, invalidation, and queue behavior.
