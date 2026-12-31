import { act, cleanup, renderHook } from "@testing-library/react";
import { StrictMode, type PropsWithChildren } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { MemoryRouter as LegacyRouter } from "react-router-v5";
import { afterEach, it, expect, vi } from "vitest";
import * as hooks from "../src/index.js";
import { names } from "../src/playground/catalog.js";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("documents every hook and attributes each implementation", () => {
  expect([...names].sort()).toEqual(
    Object.keys(hooks)
      .filter((name) => name.startsWith("use"))
      .sort(),
  );
  const sources = import.meta.glob<string>(
    ["../src/shared/*.ts", "../src/use-*/index.ts"],
    { eager: true, query: "?raw", import: "default" },
  );
  const text = Object.values(sources).join("\n");
  for (const name of names.filter(
    (n) => n !== "useMemorizedFn" && n !== "usePersistFn",
  )) {
    expect(text).toMatch(
      new RegExp(
        String.raw`// https://github.com/[\w.-]+/[\w.-]+\n(?:export (?:default )?)?(?:function|const) ${name}\b`,
      ),
    );
  }
});

it("compares dependency length and values with Object.is", () => {
  const factory = vi.fn(() => ({}));
  const { rerender } = renderHook(
    (deps: unknown[]) => hooks.useCreation(factory, deps),
    { initialProps: [NaN] as unknown[] },
  );
  rerender([NaN]);
  rerender([NaN, undefined]);
  rerender([]);
  rerender([0]);
  rerender([-0]);
  expect(factory).toHaveBeenCalledTimes(5);
});
it("keeps callbacks stable, including this and the latest closure", () => {
  const { result, rerender } = renderHook(
    (value: number) =>
      hooks.useMemoizedFn(function (this: { n: number }) {
        return this.n + value;
      }),
    { initialProps: 1 },
  );
  const first = result.current;
  rerender(2);
  expect(result.current).toBe(first);
  expect(first.call({ n: 4 })).toBe(6);
  expect(hooks.usePersistFn).toBe(hooks.useMemoizedFn);
});
it("ignores stale and cancelled requests and exposes errors", async () => {
  let finish!: (data: string) => void;
  const slow = new Promise<string>((resolve) => {
    finish = resolve;
  });
  const { result } = renderHook(() =>
    hooks.useRequest(async (id: string) => {
      if (id === "fail") throw Error("offline");
      return id === "slow" ? slow : id;
    }),
  );
  act(() => result.current.run("slow"));
  expect(result.current.loading).toBe(true);
  await act(async () => {
    await result.current.runAsync("new");
  });
  await act(async () => {
    finish("old");
    await slow;
  });
  expect(result.current.data).toBe("new");
  await act(async () => {
    result.current.run("cancelled");
    result.current.cancel();
  });
  expect(result.current.data).toBe("new");
  await act(async () => {
    result.current.run("fail");
  });
  expect(result.current.error).toEqual(Error("offline"));
  expect(result.current.loading).toBe(false);
});
it("updates only query parameters and initializes once", async () => {
  const init = vi.fn(() => ({ page: "1", tag: "all" }));
  const wrapper = ({ children }: PropsWithChildren) => (
    <MemoryRouter
      initialEntries={[
        {
          pathname: "/books",
          search: "?tag=a",
          hash: "#top",
          state: { from: 1 },
        },
      ]}
    >
      {children}
    </MemoryRouter>
  );
  const { result } = renderHook(
    () => ({
      query: hooks.useUrlState(init, { navigateMode: "replace" }),
      location: useLocation(),
    }),
    { wrapper },
  );
  await act(async () =>
    result.current.query[1]((prev) => ({ page: Number(prev.page) + 1 })),
  );
  expect(result.current.location).toMatchObject({
    pathname: "/books",
    search: "?page=2&tag=a",
    hash: "#top",
    state: { from: 1 },
  });
  await act(async () => result.current.query[1]({}, { clearState: true }));
  expect(result.current.location.search).toBe("");
  expect(init).toHaveBeenCalledTimes(1);
});
it("uses a v5 router without a modern provider", () => {
  const wrapper = ({ children }: PropsWithChildren) => (
    <LegacyRouter initialEntries={["/?page=3"]}>{children}</LegacyRouter>
  );
  const { result } = renderHook(
    () => hooks.useUrlState({ page: "1" }, { version: "v5" }),
    { wrapper },
  );
  expect(result.current[0].page).toBe("3");
  act(() => result.current[1]({ page: "4" }));
  expect(result.current[0].page).toBe("4");
});
it("debounces changes and clears pending work", () => {
  vi.useFakeTimers();
  const { result, rerender, unmount } = renderHook(
    (v: string) => hooks.useDebouncedValue(v, 100),
    { initialProps: "A" },
  );
  rerender("B");
  act(() => {
    vi.advanceTimersByTime(70);
  });
  rerender("C");
  act(() => {
    vi.advanceTimersByTime(40);
  });
  expect(result.current).toBe("A");
  act(() => {
    vi.advanceTimersByTime(60);
  });
  expect(result.current).toBe("C");
  rerender("D");
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
it("releases object URLs on replacement and unmount", () => {
  const revoke = vi.fn();
  vi.stubGlobal("URL", {
    createObjectURL: (f: File) => f.name,
    revokeObjectURL: revoke,
  });
  const { result, unmount } = renderHook(hooks.useObjectUrl);
  act(() => result.current[2](new File([], "a")));
  act(() => result.current[2](new File([], "b")));
  expect(result.current[1]).toBe("b");
  unmount();
  expect(revoke.mock.calls).toEqual([["a"], ["b"]]);
});
it("syncs storage subscribers and recovers from invalid JSON", () => {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  vi.stubGlobal("localStorage", frame.contentWindow!.localStorage);
  frame.remove();
  window.localStorage.setItem("count", "broken");
  const { result } = renderHook(
    () =>
      [
        hooks.useLocalStorage("count", 0),
        hooks.useLocalStorage("count", 0),
      ] as const,
  );
  act(() => {
    result.current[0][1]((n) => n + 1);
    result.current[0][1]((n) => n + 1);
  });
  expect(result.current[1][0]).toBe(2);
});
it("returns an active signal in StrictMode and aborts on unmount", () => {
  const { result, unmount } = renderHook(hooks.usePageSignal, {
    wrapper: StrictMode,
  });
  const signal = result.current();
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
});
it("cancels unresolved confirmation when the owner unmounts", async () => {
  const { result, unmount } = renderHook(hooks.useConfirmation);
  let choice!: Promise<string>;
  act(() => {
    choice = result.current.confirm({ title: "Leave?", message: "" });
  });
  unmount();
  await expect(choice).resolves.toBe("cancel");
});
it("does not overlap polling and aborts on cleanup", async () => {
  vi.useFakeTimers();
  const load = vi.fn(
    (signal: AbortSignal) =>
      new Promise<void>((resolve) =>
        signal.addEventListener("abort", () => resolve()),
      ),
  );
  const { unmount } = renderHook(() => hooks.useMonitor(load, 100));
  await act(() => vi.advanceTimersByTimeAsync(400));
  expect(load).toHaveBeenCalledTimes(1);
  unmount();
  expect(load.mock.calls[0]?.[0].aborted).toBe(true);
});
it("keeps a failed message for retry without a tight loop", async () => {
  const send = vi
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockResolvedValue(undefined);
  const { result } = renderHook(() =>
    hooks.useFollowUpQueue({ send, onError: vi.fn(), blocked: false }),
  );
  await act(async () => result.current.enqueue("one"));
  expect(result.current.paused).toBe(true);
  expect(result.current.messages).toEqual(["one"]);
  await act(async () => result.current.enqueue("two"));
  expect(send.mock.calls.map(([text]) => text)).toEqual(["one", "one", "two"]);
});

it("cleans up ResizeObserver when the ref detaches", () => {
  const disconnect = vi.fn();
  const observe = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = observe;
      disconnect = disconnect;
    },
  );
  const { result } = renderHook(() => hooks.useResize(vi.fn()));
  const node = document.createElement("div");
  const detach = result.current(node);
  expect(observe).toHaveBeenCalledWith(node);
  detach?.();
  expect(disconnect).toHaveBeenCalledTimes(1);
});
it("cancels previous tasks and ignores stale errors", async () => {
  const signals: AbortSignal[] = [];
  const { rerender, unmount, result } = renderHook(
    (id: number) =>
      hooks.useTask(
        (signal) => {
          signals.push(signal);
          return new Promise<void>((_, reject) =>
            signal.addEventListener("abort", () => reject(Error("stale"))),
          );
        },
        [id],
      ),
    { initialProps: 1 },
  );
  await act(async () => rerender(2));
  expect(signals.map((s) => s.aborted)).toEqual([true, false]);
  expect(result.current).toBeUndefined();
  unmount();
  expect(signals[1]?.aborted).toBe(true);
});
it("filters image files and cancels an upload on removal", () => {
  const send = vi.fn(
    (_file: File, signal: AbortSignal) =>
      new Promise<void>((resolve) =>
        signal.addEventListener("abort", () => resolve()),
      ),
  );
  const { result } = renderHook(() => hooks.useImageUploads(send));
  act(() =>
    result.current.add([
      new File([], "a"),
      new File([], "b", { type: "image/png" }),
    ]),
  );
  expect(result.current.images).toHaveLength(1);
  act(() => result.current.setImages([]));
  expect(send.mock.calls[0]?.[1].aborted).toBe(true);
});
it("accumulates multiple draft edits in the same event", () => {
  const { result } = renderHook(() => hooks.useInputDraft(""));
  act(() => {
    result.current[1]((v) => v + "a");
    result.current[1]((v) => v + "b");
  });
  expect(result.current[0]).toBe("ab");
});
it("updates the interval callback without restarting its timer", () => {
  vi.useFakeTimers();
  const tick = vi.fn();
  const { rerender, unmount } = renderHook(
    (n: number) => hooks.useInterval(() => tick(n), 100),
    { initialProps: 1 },
  );
  act(() => {
    vi.advanceTimersByTime(60);
  });
  rerender(2);
  act(() => {
    vi.advanceTimersByTime(40);
  });
  expect(tick).toHaveBeenCalledWith(2);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
