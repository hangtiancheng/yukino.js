import { afterEach, expect, test, vi } from "vitest";
import { Renderer, signal } from "@yukino.js/backbone";
import { QueryClient, useSWR, type SWRResult } from "@yukino.js/backbone/swr";

const client = new QueryClient();
const root = document.createElement("main");
const renderer = new Renderer(root);
afterEach(() => {
  renderer.clear();
  client.clear();
});

test("serves stale data immediately, shares a flight and updates only the bound fields", async () => {
  client.setQueryData(["notes", 1], "old");
  const pending = Promise.withResolvers<string>();
  const load = vi.fn(() => pending.promise);
  const renders = vi.fn();
  function Notes() {
    renders();
    const { data, isLoading, isValidating } = useSWR(["notes", 1], load, { client });
    return (
      <p aria-busy={isValidating} hidden={isLoading}>
        {data}
      </p>
    );
  }
  renderer.render([<Notes />, <Notes />]);
  expect(root.textContent).toBe("oldold");
  expect(root.querySelectorAll('[aria-busy="true"]:not([hidden])')).toHaveLength(2);
  expect(load).toHaveBeenCalledOnce();
  pending.resolve("fresh");
  await vi.waitFor(() => expect(root.textContent).toBe("freshfresh"));
  expect(root.querySelectorAll('[aria-busy="false"]')).toHaveLength(2);
  expect(renders).toHaveBeenCalledTimes(2);
});

test("fresh cache skips fetch, refresh errors keep data, and mutations propagate", async () => {
  client.setQueryData(["title"], "cached");
  const error = new Error("offline");
  const load = vi.fn().mockRejectedValueOnce(error).mockResolvedValue("new");
  let state!: SWRResult<string>;
  function Page() {
    state = useSWR("title", load, { client, staleTime: Infinity });
    return state.data;
  }
  renderer.render(<Page />);
  expect(load).not.toHaveBeenCalled();
  await expect(state.revalidate()).rejects.toBe(error);
  expect(state.error.peek()).toBe(error);
  expect(root.textContent).toBe("cached");
  await state.mutate((old) => old + "!");
  expect(root.textContent).toBe("cached!");
  await state.mutate("edited");
  expect(root.textContent).toBe("edited");
  await expect(state.revalidate()).resolves.toBe("new");
  expect(state.error.peek()).toBeNull();
});

test("null keys pause requests and changing keys cancels unused flights", async () => {
  const key = signal<string | null>(null);
  const pending = Promise.withResolvers<string>();
  const load = vi.fn((key: string, _signal: AbortSignal) => (key === "a" ? pending.promise : "b"));
  let state!: SWRResult<string>;
  function Page() {
    state = useSWR(key.value, load);
    return state.data;
  }
  renderer.render(<Page />);
  expect(state.isLoading.value).toBe(false);
  await state.mutate("nothing");
  await state.revalidate();
  expect(load).not.toHaveBeenCalled();
  key.value = "a";
  await renderer.whenReady();
  expect(state.isLoading.value).toBe(true);
  key.value = "b";
  await renderer.whenReady();
  expect(load.mock.calls[0]![1].aborted).toBe(true);
  pending.resolve("obsolete");
  await vi.waitFor(() => expect(root.textContent).toBe("b"));
});

test("only cancels on final unsubscribe and prevents late reads from overwriting mutations", async () => {
  const request = Promise.withResolvers<number>();
  const load = vi.fn((_key: string, _signal: AbortSignal) => request.promise);
  let state!: SWRResult<number>;
  function Page() {
    state = useSWR("count", load, { client });
    return state.data;
  }
  renderer.render([<Page />, <Page />]);
  renderer.render(<Page />);
  const abort = load.mock.calls[0]![1];
  expect(abort.aborted).toBe(false);
  await state.mutate(42);
  expect(abort.aborted).toBe(true);
  request.resolve(0);
  await renderer.whenReady();
  expect(root.textContent).toBe("42");
});

test("keeps equivalent array keys stable and runs the latest fetcher", async () => {
  const label = signal("a");
  let state!: SWRResult<string>;
  function Page() {
    const value = label.value;
    state = useSWR(["user", { id: 3 }], ([name, { id }]) => name + id + value, { client });
    return state.data.value;
  }
  renderer.render(<Page />);
  const initial = state;
  await vi.waitFor(() => expect(root.textContent).toBe("user3a"));
  label.value = "b";
  await renderer.whenReady();
  expect(state).toBe(initial);
  expect(await state.revalidate()).toBe("user3b");
});
