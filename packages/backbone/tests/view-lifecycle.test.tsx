import { describe, expect, test, vi } from "vitest";
import {
  Renderer,
  Router,
  signal,
  computed,
  ViewFrame,
  useSignal,
  useSignalEffect,
  useComputed,
  useTask,
  useFrame,
  useConfirmNavigation,
  useRef,
  useCallback,
  useEffect,
  useMemo,
  useAbortSignal,
  Outlet,
  observePerformance,
  type PerfEvent,
} from "@yukino.js/backbone";

const StaticView = () => <p>view</p>;

describe("view routing integration", () => {
  test("observes selected location changes and releases navigation guards on unmount", async () => {
    window.history.replaceState(null, "", "/");
    const router = new Router(window);
    const frame = new ViewFrame(document.createElement("main"), { router });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const observed = vi.fn();
    const dirty = { value: false };
    const path = router.select((location) => location.path);
    const selected = router.select((location) => location.get("selected"));
    function Editor() {
      useConfirmNavigation("Leave the editor?", () => dirty.value);
      observed(path.value);
      return <textarea defaultValue={selected.value ?? ""} />;
    }

    router.start();
    try {
      await frame.mount(Editor, {});
      router.navigate({ other: "some" });
      await frame.whenReady();
      expect(observed).toHaveBeenCalledTimes(1);
      router.navigate({ selected: "yes" });
      await frame.whenReady();
      router.navigate("/next");
      await frame.whenReady();
      expect(observed.mock.calls).toEqual([["/"], ["/"], ["/next"]]);
      dirty.value = true;
      router.navigate("/blocked");
      expect(router.snapshot().path).toBe("/next");
      expect(confirm).toHaveBeenCalledExactlyOnceWith("Leave the editor?");
      expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(false);
      confirm.mockReturnValue(true);
      router.navigate("/confirmed");
      await frame.whenReady();
      expect(router.snapshot().path).toBe("/confirmed");
      frame.unmount();
      confirm.mockReturnValue(false);
      router.navigate("/unrestricted");
      expect(router.snapshot().path).toBe("/unrestricted");
      expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
    } finally {
      frame.destroy();
      router.stop();
      confirm.mockRestore();
    }
  });
});

test("destroys manually mounted children even when the parent has no mounted view", async () => {
  const root = document.createElement("main");
  const host = document.createElement("article");
  root.append(host);
  const frame = new ViewFrame(root);
  const child = frame.mountChild(host, StaticView, {});
  const destroyed = vi.fn();
  child.on("destroy", destroyed);
  await frame.whenReady();
  expect(root.textContent).toBe("view");
  frame.destroy();
  expect(destroyed).toHaveBeenCalledOnce();
  expect(root.textContent).toBe("");
});

test("isolates signal reads, skips equal props, and retains keyed state across moves", async () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const list = signal(["a", "b"]);
  const log: string[] = [];
  const events: PerfEvent[] = [];
  const stop = observePerformance((event) => events.push(event));
  const updates = signal(0);
  function Row({ id }: { id: string }) {
    const local = useSignal(0);
    const ref = useRef(0);
    const label = useComputed(() => id + local.value, [id]);
    const onClick = useCallback(() => local.value++, []);
    useEffect(() => {
      log.push("start " + id);
      return () => log.push("dispose " + id);
    }, []);
    useSignalEffect(() => {
      log.push(label.value);
    }, [label]);
    log.push(id + " render " + ++ref.current);
    return [<button onClick={onClick}>{label}</button>, id === "a" && updates.value];
  }
  const parent = vi.fn(() => list.value.map((id) => <Row key={id} id={id} />));
  renderer.render(parent);
  const first = root.querySelector("button")!;
  first.click();
  list.value = ["b", "a"];
  expect(root.lastElementChild).toBe(first);
  expect(root.textContent).toBe("b0a10");
  updates.value++;
  updates.value++;
  await renderer.whenReady();
  expect(parent).toHaveBeenCalledTimes(2);
  expect(root.textContent).toBe("b0a12");
  expect(log).toEqual([
    "a render 1",
    "start a",
    "a0",
    "b render 1",
    "start b",
    "b0",
    "a1",
    "a render 2",
  ]);
  updates.value++;
  list.value = [];
  await renderer.whenReady();
  expect(log.slice(-2)).toEqual(["dispose a", "dispose b"]);
  renderer.clear();
  stop();
  expect(events.filter((e) => e.phase === "render" && e.name === "Row")).toHaveLength(3);
  expect(new Set(events.map((e) => e.phase))).toEqual(
    new Set(["render", "commit", "effect", "dispose", "binding"]),
  );
  expect(events.every((e) => e.duration >= 0 && !e.failed)).toBe(true);
});

test("invalidates effects only on dependency changes and cleans up in reverse order", async () => {
  const frame = new ViewFrame(document.createElement("main"));
  const log: string[] = [];
  let abort: AbortSignal;
  const memo = vi.fn(() => "value");
  function Child({ id, version }: { id: string; version: number }) {
    abort = useAbortSignal();
    const label = useMemo(memo, [id]);
    useConfirmNavigation("Message", () => true);
    useEffect(() => () => log.push(id), [id]);
    useEffect(() => () => log.push(String(version)));
    return label;
  }
  await frame.mount(Child, { id: "a", version: 1 });
  await frame.mount(Child, { id: "a", version: 2 });
  await frame.mount(Child, { id: "b", version: 3 });
  expect(memo).toHaveBeenCalledTimes(2);
  expect(log).toEqual(["1", "a", "2"]);
  frame.destroy();
  expect(log).toEqual(["1", "a", "2", "3", "b"]);
  expect(abort!.aborted).toBe(true);
  await expect(frame.mount(StaticView, {})).rejects.toThrow("destroyed");
  await frame.whenReady();
});

test("aggregates effect errors, skips superseded mounts and waits for replacements", async () => {
  const frame = new ViewFrame(document.createElement("main"));
  const errors = [new Error("setup"), new Error("cleanup")];
  function Broken() {
    useEffect(
      () => () => {
        throw errors[1];
      },
      [],
    );
    useEffect(() => {
      throw errors[0];
    }, []);
    return "broken";
  }
  await expect(frame.mount(Broken, {})).rejects.toMatchObject({ errors });
  const stale = frame.mount(Broken, {});
  const wait = frame.whenReady();
  const current = frame.mount(StaticView, {});
  await expect(stale).resolves.toBe(false);
  await expect(current).resolves.toBe(true);
  await wait;
  expect(frame.element.textContent).toBe("view");
  expect(frame.find("missing")).toBeUndefined();
  expect(() => frame.mountChild(frame.element, StaticView, {})).toThrow("host inside");
  frame.destroy();
});

test("waits for async child effects, reports errors and aborts on teardown", async () => {
  const onError = vi.fn();
  const frame = new ViewFrame(document.createElement("main"), { onError });
  const gate = Promise.withResolvers<void>();
  const ready = Promise.withResolvers<AbortSignal>();
  function Child() {
    useTask((signal) => {
      ready.resolve(signal);
      return gate.promise;
    }, []);
    return null;
  }
  await frame.mount(() => <Outlet component={Child} props={{}} tag="article" />, {});
  const signal = await ready.promise;
  const child = frame.children()[0]!;
  expect(frame.find(child.element)).toBe(child);
  const result = expect(frame.whenReady()).rejects.toThrow("async");
  gate.reject(new Error("async"));
  await result;
  expect(onError).toHaveBeenCalledOnce();
  frame.unmountChild(child.element);
  expect(signal.aborted).toBe(true);
  frame.destroy();
});

test("disposes signal tracking and pending effects on synchronous unmount", async () => {
  const frame = new ViewFrame(document.createElement("main"));
  const unwatched = vi.fn();
  const visible = signal(true, { unwatched });
  function Leaving() {
    if (visible.value) useFrame().unmount();
    return <b>gone</b>;
  }
  await expect(frame.mount(Leaving, {})).resolves.toBe(false);
  expect(unwatched).toHaveBeenCalledOnce();
  const later = vi.fn();
  function Redirect() {
    useEffect(() => {
      frame.unmount();
      return later;
    }, []);
    useEffect(later, []);
    return null;
  }
  await frame.mount(Redirect, {});
  expect(later).toHaveBeenCalledOnce();
  expect(frame.element.childNodes).toHaveLength(0);
  frame.destroy();
});

test("detects invalid hooks and isolates performance observers", () => {
  expect(() => useSignal(0)).toThrow("function component");
  const renderer = new Renderer(document.createElement("main"));
  expect(() =>
    renderer.render(() => {
      useFrame();
    }),
  ).toThrow("ViewFrame");
  const mode = signal(0);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const stop = observePerformance(() => {
    throw new Error("observer");
  });
  try {
    renderer.render(() => {
      if (mode.value === 0) useSignal(1);
      if (mode.value === 2) useRef(2);
      return computed(() => "ok");
    });
    expect(() => {
      mode.value = 1;
    }).toThrow("Fewer hooks");
    expect(() => {
      mode.value = 2;
    }).toThrow("Hook order");
    expect(error).toHaveBeenCalled();
  } finally {
    stop();
    error.mockRestore();
    renderer.clear();
  }
});

test("commits parent changes before dirty descendants sharing the same signal", async () => {
  const source = signal(0);
  const renderer = new Renderer(document.createElement("main"));
  const child = vi.fn();
  function Child({ n }: { n: number }) {
    child(n, source.value);
    return n;
  }
  function Parent() {
    return source.value < 2 && <Child n={source.value} />;
  }
  renderer.render(<Parent />);
  source.value = 1;
  await renderer.whenReady();
  source.value = 2;
  await renderer.whenReady();
  expect(child.mock.calls).toEqual([
    [0, 0],
    [1, 1],
  ]);
  renderer.clear();
});
