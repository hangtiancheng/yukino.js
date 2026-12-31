import { describe, expect, test, vi } from "vitest";
import { ServiceQueue, ServiceClient } from "@yukino.js/backbone/service";
import type { ServiceRequest } from "@yukino.js/backbone/service";

describe("service metadata", () => {
  test("merges metadata into requests, runs hooks in order, and emits the request lifecycle", async () => {
    interface Request extends ServiceRequest {
      readonly path?: string;
      readonly locale?: string;
    }
    const calls: string[] = [];
    const client = new ServiceClient<Request, number>((request) => {
      calls.push(`transport ${request.path} ${request.locale}`);
      expect(Object.isFrozen(request)).toBe(true);
      return 42;
    });
    client.register({
      request: { name: "entry", path: "/default", locale: "en", cacheTtlMs: 1000 },
      before: async ({ name }) => {
        calls.push(`before ${name}`);
      },
      after: ({ data }) => {
        calls.push(`after ${data}`);
      },
    });
    client.on("begin", ({ name }) => calls.push(`begin ${name}`));
    client.on("end", ({ ok }) => calls.push(`end ${ok}`));

    const result = await client.request({ name: "entry", path: "/override" });
    expect(result).toMatchObject({ ok: true, response: { data: 42 } });
    expect(calls).toEqual([
      "begin entry",
      "before entry",
      "transport /override en",
      "after 42",
      "end true",
    ]);
    expect(client.getDefinition("entry")?.request.path).toBe("/default");
    expect(await client.request({ name: "entry", path: "/override" })).toMatchObject(result);
    expect(calls).toHaveLength(5);
  });

  test("releases in-flight entries on errors and reports a failure before a successful retry", async () => {
    const error = new Error("Transport failed");
    const transport = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce("retried");
    const client = new ServiceClient(transport);
    const end = vi.fn();
    client.on("end", end);
    const request = { name: "read", cacheTtlMs: 1000 };
    client.register({ request });
    const failure = { ok: false, request, error };

    await expect(client.request("read")).resolves.toEqual(failure);
    expect(client.getCached("read")).toBeUndefined();
    expect(end).toHaveBeenCalledExactlyOnceWith(failure);
    await expect(client.request("read")).resolves.toMatchObject({
      ok: true,
      response: { data: "retried" },
    });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(end).toHaveBeenCalledTimes(2);
    await expect(client.request("missing")).rejects.toThrow('Unknown service request "missing"');
    expect(client.getCached({ name: "uncached", cacheTtlMs: 0 })).toBeUndefined();
  });

  test("handles failed cache-key generation without starting the request", async () => {
    const error = new Error("Key unavailable");
    const transport = vi.fn(() => 1);
    const cacheKey = vi.fn(() => {
      throw error;
    });
    const client = new ServiceClient(transport, { cacheKey });
    const request = { name: "read", cacheTtlMs: 1000 };
    await expect(client.request(request)).resolves.toEqual({ ok: false, request, error });
    expect(cacheKey).toHaveBeenCalledExactlyOnceWith(request);
    expect(transport).not.toHaveBeenCalled();
  });

  test("canonicalizes nested cache keys and evicts the least recently used response", async () => {
    interface Request extends ServiceRequest {
      readonly params: Readonly<Record<string, string>>;
    }
    const transport = vi.fn(({ params }: Readonly<Request>) => params["sort"]);
    const client = new ServiceClient(transport, { capacity: 2 });
    const request = { name: "read", cacheTtlMs: 1000 };
    const first = { ...request, params: { sort: "name", page: "1" } };
    const reordered = { ...request, params: { page: "1", sort: "name" } };
    const second = { ...request, params: { sort: "date" } };
    const third = { ...request, params: { sort: "id" } };

    const initial = await client.request(first);
    await client.request(second);
    expect(await client.request(reordered)).toEqual(initial);
    expect(transport).toHaveBeenCalledTimes(2);
    await client.request(third);
    expect(client.getCached(first)?.data).toBe("name");
    expect(client.getCached(second)).toBeUndefined();
    expect(client.getCached(third)?.data).toBe("id");

    client.invalidate("read");
    expect(client.getCached(first)).toBeUndefined();
    expect(client.getCached(third)).toBeUndefined();
  });
});

describe("service batching", () => {
  test("refreshes cached responses and removes expired entries", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(100);
    try {
      let count = 0;
      const client = new ServiceClient(() => ++count);
      client.register({ request: { name: "read", cacheTtlMs: 10 } });
      const service = new ServiceQueue(client);
      const request = { name: "read" };
      const once = await service.batch(["read"]);
      expect(once[0]).toMatchObject({ ok: true, response: { data: 1 } });
      expect(await service.batch([request])).toEqual(once);
      expect((await service.batch([request], { refresh: true }))[0]).toMatchObject({
        ok: true,
        response: { data: 2 },
      });
      clock.mockReturnValue(109);
      expect(client.getCached("read")?.data).toBe(2);
      clock.mockReturnValue(110);
      expect(client.getCached("read")).toBeUndefined();
      expect((await service.batch(["read"]))[0]).toMatchObject({ ok: true, response: { data: 3 } });
      expect(await service.batch([])).toEqual([]);
      client.register({ request: { name: "read", cacheTtlMs: 10 } });
      expect(client.getCached("read")).toBeUndefined();
    } finally {
      clock.mockRestore();
    }
  });

  test("delivers batch callbacks in completion order and returns results in request order", async () => {
    const slow = Promise.withResolvers<string>();
    const fast = Promise.withResolvers<string>();
    const deliveredFirst = Promise.withResolvers<void>();
    const client = new ServiceClient<ServiceRequest, string>(({ name }) =>
      name === "slow" ? slow.promise : fast.promise,
    );
    const service = new ServiceQueue(client);
    const deliveries: [string, number, boolean][] = [];
    const pending = service.batch([{ name: "slow" }, { name: "fast" }], {
      onResult: (result, index, finished) => {
        if (result.ok) deliveries.push([result.response.data, index, finished]);
        if (index === 1) deliveredFirst.resolve();
      },
    });
    fast.resolve("fast");
    await deliveredFirst.promise;
    slow.resolve("slow");
    const results = await pending;
    expect(deliveries).toEqual([
      ["fast", 1, false],
      ["slow", 0, true],
    ]);
    expect(results.map((result) => result.ok && result.response.data)).toEqual(["slow", "fast"]);
  });

  test("runs queued work after a rejection and exposes the service's abort signal", async () => {
    const service = new ServiceQueue(new ServiceClient(() => null));
    const error = new Error("Work failed");
    const failed = service.enqueue(() => {
      throw error;
    });
    const next = service.enqueue((signal) => signal);
    await expect(failed).rejects.toBe(error);
    const signal = await next;
    expect(signal.aborted).toBe(false);
    const neverStarted = vi.fn();
    const pending = service.enqueue(neverStarted);
    service.destroy();
    expect(signal.aborted).toBe(true);
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(neverStarted).not.toHaveBeenCalled();
  });
});

describe("shared requests and queue isolation", () => {
  test("waits for sibling callbacks after a callback failure before starting the next batch", async () => {
    const gate = Promise.withResolvers<void>();
    const waiting = Promise.withResolvers<void>();
    const failure = new Error("delivery failed");
    const order: string[] = [];
    const queue = new ServiceQueue(new ServiceClient(() => 42));
    const batch = queue.batch([{ name: "a" }, { name: "b" }], {
      async onResult(_, index) {
        if (index === 0) throw failure;
        waiting.resolve();
        await gate.promise;
        order.push("delivered");
      },
    });
    const assertion = expect(batch).rejects.toBe(failure);
    const next = queue.enqueue(() => order.push("next"));
    await waiting.promise;
    gate.resolve();
    await assertion;
    await next;
    expect(order).toEqual(["delivered", "next"]);
  });

  test("invalidates all stored and pending responses while preserving original deliveries", async () => {
    const gate = Promise.withResolvers<number>();
    const client = new ServiceClient<ServiceRequest, number>(({ name }) =>
      name === "slow" ? gate.promise : 1,
    );
    const fast = { name: "fast", cacheTtlMs: 1000 };
    const slow = { name: "slow", cacheTtlMs: 1000 };
    await client.request(fast);
    const pending = client.request(slow);
    client.invalidate();
    gate.resolve(2);
    await expect(pending).resolves.toMatchObject({ ok: true, response: { data: 2 } });
    expect(client.getCached(fast)).toBeUndefined();
    expect(client.getCached(slow)).toBeUndefined();
  });

  test("isolates request names even with a shared key and snapshots definitions", async () => {
    const names = ["read"];
    const client = new ServiceClient<ServiceRequest, string>(({ name }) => name, {
      cacheKey: () => "same",
    });
    client.register({ request: { name: "save" }, invalidates: names });
    names[0] = "other";
    const read = { name: "read", cacheTtlMs: 1000 };
    const other = { name: "other", cacheTtlMs: 1000 };
    await Promise.all([client.request(read), client.request(other)]);
    expect(client.getCached(read)?.data).toBe("read");
    await client.request("save");
    expect(client.getCached(read)).toBeUndefined();
    expect(client.getCached(other)?.data).toBe("other");
    expect(Object.isFrozen(client.getDefinition("save")?.request)).toBe(true);
  });

  test("joins concurrent refreshes and keeps cached data on a failed refresh", async () => {
    const error = new Error("offline");
    const transport = vi
      .fn<() => Promise<number>>()
      .mockResolvedValueOnce(1)
      .mockRejectedValueOnce(error);
    const client = new ServiceClient(transport);
    const request = { name: "read", cacheTtlMs: 1000 };
    await client.request(request);
    const [first, second] = await Promise.all([
      client.request(request, { refresh: true }),
      client.request(request, { refresh: true }),
    ]);
    expect(first).toBe(second);
    expect(first).toMatchObject({ ok: false, error });
    expect(client.getCached(request)?.data).toBe(1);
    expect(transport).toHaveBeenCalledTimes(2);
  });
});
