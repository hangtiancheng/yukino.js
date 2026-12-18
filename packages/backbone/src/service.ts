import { LRUCache } from "lru-cache";
import PQueue from "p-queue";
import { configure } from "safe-stable-stringify";
import { EventEmitter } from "./event-emitter.js";

type Awaitable<Value> = Value | PromiseLike<Value>;

export interface ServiceRequest {
  readonly name: string;
  readonly cacheTtlMs?: number;
}

export interface ServiceResponse<Request extends ServiceRequest, Data> {
  readonly request: Readonly<Request>;
  readonly data: Data;
}

export type ServiceResult<Request extends ServiceRequest, Data> =
  | { readonly ok: true; readonly response: ServiceResponse<Request, Data> }
  | { readonly ok: false; readonly request: Readonly<Request>; readonly error: unknown };

export type ServiceTarget<Request extends ServiceRequest> = Request | Request["name"];

export interface ServiceDefinition<Request extends ServiceRequest, Data> {
  readonly request: Readonly<Request>;
  readonly before?: (request: Readonly<Request>) => Awaitable<void>;
  readonly after?: (response: ServiceResponse<Request, Data>) => Awaitable<void>;
  readonly invalidates?: readonly Request["name"][];
}

export interface ServiceClientOptions<Request extends ServiceRequest> {
  readonly capacity?: number;
  readonly cacheKey?: (request: Readonly<Request>) => string;
}

export interface RequestOptions {
  readonly refresh?: boolean;
}

export interface BatchOptions<Request extends ServiceRequest, Data> extends RequestOptions {
  readonly onResult?: (
    result: ServiceResult<Request, Data>,
    index: number,
    finished: boolean,
  ) => Awaitable<void>;
}

interface ServiceEvents<Request extends ServiceRequest, Data> {
  begin: Readonly<Request>;
  end: ServiceResult<Request, Data>;
}

interface CachedResponse<Request extends ServiceRequest, Data> {
  readonly response: ServiceResponse<Request, Data>;
  readonly expiresAt: number;
}

interface InFlight<Request extends ServiceRequest, Data> {
  readonly name: Request["name"];
  readonly result: Promise<ServiceResult<Request, Data>>;
}

export class ServiceClient<Request extends ServiceRequest, Data> extends EventEmitter<
  ServiceEvents<Request, Data>
> {
  readonly #transport: (request: Readonly<Request>) => Awaitable<Data>;
  readonly #cacheKey: (request: Readonly<Request>) => string;
  readonly #cache: LRUCache<string, CachedResponse<Request, Data>>;
  readonly #definitions = new Map<Request["name"], ServiceDefinition<Request, Data>>();
  readonly #inFlight = new Map<string, InFlight<Request, Data>>();

  constructor(
    transport: (request: Readonly<Request>) => Awaitable<Data>,
    { capacity = 20, cacheKey = defaultCacheKey }: ServiceClientOptions<Request> = {},
  ) {
    super();
    this.#transport = transport;
    this.#cacheKey = cacheKey;
    this.#cache = new LRUCache({ max: capacity });
  }

  register(...definitions: readonly ServiceDefinition<Request, Data>[]): this {
    for (const entry of definitions) {
      const name = entry.request.name;
      this.invalidate(name);
      this.#definitions.set(
        name,
        Object.freeze({
          ...entry,
          request: Object.freeze({ ...entry.request }),
          ...(entry.invalidates && { invalidates: Object.freeze([...entry.invalidates]) }),
        }),
      );
    }
    return this;
  }

  getDefinition(name: Request["name"]): ServiceDefinition<Request, Data> | undefined {
    return this.#definitions.get(name);
  }

  #resolve(target: ServiceTarget<Request>): Readonly<Request> {
    const definition = this.getDefinition(typeof target === "string" ? target : target.name);
    if (typeof target !== "string") return Object.freeze({ ...definition?.request, ...target });
    if (!definition) throw new Error(`Unknown service request "${target}"`);
    return definition.request;
  }

  #key(request: Readonly<Request>): string | undefined {
    return request.cacheTtlMs && request.cacheTtlMs > 0
      ? JSON.stringify([request.name, this.#cacheKey(request)])
      : undefined;
  }

  #cached(key: string): ServiceResponse<Request, Data> | undefined {
    const cached = this.#cache.get(key);
    if (!cached) return undefined;
    if (cached.expiresAt > Date.now()) return cached.response;
    this.#cache.delete(key);
    return undefined;
  }

  getCached(target: ServiceTarget<Request>): ServiceResponse<Request, Data> | undefined {
    const key = this.#key(this.#resolve(target));
    return key === undefined ? undefined : this.#cached(key);
  }

  invalidate(...names: readonly Request["name"][]): void {
    if (!names.length) {
      this.#cache.clear();
      this.#inFlight.clear();
      return;
    }
    const selected = new Set(names);
    const expired: string[] = [];
    for (const [key, { response }] of this.#cache) {
      if (selected.has(response.request.name)) expired.push(key);
    }
    for (const key of expired) this.#cache.delete(key);
    for (const [key, { name }] of this.#inFlight) {
      if (selected.has(name)) this.#inFlight.delete(key);
    }
  }

  async request(
    target: ServiceTarget<Request>,
    { refresh = false }: RequestOptions = {},
  ): Promise<ServiceResult<Request, Data>> {
    const request = this.#resolve(target);
    let key: string | undefined;
    try {
      key = this.#key(request);
    } catch (error) {
      return { ok: false, request, error };
    }

    if (key !== undefined) {
      const active = this.#inFlight.get(key);
      if (active) return active.result;
      if (!refresh) {
        const response = this.#cached(key);
        if (response) return { ok: true, response };
      }
    }

    const definition = this.getDefinition(request.name);
    // Publish the promise before hooks can start a second request for this key.
    const result = Promise.resolve().then(async () => {
      const outcome = await this.#execute(request, definition);
      // An invalidation may already have replaced this flight.
      if (key === undefined || this.#inFlight.get(key)?.result === result) {
        if (key !== undefined) this.#inFlight.delete(key);
        if (outcome.ok) {
          if (definition?.invalidates?.length) this.invalidate(...definition.invalidates);
          if (key !== undefined) {
            this.#cache.set(key, {
              response: outcome.response,
              expiresAt: Date.now() + (request.cacheTtlMs ?? 0),
            });
          }
        }
      }
      this.emit("end", outcome);
      return outcome;
    });
    if (key !== undefined) this.#inFlight.set(key, { name: request.name, result });
    return result;
  }

  async #execute(
    request: Readonly<Request>,
    definition: ServiceDefinition<Request, Data> | undefined,
  ): Promise<ServiceResult<Request, Data>> {
    try {
      this.emit("begin", request);
      await definition?.before?.(request);
      const response = Object.freeze({ request, data: await this.#transport(request) });
      await definition?.after?.(response);
      return { ok: true, response };
    } catch (error) {
      return { ok: false, request, error };
    }
  }
}

const serializeCacheKey = configure({ strict: true });

function defaultCacheKey(request: Readonly<ServiceRequest>): string {
  return serializeCacheKey([request]);
}

export class ServiceQueue<Request extends ServiceRequest, Data> {
  readonly #client: ServiceClient<Request, Data>;
  readonly #lifetime = new AbortController();
  readonly #queue = new PQueue({ concurrency: 1 });

  constructor(client: ServiceClient<Request, Data>) {
    this.#client = client;
  }

  batch(
    targets: readonly ServiceTarget<Request>[],
    { refresh = false, onResult }: BatchOptions<Request, Data> = {},
  ): Promise<readonly ServiceResult<Request, Data>[]> {
    const requests = [...targets];
    return this.enqueue(async (signal) => {
      let completed = 0;
      const tasks = requests.map(async (target, index) => {
        const result = await this.#client.request(target, { refresh });
        completed++;
        if (!signal.aborted) await onResult?.(result, index, completed === requests.length);
        return result;
      });
      // A failed callback must not let the next batch overtake pending siblings.
      const settled = await Promise.allSettled(tasks);
      return settled.map((entry) => {
        if (entry.status === "rejected") throw entry.reason;
        return entry.value;
      });
    });
  }

  enqueue<Result>(task: (signal: AbortSignal) => Awaitable<Result>): Promise<Result> {
    const signal = this.#lifetime.signal;
    return this.#queue.add(
      async () => {
        await Promise.resolve();
        signal.throwIfAborted();
        return task(signal);
      },
      { signal },
    );
  }

  destroy(): void {
    this.#lifetime.abort();
  }
}
