# Services, caching, and request lifetimes

Use `ServiceManager<Request, Data>` to share a transport, metadata, cache, and
in-flight work. Use a `Service` instance for the request queue of an individual
consumer. A request has a typed `name` and can carry its own fields. A returned
`ServiceResult` is discriminated by `ok`, with the payload in `response.data`
on success and `error` on failure.

```ts
import { Service, ServiceManager, type ServiceRequest } from "@yukino.js/backbone";

interface NoteRequest extends ServiceRequest {
  readonly name: "note";
  readonly id: number;
}

interface Note {
  readonly title: string;
}

function createNoteService(load: (id: number) => Promise<Note>) {
  const manager = new ServiceManager<NoteRequest, Note>(({ id }) => load(id));
  manager.register({ request: { name: "note", id: 1, cacheTtl: 10_000 } });
  return new Service(manager);
}
```

Register default requests with `manager.register({ request, before, after,
invalidates })`. A registered name resolves to its defaults, and a request
object can override those fields. An unknown name rejects the operation.
`before` runs before transport and `after` receives the response. A successful
request can invalidate the named caches. Use `manager.get(target)` for a
single request or `service.all(targets)` for a queued batch.

## Cache and concurrency

- Set positive `cacheTtl` in milliseconds to enable caching and in-flight deduplication. The manager cache is bounded by `capacity`, and the default key uses stable serialization of the request. A custom `cacheKey` should include every request field that affects the result, plus any caller scope required by the transport.
- `service.refresh(targets)` bypasses a stored response while reusing matching in-flight work. `manager.clear(...names)` evicts responses and invalidates in-flight cache entries for those names. The already running transport may still settle for its original caller.
- Batches run sequentially per `Service`; requests within a batch can run concurrently. `all` and `forEachResult` return results in input order. `forEachResult` calls its callback in completion order with the original index and a final-completion flag.
- `service.destroy()` aborts the consumer queue and stops result callbacks. Use the `AbortSignal` passed to `service.enqueue(task)` for work that can be canceled. Manager transports receive the request object and may be shared across consumers. Capture a view-owned service with `this.capture(key, service, (value) => value.destroy())`.

See `src/service.ts` and `tests/service.test.ts` for hook ordering, expiry,
deduplication, invalidation, and queue behavior.
