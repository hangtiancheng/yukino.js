/** @jsxImportSource @yukino.js/backbone/vdom */
import { test, expect, vi } from "vitest";
import { isValidElement, options } from "preact";
import {
  Renderer,
  createElement,
  signal,
  computed,
  useSignal,
  useRef,
  useEffect,
  createContext,
  useContext,
  type Child,
} from "@yukino.js/backbone/vdom";
import { refresh } from "@yukino.js/backbone/hmr";
import { Renderer as DirectRenderer, createElement as directElement } from "@yukino.js/backbone";
import { createStore, useStore } from "@yukino.js/backbone/store";

test("virtual JSX constructs Preact elements, patches keyed children in place and cleans up after refs", async () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const mounted = vi.fn();
  const dispose = vi.fn();
  const color = signal("red");
  const label = signal("one");
  const Context = createContext("missing");
  const clicks = vi.fn();
  function Item({ id }: { id: string }) {
    const ref = useRef<HTMLButtonElement>(null);
    const count = useSignal(0);
    const prefix = useContext(Context);
    useEffect(() => {
      mounted(ref.current);
      return dispose;
    }, []);
    return (
      <button
        ref={ref}
        title={label}
        on:click={() => count.value++}
        {...{ onDoubleClick: clicks }}
        style={{ color }}
      >
        {prefix}
        {id}
        {count}
      </button>
    );
  }
  const tree = (ids: string[]) => (
    <Context.Provider value="item">
      {ids.map((id) => (
        <Item id={id} key={id} />
      ))}
    </Context.Provider>
  );
  const initial = tree(["a", "b"]);
  expect(isValidElement(initial)).toBe(true);
  expect(initial).not.toBeInstanceOf(Node);
  renderer.render(initial);
  const first = root.querySelector("button")!;
  expect(mounted).toHaveBeenNthCalledWith(1, first);
  expect(first.textContent).toBe("itema0");
  first.click();
  first.dispatchEvent(new MouseEvent("dblclick"));
  expect(clicks).toHaveBeenCalledOnce();
  color.value = "green";
  label.value = "two";
  await renderer.whenReady();
  expect(first.title).toBe("two");
  expect(first.style.color).toBe("green");
  expect(first.textContent).toBe("itema1");
  renderer.render(tree(["b", "a"]));
  expect(root.lastChild).toBe(first);
  expect(mounted).toHaveBeenCalledTimes(2);
  renderer.render(tree(["a"]));
  expect(dispose).toHaveBeenCalledOnce();
  renderer.clear();
  expect(dispose).toHaveBeenCalledTimes(2);
  expect(root.childNodes).toHaveLength(0);
});

test("virtual roots render factories, reactive styles, fragments and stores", async () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const store = createStore(() => ({ name: "hello" }));
  const opacity = signal(0.5);
  const content = signal<Child>("one");
  const title = computed(() => String(opacity.value));
  function App() {
    const text = useStore(store, (s) => s.name);
    return (
      <>
        <span style={{ opacity }}>{text}</span>
        <b>{content}</b>
      </>
    );
  }
  renderer.render(() => createElement("section", { title }, <App />, createElement("hr", {})));
  expect(root.textContent).toBe("helloone");
  opacity.value = 1;
  content.value = <em>two</em>;
  store.setState({ name: "bye" });
  await renderer.whenReady();
  expect(root.textContent).toBe("byetwo");
  expect(root.querySelector("span")!.style.opacity).toBe("1");
  expect(root.querySelector("section")!.title).toBe("1");
  renderer.clear();
});

test("rejects cross-mode node inputs", () => {
  const root = document.createElement("main");
  expect(() => new DirectRenderer(root).render(<div />)).toThrow("vaporMode");
  expect(() => new Renderer(root).render(document.createElement("div"))).toThrow("ref");
});

test("virtual parent commits consume pending children and cancel removed ones", async () => {
  const renderer = new Renderer(document.createElement("main"));
  const value = signal(0);
  const calls: number[][] = [];
  function Item({ id }: { id: number }) {
    calls.push([id, value.value]);
    return id;
  }
  function Parent() {
    return value.value < 2 && <Item id={value.value} />;
  }
  renderer.render(<Parent />);
  value.value++;
  await renderer.whenReady();
  value.value++;
  await renderer.whenReady();
  renderer.clear();
  expect(calls).toEqual([
    [0, 0],
    [1, 1],
  ]);
});

test.each(["component", "binding"] as const)(
  "reports asynchronous %s failures only to the owning renderer",
  async (kind) => {
    const root = document.createElement("main");
    const onError = vi.fn();
    const renderer = new Renderer(root, { onError });
    const otherRoot = document.createElement("main");
    const other = new Renderer(otherRoot);
    const error = new Error("mount failed");
    function Broken(): never {
      throw error;
    }
    const value = signal<Child>("ok");
    const sibling = signal("other");
    function Parent() {
      return value.value;
    }
    renderer.render(kind === "binding" ? <div>{value}</div> : <Parent />);
    other.render(sibling);
    value.value = <Broken />;
    sibling.value = "updated";
    await expect(renderer.whenReady()).rejects.toBe(error);
    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    await other.whenReady();
    expect(otherRoot.textContent).toBe("updated");
    renderer.render(<b>recovered</b>);
    await renderer.whenReady();
    expect(root.textContent).toBe("recovered");
    renderer.clear();
    other.clear();
  },
);

test("switching between plain and reactive props preserves host state and refs", async () => {
  const root = document.body.appendChild(document.createElement("main"));
  const renderer = new Renderer(root);
  const ref = vi.fn();
  const title = signal("first");
  const input = (value: string | typeof title) => <input key="same" title={value} ref={ref} />;
  try {
    renderer.render(input(title));
    const field = root.querySelector("input")!;
    field.value = "edit";
    field.focus();
    renderer.render(input("plain"));
    expect(root.firstChild).toBe(field);
    title.value = "second";
    await renderer.whenReady();
    expect(field.title).toBe("plain");
    renderer.render(input(title));
    expect(field.title).toBe("second");
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe("edit");
    expect(ref).toHaveBeenCalledExactlyOnceWith(field);
  } finally {
    renderer.clear();
    root.remove();
  }
});

test.each([false, true])(
  "resynchronizes select after reactive option changes (signal value %s)",
  async (reactive) => {
    const root = document.createElement("main");
    const renderer = new Renderer(root);
    const options = signal<Child>(<option value="b">B</option>);
    const value = signal("b");
    renderer.render(
      <select value={reactive ? value : "b"}>
        <option value="a">A</option>
        <optgroup>{options}</optgroup>
      </select>,
    );
    const select = root.querySelector("select")!;
    expect(select.value).toBe("b");
    options.value = null;
    await renderer.whenReady();
    expect(select.value).toBe("");
    options.value = <option value="b">B again</option>;
    await renderer.whenReady();
    expect(select.value).toBe("b");
    renderer.clear();
  },
);

test("incompatible virtual refresh resets even unchanged descendants", async () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const cleanup = vi.fn();
  const data = {};
  const hot = { data, invalidate: vi.fn(), dispose: (save: (obj: object) => void) => save(data) };
  function Counter() {
    const count = useSignal(0);
    useEffect(() => cleanup, []);
    return <button onClick={() => count.value++}>{count}</button>;
  }
  function First() {
    return <Counter />;
  }
  function Next() {
    useRef(1);
    return <Counter />;
  }
  refresh(hot, "App", "same", [["App", First, "first", ""]]);
  renderer.render(<First />);
  root.querySelector("button")!.click();
  await renderer.whenReady();
  expect(root.textContent).toBe("1");
  refresh(hot, "App", "same", [["App", Next, "next", "useRef"]]);
  await renderer.whenReady();
  expect(cleanup).toHaveBeenCalledOnce();
  expect(root.textContent).toBe("0");
  renderer.clear();
});

test("virtual mount takes ownership of existing root children once", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  root.innerHTML = "<div>loading</div><footer>old</footer>";
  renderer.render(<p>hello</p>);
  expect(root.innerHTML).toBe("<p>hello</p>");
  const p = root.firstChild;
  renderer.render(<p>updated</p>);
  expect(root.firstChild).toBe(p);
  renderer.clear();
  expect(root.childNodes).toHaveLength(0);
});

test("direct intrinsic children reject nested virtual nodes", () => {
  expect(() => directElement("div", {}, ["before", [<b />], "after"])).toThrow("vaporMode");
});

test("retains a committed view when evaluation fails and retries on a later signal", async () => {
  const root = document.createElement("main");
  const onError = vi.fn();
  const renderer = new Renderer(root, { onError });
  const value = signal(0);
  const error = new Error("bad value");
  function App() {
    if (value.value < 0) throw error;
    return <p>{value.value}</p>;
  }
  renderer.render(<App />);
  const p = root.firstChild;
  value.value = -1;
  await expect(renderer.whenReady()).rejects.toBe(error);
  expect(root.firstChild).toBe(p);
  value.value = 2;
  await renderer.whenReady();
  expect(p?.textContent).toBe("2");
  expect(onError).toHaveBeenCalledExactlyOnceWith(error);
  renderer.clear();
});

test("retains a child when a host gains and loses reactive props without a ref", async () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const unwatched = vi.fn();
  const title = signal("a", { unwatched });
  const color = signal("red");
  function Item() {
    const count = useSignal(0);
    return <button onClick={() => count.value++}>{count}</button>;
  }
  const plain = () => (
    <div>
      <Item />
    </div>
  );
  renderer.render(plain());
  const div = root.querySelector("div")!;
  const button = root.querySelector("button")!;
  button.click();
  renderer.render(
    <div title={title} style={{ color }}>
      <Item />
    </div>,
  );
  await renderer.whenReady();
  expect(div.title).toBe("a");
  expect(div.style.color).toBe("red");
  title.value = "b";
  renderer.render(plain());
  await renderer.whenReady();
  expect(unwatched).toHaveBeenCalledOnce();
  expect(div.title).toBe("");
  expect(div.style.color).toBe("");
  expect(root.querySelector("button")).toBe(button);
  expect(button.textContent).toBe("1");
  renderer.clear();
});

test("reports a failure in an independently scheduled virtual attribute", async () => {
  const root = document.createElement("main");
  const onError = vi.fn();
  const renderer = new Renderer(root, { onError });
  const invalid = signal(false);
  const title = computed(() => {
    if (invalid.value) throw new Error("invalid attribute");
    return "ok";
  });
  renderer.render(<div title={title} />);
  invalid.value = true;
  await expect(renderer.whenReady()).rejects.toThrow("invalid attribute");
  expect(onError).toHaveBeenCalledOnce();
  renderer.clear();
});

test("synchronous virtual mount errors propagate to the caller", () => {
  const onError = vi.fn();
  const renderer = new Renderer(document.createElement("main"), { onError });
  function Broken(): never {
    throw new Error("synchronous");
  }
  expect(() => renderer.render(<Broken />)).toThrow("synchronous");
  expect(onError).not.toHaveBeenCalled();
  renderer.clear();
});

test("waits for Preact's commit even when its queue is deferred", async () => {
  const previous = options.debounceRendering;
  const renderer = new Renderer(document.createElement("main"));
  const value = signal("one");
  const ready = vi.fn();
  let flush!: () => void;
  options.debounceRendering = (callback) => {
    flush = callback;
  };
  try {
    renderer.render(<div>{value}</div>);
    value.value = "two";
    const pending = renderer.whenReady().then(ready);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ready).not.toHaveBeenCalled();
    flush();
    await pending;
    expect(ready).toHaveBeenCalledOnce();
  } finally {
    renderer.clear();
    if (previous) options.debounceRendering = previous;
    else delete options.debounceRendering;
  }
});
