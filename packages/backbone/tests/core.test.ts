import { describe, expect, test, vi } from "vitest";
import { EventEmitter } from "../src/event-emitter.js";
import { ServiceClient, ServiceQueue, type ServiceRequest } from "@yukino.js/backbone/service";

describe("events", () => {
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
