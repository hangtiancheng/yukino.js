import { describe, expect, test, vi } from "vitest";
import {
  EventEmitter,
  Router,
  ServiceQueue,
  ServiceClient,
  State,
  batch,
  effect,
  joinPath,
  parseUrl,
  appendQuery,
} from "@yukino.js/backbone";
import type { Navigation, ServiceRequest } from "@yukino.js/backbone";

describe("events and state", () => {
  test("takes one-time listeners out before firing and respects removal during dispatch", () => {
    const events = new EventEmitter<{ count: number }>();
    const seen: number[] = [];
    events.once("count", (count) => {
      seen.push(count);
      events.emit("count", count + 1);
    });
    events.on("count", () => events.off("count"));
    events.on("count", (count) => seen.push(count * 10));
    events.emit("count", 2);
    events.emit("count", 3);
    expect(seen).toEqual([2]);
  });

  test("isolates symbol and wildcard-named events and handles repeated subscriptions", () => {
    const event = Symbol("event");
    const events = new EventEmitter<{ [event]: number; "*": string }>();
    const listener = vi.fn();
    const wildcard = vi.fn();
    const stop = events.on(event, listener);
    expect(events.on(event, listener)).toBe(stop);
    events.on("*", wildcard);
    events.emit(event, 1);
    events.off(event, listener);
    events.on(event, listener);
    stop();
    events.emit(event, 2);
    events.emit("*", "literal");

    expect(listener.mock.calls).toEqual([[1], [2]]);
    expect(wildcard).toHaveBeenCalledExactlyOnceWith("literal");
  });

  test("commits state writes immediately and batches signal effects by key", () => {
    const state = new State({ count: 0, quiet: "" });
    const onChange = vi.fn();
    const count = state.select("count");
    const read = vi.fn(() => count.value);
    const dispose = effect(() => {
      read();
    });
    state.on("change", onChange);
    const change = state.patch({ count: 1, quiet: "change" });
    expect(state.snapshot().count).toBe(1);
    expect(state.get("count")).toBe(1);
    expect(state.select("count")).toBe(count);
    expect(change?.keys).toEqual(["count", "quiet"]);
    expect(change?.previous).toEqual({ count: 0, quiet: "" });
    expect(change?.current).toEqual({ count: 1, quiet: "change" });
    batch(() => {
      state.patch({ count: 2 });
      state.patch({ count: 3 });
      state.patch({ quiet: "separate" });
      expect(read).toHaveBeenCalledTimes(2);
    });
    expect(read.mock.results.map(({ value }) => value)).toEqual([0, 1, 3]);
    expect(state.patch({ quiet: "separate" })).toBeUndefined();
    expect(onChange).toHaveBeenCalledTimes(4);
    dispose();
  });

  test("removes retained state on the last idempotent release", () => {
    const state = new State({ item: "value" });
    const first = state.retain(["item"]);
    const second = state.retain(["item", "item"]);
    first();
    first();
    expect(state.get("item")).toBe("value");
    second();
    expect(state.get("item")).toBeUndefined();
    expect(state.lastChange?.keys).toEqual(["item"]);
  });

  test("supports symbol keys and unsubscribing from state snapshots", () => {
    const count = Symbol("count");
    const state = new State({ [count]: 0 });
    const seen: (number | undefined)[] = [];
    const unsubscribe = state.subscribe(() => seen.push(state.snapshot()[count]));
    state.patch({ [count]: 1 });
    unsubscribe();
    state.patch({ [count]: 2 });
    expect(seen).toEqual([1]);
    expect(state.lastChange?.keys).toEqual([count]);
    expect(state.snapshot()[count]).toBe(2);
  });
});

describe("routing", () => {
  test("parses and serializes URL parameters without inherited keys", () => {
    const { path, params } = parseUrl("/path?q=hello+world&__proto__=value#fragment");
    expect(path).toBe("/path");
    expect(params["q"]).toBe("hello world");
    expect(params["__proto__"]).toBe("value");
    expect(params["toString"]).toBeUndefined();
    expect(appendQuery("/path#fragment", { q: "a & b", empty: "", omitted: null })).toBe(
      "/path?q=a+%26+b&empty=#fragment",
    );
    expect(joinPath("https://example.test/a", "../b", "./c/")).toBe("https://example.test/b/c/");
  });

  test("supports deferred navigation, silent changes, and background browser changes", () => {
    window.history.replaceState(null, "", "/?global=1");
    const router = new Router(window, { defaultPath: "/home" });
    const onChange = vi.fn();
    router.on("change", onChange);
    router.start();

    try {
      let pending: Navigation | undefined;
      const unsubscribe = router.on("beforeNavigate", (navigation) => {
        pending = navigation;
        navigation.defer();
      });
      router.navigate("/blocked");
      expect(router.snapshot().path).toBe("/home");
      expect(window.location.hash).toBe("");
      pending?.cancel();
      router.navigate({ search: "hello" });
      pending?.resume();
      expect(router.snapshot().path).toBe("/home");
      expect(router.snapshot().get("search")).toBe("hello");
      unsubscribe();

      router.navigate("/another", { params: { global: "2" }, replace: true, silent: true });
      expect(router.snapshot().get("global")).toBe("2");
      expect(onChange).toHaveBeenCalledTimes(2);

      window.history.replaceState(null, "", "/?global=1#/browser");
      window.dispatchEvent(new PopStateEvent("popstate"));
      expect(router.snapshot().path).toBe("/browser");
      expect(router.lastChange?.params.get("global")).toEqual({ from: "2", to: "1" });
      expect(onChange).toHaveBeenCalledTimes(3);
    } finally {
      router.stop();
    }
  });

  test("retains the default route during parameter updates with a path rewrite", () => {
    window.history.replaceState(null, "", "/");
    const defaultRoute = { render: () => "home" };
    const fallbackRoute = { render: () => "missing" };
    const router = new Router(window, {
      defaultPath: "/home",
      defaultRoute,
      fallbackRoute,
      rewrite: (path) => `/rewritten${path}`,
    });
    expect(router.snapshot().route).toBe(defaultRoute);
    router.navigate({ q: "search" });
    expect(router.snapshot().route).toBe(defaultRoute);
    expect(router.snapshot().path).toBe("/rewritten/home");
    router.navigate("/other");
    expect(router.snapshot().route).toBe(fallbackRoute);
  });
});

interface Request extends ServiceRequest {
  readonly name: "list" | "save";
  readonly path: string;
}

describe("services", () => {
  test("deduplicates in-flight requests, caches results, and invalidates related entries", async () => {
    const list = Promise.withResolvers<number>();
    const transport = vi.fn((request: Readonly<Request>) =>
      request.name === "list" ? list.promise : 9,
    );
    const client = new ServiceClient(transport);
    const listRequest: Request = { name: "list", path: "/items", cacheTtlMs: 60_000 };
    client.register(
      { request: listRequest },
      { request: { name: "save", path: "/items/save" }, invalidates: ["list"] },
    );

    const first = client.request("list");
    const second = client.request(listRequest);
    list.resolve(5);
    const results = await Promise.all([first, second]);
    expect(transport).toHaveBeenCalledTimes(1);
    expect(results[0]).toBe(results[1]);
    expect(client.getCached("list")?.data).toBe(5);
    await expect(client.request("save")).resolves.toMatchObject({
      ok: true,
      response: { data: 9 },
    });
    expect(client.getCached("list")).toBeUndefined();
  });

  test("keeps a stale response from repopulating a cleared cache", async () => {
    const previous = Promise.withResolvers<number>();
    const active = Promise.withResolvers<number>();
    const transport = vi
      .fn<(request: Readonly<Request>) => Promise<number>>()
      .mockReturnValueOnce(previous.promise)
      .mockReturnValueOnce(active.promise);
    const client = new ServiceClient(transport);
    client.register({ request: { name: "list", path: "/items", cacheTtlMs: 1000 } });

    const first = client.request("list");
    client.invalidate("list");
    const second = client.request("list");
    previous.resolve(1);
    await first;
    expect(client.getCached("list")).toBeUndefined();
    active.resolve(2);
    await second;
    expect(client.getCached("list")?.data).toBe(2);
  });

  test("cancels client delivery and queued work without cancelling a shared request", async () => {
    const transport = Promise.withResolvers<number>();
    const client = new ServiceClient<Request, number>(() => transport.promise);
    client.register({ request: { name: "list", path: "/items", cacheTtlMs: 1000 } });
    const queue = new ServiceQueue(client);
    const receive = vi.fn();
    const queued = vi.fn();
    const pending = queue.batch(["list"], { onResult: receive });
    const waiting = queue.enqueue(queued);
    const shared = client.request("list");
    const pendingAssertion = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    const waitingAssertion = expect(waiting).rejects.toMatchObject({ name: "AbortError" });
    await Promise.resolve();
    await Promise.resolve();
    queue.destroy();
    transport.resolve(2);

    await pendingAssertion;
    await waitingAssertion;
    await expect(shared).resolves.toMatchObject({ ok: true, response: { data: 2 } });
    expect(receive).not.toHaveBeenCalled();
    expect(queued).not.toHaveBeenCalled();
  });
});

test("isolates listener replacements and handles prototype names during dispatch", () => {
  const events = new EventEmitter<{ constructor: number }>();
  const listener = vi.fn();
  events.once("constructor", () => {
    events.off("constructor", listener);
    events.on("constructor", listener);
  });
  const stale = events.on("constructor", listener);
  events.emit("constructor", 1);
  stale();
  events.emit("constructor", 2);
  expect(listener.mock.calls).toEqual([[2]]);
  events.off("constructor");
  events.off("constructor");
});

test("preserves no-op state snapshots and distinguishes a missing key from explicit undefined", () => {
  const state = new State<{ key?: string | undefined; other: number }>({ other: NaN });
  const first = state.snapshot();
  expect(state.patch({ other: NaN })).toBeUndefined();
  expect(state.snapshot()).toBe(first);
  state.retain(["key"])();
  expect(state.lastChange).toBeUndefined();
  const added = state.patch({ key: undefined });
  expect(added?.keys).toEqual(["key"]);
  expect(added?.previous).toBe(first);
  expect(Object.isFrozen(added?.current)).toBe(true);
  expect(Object.hasOwn(state.snapshot(), "key")).toBe(true);
  state.retain(["key"])();
  expect(Object.hasOwn(state.snapshot(), "key")).toBe(false);
});
