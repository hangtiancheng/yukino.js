import { expect, test, vi } from "vitest";
import {
  Renderer,
  signal,
  computed,
  useSignal,
  useSignalEffect,
  useComputed,
  useTask,
  useRef,
  useCallback,
  useEffect,
  useMemo,
  useAbortSignal,
  observePerformance,
  type PerfEvent,
} from "@yukino.js/backbone";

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
  const renderer = new Renderer(document.createElement("main"));
  const log: string[] = [];
  let abort: AbortSignal;
  const memo = vi.fn(() => "value");
  function Child({ id, version }: { id: string; version: number }) {
    abort = useAbortSignal();
    const label = useMemo(memo, [id]);
    useEffect(() => () => log.push(id), [id]);
    useEffect(() => () => log.push(String(version)));
    return label;
  }
  renderer.render(<Child id="a" version={1} />);
  renderer.render(<Child id="a" version={2} />);
  renderer.render(<Child id="b" version={3} />);
  expect(memo).toHaveBeenCalledTimes(2);
  expect(log).toEqual(["1", "a", "2"]);
  renderer.clear();
  expect(log).toEqual(["1", "a", "2", "3", "b"]);
  expect(abort!.aborted).toBe(true);
});

test("waits for async child effects, reports errors and aborts on teardown", async () => {
  const onError = vi.fn();
  const renderer = new Renderer(document.createElement("main"), { onError });
  const gate = Promise.withResolvers<void>();
  const ready = Promise.withResolvers<AbortSignal>();
  function Child() {
    useTask((signal) => {
      ready.resolve(signal);
      return gate.promise;
    }, []);
    return null;
  }
  renderer.render(<Child />);
  const signal = await ready.promise;
  const result = expect(renderer.whenReady()).rejects.toThrow("async");
  gate.reject(new Error("async"));
  await result;
  expect(onError).toHaveBeenCalledOnce();
  renderer.render(null);
  expect(signal.aborted).toBe(true);
  renderer.clear();
});

test("disposes signal tracking and pending effects on synchronous unmount", async () => {
  const renderer = new Renderer(document.createElement("main"));
  const unwatched = vi.fn();
  const visible = signal(true, { unwatched });
  function Leaving() {
    if (visible.value) renderer.clear();
    return <b>gone</b>;
  }
  renderer.render(<Leaving />);
  expect(unwatched).toHaveBeenCalledOnce();
  const later = vi.fn();
  function Redirect() {
    useEffect(() => {
      renderer.clear();
      return later;
    }, []);
    useEffect(later, []);
    return null;
  }
  renderer.render(<Redirect />);
  expect(later).toHaveBeenCalledOnce();

  renderer.clear();
});

test("detects invalid hooks and isolates performance observers", () => {
  expect(() => useSignal(0)).toThrow("function component");
  const renderer = new Renderer(document.createElement("main"));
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

import { Profiler, useSyncExternalStore, useId } from "@yukino.js/backbone";

test("retains stable subscriptions through prop changes and bursts, drops unused dependencies", async () => {
  const watched = vi.fn();
  const unwatched = vi.fn();
  const source = signal(0, { watched, unwatched });
  const show = signal(true);
  const root = document.createElement("section");
  const renderer = new Renderer(root);
  let renders = 0;
  function Page({ label }: { label: string }) {
    renders++;
    return show.value && label + source.value;
  }
  renderer.render(<Page label="a" />);
  renderer.render(<Page label="b" />);
  for (let i = 1; i <= 10000; i++) source.value = i;
  await renderer.whenReady();
  expect(renders).toBe(3);
  expect(root.textContent).toBe("b10000");
  expect(watched).toHaveBeenCalledOnce();
  expect(unwatched).not.toHaveBeenCalled();
  show.value = false;
  await renderer.whenReady();
  expect(unwatched).toHaveBeenCalledOnce();
  source.value++;
  await renderer.whenReady();
  expect(renders).toBe(4);
  renderer.clear();
});

test("profiles only descendants and releases stable external subscriptions", async () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const report = vi.fn();
  let update!: () => void;
  let value = 0;
  const stop = vi.fn();
  const subscribe = vi.fn((notify: () => void) => {
    update = notify;
    return stop;
  });
  const read = () => value;
  function Widget() {
    const id = useId();
    return <span id={id}>{useSyncExternalStore(subscribe, read)}</span>;
  }
  renderer.render([
    <Profiler id="one" onRender={report}>
      <Widget />
    </Profiler>,
    <Widget />,
  ]);
  const id = root.children[0]!.id;
  expect(id).not.toBe(root.children[1]!.id);
  expect(report).toHaveBeenCalledExactlyOnceWith(
    "one",
    "mount",
    expect.any(Number),
    expect.any(Number),
    "Widget",
  );
  renderer.render(
    <Profiler id="one" onRender={report}>
      <Widget />
    </Profiler>,
  );
  renderer.clear();
  expect(stop).toHaveBeenCalledTimes(2);
  renderer.render(
    <Profiler id="two" onRender={report}>
      <Widget />
    </Profiler>,
  );
  const stable = root.children[0]!.id;
  value++;
  update();
  await renderer.whenReady();
  expect(root.textContent).toBe("1");
  expect(root.children[0]!.id).toBe(stable);
  expect(subscribe).toHaveBeenCalledTimes(3);
  expect(report.mock.lastCall?.slice(0, 2)).toEqual(["two", "update"]);
  renderer.clear();
});

test("awaits successful tasks and recovers after a failed task", async () => {
  const root = document.createElement("main");
  const onError = vi.fn();
  const renderer = new Renderer(root, { onError });
  const value = signal("pending");
  function Page({ fail }: { fail: boolean }) {
    useTask(async () => {
      await Promise.resolve();
      if (fail) throw new Error("failed");
      value.value = "done";
    }, [fail]);
    return value.value;
  }
  renderer.render(<Page fail />);
  await expect(renderer.whenReady()).rejects.toThrow("failed");
  await renderer.whenReady();
  renderer.render(<Page fail={false} />);
  await renderer.whenReady();
  expect(root.textContent).toBe("done");
  expect(onError).toHaveBeenCalledOnce();
  renderer.clear();
});

test("isolates profiler errors and signal reads", async () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const ignored = signal(0);
  const Row = () => "ok";
  try {
    renderer.render(
      <Profiler
        id="row"
        onRender={() => {
          throw Error(String(ignored.value));
        }}
      >
        <Row />
      </Profiler>,
    );
    ignored.value++;
    await renderer.whenReady();
    expect(error).toHaveBeenCalledOnce();
    expect(root.textContent).toBe("ok");
  } finally {
    renderer.clear();
    error.mockRestore();
  }
});

test("allows a failed mount to retry even with identical props", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  let ready = false;
  function Page() {
    if (!ready) throw new Error("wait");
    return "ready";
  }
  expect(() => renderer.render(<Page />)).toThrow("wait");
  ready = true;
  renderer.render(<Page />);
  expect(root.textContent).toBe("ready");
  renderer.clear();
});
