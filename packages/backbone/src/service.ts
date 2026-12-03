import { LRUCache } from "lru-cache";
import PQueue from "p-queue";
import { configure } from "safe-stable-stringify";
import { EventEmitter } from "./event-emitter.js";

type Awaitable<Value> = Value | PromiseLike<Value>;

export interface ServiceRequest {
  readonly name: string;
  readonly cacheTtl?: number;
}

export interface ServiceResponse<Request extends ServiceRequest, Data> {
  readonly request: Readonly<Request>;
  readonly data: Data;
}

export type ServiceResult<Request extends ServiceRequest, Data> =
  | { readonly ok: true; readonly response: ServiceResponse<Request, Data> }
  | { readonly ok: false; readonly request: Readonly<Request>; readonly error: unknown };

export type ServiceTarget<Request extends ServiceRequest> = Request | Request["name"];

export interface ServiceMetadata<Request extends ServiceRequest, Data> {
  readonly request: Request;
  readonly before?: (request: Readonly<Request>) => Awaitable<void>;
  readonly after?: (response: ServiceResponse<Request, Data>) => Awaitable<void>;
  readonly invalidates?: readonly Request["name"][];
}

export interface ServiceManagerOptions<Request extends ServiceRequest> {
  readonly capacity?: number;
  readonly cacheKey?: (request: Readonly<Request>) => string;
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

export class ServiceManager<Request extends ServiceRequest, Data> extends EventEmitter<
  ServiceEvents<Request, Data>
> {
  readonly #transport: (request: Readonly<Request>) => Awaitable<Data>;
  readonly #cacheKey: (request: Readonly<Request>) => string;
  readonly #cache: LRUCache<string, CachedResponse<Request, Data>>;
  readonly #metadata = new Map<Request["name"], ServiceMetadata<Request, Data>>();
  readonly #inFlight = new Map<string, InFlight<Request, Data>>();

  constructor(
    transport: (request: Readonly<Request>) => Awaitable<Data>,
    { capacity = 20, cacheKey = defaultCacheKey }: ServiceManagerOptions<Request> = {},
  ) {
    super();
    this.#transport = transport;
    this.#cacheKey = cacheKey;
    this.#cache = new LRUCache({ max: capacity });
  }

  register(...metadata: readonly ServiceMetadata<Request, Data>[]): this {
    for (const entry of metadata) {
      const name = entry.request.name;
      this.clear(name);
      this.#metadata.set(name, { ...entry, request: { ...entry.request } });
    }
    return this;
  }

  metadata(name: Request["name"]): ServiceMetadata<Request, Data> | undefined {
    return this.#metadata.get(name);
  }

  #resolve(target: ServiceTarget<Request>): Readonly<Request> {
    const metadata = this.metadata(typeof target === "string" ? target : target.name);
    if (typeof target !== "string") return Object.freeze({ ...metadata?.request, ...target });
    if (!metadata) throw new Error(`Unknown service request "${target}"`);
    return Object.freeze({ ...metadata.request });
  }

  #key(request: Readonly<Request>): string | undefined {
    return request.cacheTtl && request.cacheTtl > 0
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

  cached(target: ServiceTarget<Request>): ServiceResponse<Request, Data> | undefined {
    const key = this.#key(this.#resolve(target));
    return key === undefined ? undefined : this.#cached(key);
  }

  clear(...names: readonly Request["name"][]): void {
    const selected = new Set(names);
    for (const [key, { response }] of this.#cache.entries()) {
      if (selected.has(response.request.name)) this.#cache.delete(key);
    }
    for (const [key, { name }] of this.#inFlight) {
      if (selected.has(name)) this.#inFlight.delete(key);
    }
  }

  async get(
    target: ServiceTarget<Request>,
    refresh = false,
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

    const requestKey = key;
    const metadata = this.metadata(request.name);
    const result: Promise<ServiceResult<Request, Data>> = Promise.resolve().then(async () => {
      let outcome: ServiceResult<Request, Data>;
      try {
        this.emit("begin", request);
        await metadata?.before?.(request);
        const response = { request, data: await this.#transport(request) };
        await metadata?.after?.(response);
        if (requestKey === undefined || this.#inFlight.get(requestKey)?.result === result) {
          if (metadata?.invalidates?.length) this.clear(...metadata.invalidates);
          if (requestKey !== undefined) {
            this.#cache.set(requestKey, {
              response,
              expiresAt: Date.now() + (request.cacheTtl ?? 0),
            });
          }
        }
        outcome = { ok: true, response };
      } catch (error) {
        outcome = { ok: false, request, error };
      } finally {
        if (requestKey !== undefined && this.#inFlight.get(requestKey)?.result === result) {
          this.#inFlight.delete(requestKey);
        }
      }
      this.emit("end", outcome);
      return outcome;
    });
    if (requestKey !== undefined) this.#inFlight.set(requestKey, { name: request.name, result });
    return result;
  }
}

const serializeCacheKey = configure({ strict: true });

function defaultCacheKey(request: Readonly<ServiceRequest>): string {
  return serializeCacheKey([request]);
}

export class Service<Request extends ServiceRequest, Data> {
  readonly #manager: ServiceManager<Request, Data>;
  readonly #lifetime = new AbortController();
  readonly #queue = new PQueue({ concurrency: 1 });

  constructor(manager: ServiceManager<Request, Data>) {
    this.#manager = manager;
  }

  all(
    targets: ServiceTarget<Request> | readonly ServiceTarget<Request>[],
  ): Promise<readonly ServiceResult<Request, Data>[]> {
    return this.#send(targets, false);
  }

  refresh(
    targets: ServiceTarget<Request> | readonly ServiceTarget<Request>[],
  ): Promise<readonly ServiceResult<Request, Data>[]> {
    return this.#send(targets, true);
  }

  forEachResult(
    targets: ServiceTarget<Request> | readonly ServiceTarget<Request>[],
    onResult: (result: ServiceResult<Request, Data>, index: number, finished: boolean) => void,
  ): Promise<readonly ServiceResult<Request, Data>[]> {
    return this.#send(targets, false, onResult);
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

  #send(
    targets: ServiceTarget<Request> | readonly ServiceTarget<Request>[],
    refresh: boolean,
    onResult?: (result: ServiceResult<Request, Data>, index: number, finished: boolean) => void,
  ): Promise<readonly ServiceResult<Request, Data>[]> {
    const requests = typeof targets === "string" || "name" in targets ? [targets] : [...targets];
    return this.enqueue(async (signal) => {
      let completed = 0;
      return Promise.all(
        requests.map(async (request, index) => {
          const result = await this.#manager.get(request, refresh);
          completed++;
          if (!signal.aborted) onResult?.(result, index, completed === requests.length);
          return result;
        }),
      );
    });
  }
}
