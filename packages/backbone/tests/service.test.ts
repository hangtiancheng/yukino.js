import { describe, expect, test, vi } from "vitest";
import { Service, ServiceManager } from "@yukino.js/backbone";
import type { ServiceRequest } from "@yukino.js/backbone";

describe("service metadata", () => {
  test("merges metadata into requests, runs hooks in order, and emits the request lifecycle", async () => {
    interface Request extends ServiceRequest {
      readonly path?: string;
      readonly locale?: string;
    }
    const calls: string[] = [];
    const manager = new ServiceManager<Request, number>((request) => {
      calls.push(`transport ${request.path} ${request.locale}`);
      expect(Object.isFrozen(request)).toBe(true);
      return 42;
    });
    manager.register({
      request: { name: "entry", path: "/default", locale: "en", cacheTtl: 1000 },
      before: async ({ name }) => {
        calls.push(`before ${name}`);
      },
      after: ({ data }) => {
        calls.push(`after ${data}`);
      },
    });
    manager.on("begin", ({ name }) => calls.push(`begin ${name}`));
    manager.on("end", ({ ok }) => calls.push(`end ${ok}`));

    const result = await manager.get({ name: "entry", path: "/override" });
    expect(result).toMatchObject({ ok: true, response: { data: 42 } });
    expect(calls).toEqual([
      "begin entry",
      "before entry",
      "transport /override en",
      "after 42",
      "end true",
    ]);
    expect(manager.metadata("entry")?.request.path).toBe("/default");
    expect(await manager.get({ name: "entry", path: "/override" })).toMatchObject(result);
    expect(calls).toHaveLength(5);
  });

  test("releases in-flight entries on errors and reports a failure before a successful retry", async () => {
    const error = new Error("Transport failed");
    const transport = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce("retried");
    const manager = new ServiceManager(transport);
    const end = vi.fn();
    manager.on("end", end);
    const request = { name: "read", cacheTtl: 1000 };
    manager.register({ request });
    const failure = { ok: false, request, error };

    await expect(manager.get("read")).resolves.toEqual(failure);
    expect(manager.cached("read")).toBeUndefined();
    expect(end).toHaveBeenCalledExactlyOnceWith(failure);
    await expect(manager.get("read")).resolves.toMatchObject({
      ok: true,
      response: { data: "retried" },
    });
    expect(transport).toHaveBeenCalledTimes(2);
    expect(end).toHaveBeenCalledTimes(2);
    await expect(manager.get("missing")).rejects.toThrow('Unknown service request "missing"');
    expect(manager.cached({ name: "uncached", cacheTtl: 0 })).toBeUndefined();
  });

  test("handles failed cache-key generation without starting the request", async () => {
    const error = new Error("Key unavailable");
    const transport = vi.fn(() => 1);
    const cacheKey = vi.fn(() => {
      throw error;
    });
    const manager = new ServiceManager(transport, { cacheKey });
    const request = { name: "read", cacheTtl: 1000 };
    await expect(manager.get(request)).resolves.toEqual({ ok: false, request, error });
    expect(cacheKey).toHaveBeenCalledExactlyOnceWith(request);
    expect(transport).not.toHaveBeenCalled();
  });

  test("canonicalizes nested cache keys and evicts the least recently used response", async () => {
    interface Request extends ServiceRequest {
      readonly params: Readonly<Record<string, string>>;
    }
    const transport = vi.fn(({ params }: Readonly<Request>) => params["sort"]);
    const manager = new ServiceManager(transport, { capacity: 2 });
    const request = { name: "read", cacheTtl: 1000 };
    const first = { ...request, params: { sort: "name", page: "1" } };
    const reordered = { ...request, params: { page: "1", sort: "name" } };
    const second = { ...request, params: { sort: "date" } };
    const third = { ...request, params: { sort: "id" } };

    const initial = await manager.get(first);
    await manager.get(second);
    expect(await manager.get(reordered)).toEqual(initial);
    expect(transport).toHaveBeenCalledTimes(2);
    await manager.get(third);
    expect(manager.cached(first)?.data).toBe("name");
    expect(manager.cached(second)).toBeUndefined();
    expect(manager.cached(third)?.data).toBe("id");

    manager.clear("read");
    expect(manager.cached(first)).toBeUndefined();
    expect(manager.cached(third)).toBeUndefined();
  });
});

describe("service batching", () => {
  test("refreshes cached responses and removes expired entries", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(100);
    try {
      let count = 0;
      const manager = new ServiceManager(() => ++count);
      manager.register({ request: { name: "read", cacheTtl: 10 } });
      const service = new Service(manager);
      const request = { name: "read" };
      const once = await service.all("read");
      expect(once[0]).toMatchObject({ ok: true, response: { data: 1 } });
      expect(await service.all(request)).toEqual(once);
      expect((await service.refresh(request))[0]).toMatchObject({
        ok: true,
        response: { data: 2 },
      });
      clock.mockReturnValue(109);
      expect(manager.cached("read")?.data).toBe(2);
      clock.mockReturnValue(110);
      expect(manager.cached("read")).toBeUndefined();
      expect((await service.all(["read"]))[0]).toMatchObject({ ok: true, response: { data: 3 } });
      expect(await service.all([])).toEqual([]);
      manager.register({ request: { name: "read", cacheTtl: 10 } });
      expect(manager.cached("read")).toBeUndefined();
    } finally {
      clock.mockRestore();
    }
  });

  test("delivers forEachResult() callbacks in completion order and returns results in request order", async () => {
    const slow = Promise.withResolvers<string>();
    const fast = Promise.withResolvers<string>();
    const deliveredFirst = Promise.withResolvers<void>();
    const manager = new ServiceManager<ServiceRequest, string>(({ name }) =>
      name === "slow" ? slow.promise : fast.promise,
    );
    const service = new Service(manager);
    const deliveries: [string, number, boolean][] = [];
    const pending = service.forEachResult(
      [{ name: "slow" }, { name: "fast" }],
      (result, index, finished) => {
        if (result.ok) deliveries.push([result.response.data, index, finished]);
        if (index === 1) deliveredFirst.resolve();
      },
    );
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
    const service = new Service(new ServiceManager(() => null));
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
