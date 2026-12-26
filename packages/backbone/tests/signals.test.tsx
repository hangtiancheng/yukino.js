import { describe, expect, expectTypeOf, test, vi } from "vitest";
import { batch, computed, Renderer, signal, useEffect, useSignal } from "@yukino.js/backbone";
import type { Child } from "@yukino.js/backbone";
import type { JSX } from "@yukino.js/backbone/jsx-runtime";

describe("signal bindings", () => {
  test("updates a text slot and its own attributes without evaluating the parent or static siblings", () => {
    const target = document.createElement("main");
    const renderer = new Renderer(target);
    const count = signal(1);
    const title = signal<string | undefined>("first");
    const label = "<em>literal text</em>";
    const countLabel = computed(() => (count.value === 1 ? "one" : "many"));
    const checked = computed(() => count.value === 1);
    const root = vi.fn(() => (
      <section>
        <input type="checkbox" checked={checked} aria-checked={checked} title={title} />
        <span>
          {count} {countLabel}
        </span>
        <code>{label}</code>
      </section>
    ));
    renderer.render(root);
    const input = target.querySelector("input");
    const counter = target.querySelector("span");
    const text = [...(counter?.childNodes ?? [])].find((node) => node.nodeValue === "1");
    const staticCode = target.querySelector("code");
    const mutations = new MutationObserver(() => {});
    mutations.observe(target, {
      subtree: true,
      attributes: true,
      childList: true,
      characterData: true,
    });

    batch(() => {
      count.value = 2;
      title.value = undefined;
    });

    expect(root).toHaveBeenCalledTimes(1);
    expect(target.querySelector("code")).toBe(staticCode);
    expect(staticCode?.textContent).toBe(label);
    expect(staticCode?.children).toHaveLength(0);
    expect(target.querySelector("span")).toBe(counter);
    expect(counter?.textContent).toBe("2 many");
    expect(text?.nodeValue).toBe("2");
    expect(input?.checked).toBe(false);
    expect(input?.hasAttribute("checked")).toBe(false);
    expect(input?.getAttribute("aria-checked")).toBe("false");
    expect(input?.hasAttribute("title")).toBe(false);
    const records = mutations.takeRecords();
    expect(records.every(({ target }) => target === input || target.parentNode === counter)).toBe(
      true,
    );
    expect(records.every(({ type }) => type !== "childList")).toBe(true);
    mutations.disconnect();
    renderer.clear();
  });

  test("updates nested keyed ranges, reorders an entire range, and disposes removed bindings", () => {
    const target = document.createElement("main");
    const renderer = new Renderer(target);
    const titles = signal<string[]>(["a", "b"]);
    const watched = vi.fn();
    const unwatched = vi.fn();
    const suffix = signal("!", { watched, unwatched });
    const ref = vi.fn<(node: HTMLSpanElement | null) => void>();
    const rows = computed(() =>
      titles.value.map((title) => (
        <span key={title} ref={ref}>
          {title}
          {suffix}
        </span>
      )),
    );
    const reversed = signal(false);
    const Rows = () => rows;
    renderer.render(() => {
      const content = <Rows key="rows" />;
      const end = <b key="end">end</b>;
      return reversed.value ? [end, content] : [content, end];
    });
    const [a, b, end] = target.children;
    expect(target.textContent).toBe("a!b!end");
    expect(watched).toHaveBeenCalledTimes(1);

    titles.value = ["b", "a"];
    expect([...target.children]).toEqual([b, a, end]);
    reversed.value = true;
    expect([...target.children]).toEqual([end, b, a]);
    expect(ref.mock.calls).toEqual([[a], [b]]);
    suffix.value = "?";
    expect(target.textContent).toBe("endb?a?");
    titles.value = [];
    expect([...target.children]).toEqual([end]);
    expect(ref.mock.calls).toEqual([[a], [b], [null], [null]]);
    expect(unwatched).toHaveBeenCalledTimes(1);
    suffix.value = "#";
    expect(a?.textContent).toBe("a?");
    renderer.clear();
  });

  test("rebinds signals on reused nodes and handles SVG namespaces and form properties", () => {
    const other = document.implementation.createHTMLDocument();
    const renderer = new Renderer(other.body);
    const unwatched = vi.fn();
    const firstHref = signal<string | undefined>("#first", { unwatched });
    const secondHref = signal<string | undefined>("#second");
    const text = signal<string | undefined>("initial");
    const region = signal(false);
    const created = vi.fn<(document: Document) => void>();
    const template = (href: typeof firstHref) => (
      <>
        <svg>
          {computed(() => {
            if (!region.value) return null;
            const link = (
              <a>
                <use xlinkHref={href} />
              </a>
            );
            if (link.ownerDocument) created(link.ownerDocument);
            return link;
          })}
        </svg>
        <textarea value={text} />
      </>
    );
    renderer.render(() => template(firstHref));
    region.value = true;
    const link = other.body.querySelector("svg a");
    const use = link?.querySelector("use");
    const textarea = other.body.querySelector("textarea");
    const ns = "http://www.w3.org/1999/xlink";
    expect(link?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(use?.getAttributeNS(ns, "href")).toBe("#first");
    expect(textarea?.value).toBe("initial");
    expect(created).toHaveBeenCalledExactlyOnceWith(other);

    renderer.render(() => template(secondHref));
    expect(other.body.querySelector("svg a")).toBe(link);
    expect(unwatched).toHaveBeenCalledTimes(1);
    firstHref.value = "#stale";
    expect(use?.getAttributeNS(ns, "href")).toBe("#second");
    secondHref.value = undefined;
    text.value = undefined;
    expect(use?.hasAttributeNS(ns, "href")).toBe(false);
    expect(textarea?.value).toBe("");
    renderer.clear();
  });

  test("reuses canonical SVG signal bindings across aliases and switches to static attributes", () => {
    const target = document.createElement("main");
    const renderer = new Renderer(target);
    const width = signal<number | undefined>(2);
    const opacity = signal<number | undefined>(0.5);
    const render = (attributes: object) =>
      renderer.render(() => (
        <svg>
          <a {...{ fillOpacity: opacity }}>
            <circle {...attributes} />
          </a>
        </svg>
      ));

    render({ strokeWidth: width });
    const circle = target.querySelector("circle");
    const link = target.querySelector("a");
    expect(circle?.getAttribute("stroke-width")).toBe("2");
    expect(link?.getAttribute("fill-opacity")).toBe("0.5");
    const mutations = new MutationObserver(() => {});
    mutations.observe(target, { attributes: true, subtree: true });
    render({ "stroke-width": width });
    expect(target.querySelector("circle")).toBe(circle);
    expect(target.querySelector("a")).toBe(link);
    expect(mutations.takeRecords()).toEqual([]);
    mutations.disconnect();

    width.value = 4;
    opacity.value = 0;
    expect(circle?.getAttribute("stroke-width")).toBe("4");
    expect(link?.getAttribute("fill-opacity")).toBe("0");
    render({ strokeWidth: width, "stroke-width": 6 });
    width.value = undefined;
    opacity.value = undefined;
    expect(circle?.getAttribute("stroke-width")).toBe("6");
    expect(circle?.hasAttribute("strokeWidth")).toBe(false);
    expect(link?.hasAttribute("fill-opacity")).toBe(false);

    render({ "stroke-width": 6, strokeWidth: width });
    expect(circle?.hasAttribute("stroke-width")).toBe(false);
    width.value = 8;
    expect(circle?.getAttribute("stroke-width")).toBe("8");
    renderer.clear();
  });

  test("cleans up an attaching signal when its ref clears the parent renderer", () => {
    const target = document.createElement("main");
    const renderer = new Renderer(target);
    const unwatched = vi.fn();
    const content = signal<Child>(undefined, { unwatched });
    const ref = vi.fn((element: HTMLElement | null) => {
      if (element) renderer.clear();
    });
    content.value = <span ref={ref}>remove</span>;
    renderer.render(content);
    expect(target.childNodes).toHaveLength(0);
    expect(ref.mock.calls).toEqual([[expect.any(HTMLSpanElement)], [null]]);
    expect(unwatched).toHaveBeenCalledTimes(1);
    content.value = "unused";
    expect(target.childNodes).toHaveLength(0);
  });

  test("keeps controlled selections when a reactive option list changes", () => {
    const target = document.createElement("main");
    const renderer = new Renderer(target);
    const items = signal(["a", "b", "c"]);
    const choice = signal("b");
    const options = () =>
      computed(() =>
        items.value.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        )),
      );
    renderer.render(() => (
      <>
        <select value={choice}>
          <optgroup label="Dynamic options">{options()}</optgroup>
        </select>
        <select value="b">{options()}</select>
      </>
    ));
    const [dynamic, fixed] = target.querySelectorAll("select");
    expect(dynamic?.value).toBe("b");
    expect(fixed?.value).toBe("b");
    items.value = ["a", "c"];
    expect(dynamic?.value).toBe("");
    expect(fixed?.value).toBe("");
    items.value = ["a", "b", "c"];
    expect(dynamic?.value).toBe("b");
    expect(fixed?.value).toBe("b");
    choice.value = "c";
    expect(dynamic?.value).toBe("c");
    renderer.clear();
  });

  test("keeps JSX attribute signal values typed", () => {
    type Input = JSX.IntrinsicElements["input"];
    expectTypeOf<ReturnType<typeof signal<number>>>().toExtend<Input["value"]>();
    expectTypeOf<ReturnType<typeof signal<boolean>>>().toExtend<Input["checked"]>();
    expectTypeOf<ReturnType<typeof signal<string>>>().not.toExtend<Input["checked"]>();
    expectTypeOf<ReturnType<typeof signal<string>>>().not.toExtend<Input["onInput"]>();
    expectTypeOf<ReturnType<typeof signal<{ invalid: boolean }>>>().not.toExtend<Child>();
  });

  test("mounts and releases components inside a reactive range", async () => {
    const root = document.createElement("main");
    const renderer = new Renderer(root);
    const show = signal(false);
    const render = vi.fn();
    const destroy = vi.fn();
    function ChildView() {
      useEffect(() => destroy, []);
      return <p>child</p>;
    }
    function ParentView() {
      render();
      return <section>{computed(() => show.value && <ChildView />)}</section>;
    }
    renderer.render(<ParentView />);
    expect(root.querySelectorAll("p")).toHaveLength(0);
    show.value = true;
    await renderer.whenReady();
    expect(root.querySelectorAll("p")).toHaveLength(1);
    expect(root.textContent).toBe("child");
    show.value = false;
    expect(root.querySelectorAll("p")).toHaveLength(0);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledTimes(1);
    renderer.clear();
  });

  test("tracks reads in view rendering, coalesces writes, and recovers after an error", async () => {
    const failure = new Error("invalid signal value");
    const onError = vi.fn();
    const root = document.createElement("main");
    const renderer = new Renderer(root, { onError });
    const count = signal(0);
    const alternative = signal("alternative");
    const enabled = signal(true);
    const renders = vi.fn();
    function Control() {
      renders();
      if (!enabled.value) return <p>{alternative.value}</p>;
      const value = count.value;
      if (value < 0) throw failure;
      return <p>{value}</p>;
    }

    renderer.render(<Control />);
    count.value = 1;
    count.value = 2;
    await renderer.whenReady();
    expect(renders).toHaveBeenCalledTimes(2);
    expect(root.textContent).toBe("2");
    count.value = -1;
    await expect(renderer.whenReady()).rejects.toBe(failure);
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(root.textContent).toBe("2");

    enabled.value = false;
    await renderer.whenReady();
    count.value = 3;
    await renderer.whenReady();
    expect(renders).toHaveBeenCalledTimes(4);
    expect(root.textContent).toBe("alternative");
    renderer.clear();
    alternative.value = "after destruction";
    expect(renders).toHaveBeenCalledTimes(4);
  });
});

test("batches ten thousand writes to one named binding in a thousand-row tree", async () => {
  const { observePerformance } = await import("@yukino.js/backbone");
  const root = document.createElement("section");
  const renderer = new Renderer(root);
  const rows = Array.from({ length: 1000 }, (_, id) => signal(0, { name: "row-" + id }));
  function Row({ id }: { id: number }) {
    return <span>{rows[id]}</span>;
  }
  renderer.render(rows.map((_, id) => <Row id={id} key={id} />));
  const events: string[] = [];
  const stop = observePerformance((e) => events.push(e.phase + " " + e.name));
  batch(() => {
    for (let i = 0; i < 10000; i++) rows[500]!.value++;
  });
  await renderer.whenReady();
  stop();
  expect(events).toEqual(["binding row-500"]);
  expect(root.children[500]?.textContent).toBe("10000");
  renderer.clear();
});

test("updates reactive style properties without a component render or a temporary element per write", () => {
  const target = document.createElement("main");
  const renderer = new Renderer(target);
  const opacity = signal(1);
  const color = signal("red");
  const view = vi.fn(() => <div style={{ opacity, color, "--tone": color }} />);
  renderer.render(view);
  const style = target.querySelector("div")!.style;
  const create = vi.spyOn(document, "createElement");
  try {
    color.value = "blue";
    opacity.value = 0.5;
    expect(style.opacity).toBe("0.5");
    expect(style.color).toBe("blue");
    expect(style.getPropertyValue("--tone")).toBe("blue");
    expect(view).toHaveBeenCalledOnce();
    expect(create).not.toHaveBeenCalled();
    renderer.clear();
    color.value = "black";
    expect(style.color).toBe("blue");
  } finally {
    create.mockRestore();
  }
});

test("a sole signal owns one text node and can switch between scalar, structured and static content", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const content = signal<Child>("");
  const ref = vi.fn();
  renderer.render(<p>{content}</p>);
  const p = root.querySelector("p")!;
  const text = p.firstChild;
  expect(p.childNodes).toHaveLength(1);
  expect(text?.nodeType).toBe(Node.TEXT_NODE);
  content.value = 5n;
  content.value = 0;
  expect(p.firstChild).toBe(text);
  expect(p.textContent).toBe("0");
  content.value = [
    <b key="b" ref={ref}>
      bold
    </b>,
    "!",
  ];
  const bold = p.firstChild;
  const replacement = signal<Child>(
    <b key="b" ref={ref}>
      new
    </b>,
  );
  renderer.render(<p>{replacement}</p>);
  expect(p.firstChild).toBe(bold);
  expect(p.textContent).toBe("new");
  expect(ref).toHaveBeenCalledOnce();
  content.value = "stale";
  renderer.render(<p>static</p>);
  expect(ref.mock.calls).toEqual([[bold], [null]]);
  replacement.value = "detached";
  expect(p.textContent).toBe("static");
  renderer.render(<p>{content}</p>);
  expect(p.textContent).toBe("stale");
  renderer.clear();
});

test("cleans up nested bindings when a sole signal fails during attachment and retries", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const watched = vi.fn();
  const unwatched = vi.fn();
  const label = signal("ready", { watched, unwatched });
  const bad = vi.fn((node: Element | null) => {
    if (node) throw new Error("broken ref");
  });
  const content = signal<Child>(<span ref={bad}>{label}</span>);
  expect(() => renderer.render(<div>{content}</div>)).toThrow("broken ref");
  expect(unwatched).toHaveBeenCalledOnce();
  content.value = <span>{label}</span>;
  renderer.render(<div>{content}</div>);
  expect(watched).toHaveBeenCalledTimes(2);
  label.value = "updated";
  expect(root.textContent).toBe("updated");
  renderer.clear();
  expect(unwatched).toHaveBeenCalledTimes(2);
});

test("does not attach a new content binding when stopping the previous source clears the renderer", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const watched = vi.fn();
  const unwatched = vi.fn();
  const nested = signal("child", { unwatched });
  const first = signal(<b>{nested}</b>, { unwatched: () => renderer.clear() });
  const second = signal("new", { watched });
  renderer.render(<div>{first}</div>);
  renderer.render(<div>{second}</div>);
  expect(root.childNodes).toHaveLength(0);
  expect(unwatched).toHaveBeenCalledOnce();
  expect(watched).not.toHaveBeenCalled();
});

test("resyncs retained controlled elements without resubscribing to stable attributes", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const watched = vi.fn();
  const value = signal("a", { watched });
  const field = <input key="field" value={value} />;
  const label = <label key="label" class={value} />;
  renderer.render([field, label]);
  const input = root.querySelector("input")!;
  input.value = "edit";
  renderer.render([label, field]);
  expect(input.value).toBe("a");
  expect(watched).toHaveBeenCalledOnce();
  value.value = "b";
  expect(root.querySelector("label")!.className).toBe("b");
  const cleared: object = { class: null };
  renderer.render(<label {...cleared} key="label" />);
  expect(root.querySelector("label")!.hasAttribute("class")).toBe(false);
  renderer.clear();
});

test("retries a failed mixed-content region without disturbing neighboring text", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const ready = signal(false);
  const content = computed(() => {
    if (!ready.value) throw new Error("not ready");
    return "ok";
  });
  const render = () => renderer.render(<p>({content})</p>);
  expect(render).toThrow("not ready");
  ready.value = true;
  render();
  expect(root.textContent).toBe("(ok)");
  renderer.clear();
});

test("retains signal-owned components when siblings appear and disappear", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const cleanup = vi.fn();
  const watched = vi.fn();
  function Counter() {
    const count = useSignal(0);
    useEffect(() => cleanup, []);
    return <button onClick={() => count.value++}>{count}</button>;
  }
  const content = signal<Child>(<Counter key="stable" />, { watched });
  renderer.render(<div>{content}</div>);
  const button = root.querySelector("button")!;
  button.click();
  renderer.render(
    <div>
      {content}
      <span>extra</span>
    </div>,
  );
  expect(root.querySelector("button")).toBe(button);
  expect(root.textContent).toBe("1extra");
  content.value = <Counter key="stable" />;
  renderer.render(<div>{content}</div>);
  expect(root.querySelector("button")).toBe(button);
  expect(root.textContent).toBe("1");
  expect(cleanup).not.toHaveBeenCalled();
  expect(watched).toHaveBeenCalledOnce();
  content.value = "done";
  expect(root.textContent).toBe("done");
  renderer.clear();
  expect(cleanup).toHaveBeenCalledOnce();
});

test("disposes nested subscriptions when replacing a signal whose teardown fails", () => {
  const renderer = new Renderer(document.createElement("main"));
  const unwatched = vi.fn();
  const nested = signal("nested", { unwatched });
  const content = signal(<span>{nested}</span>, {
    unwatched() {
      throw new Error("stop failed");
    },
  });
  renderer.render(<div>{content}</div>);
  expect(() => renderer.render(<div>{signal("new")}</div>)).toThrow("stop failed");
  renderer.clear();
  expect(unwatched).toHaveBeenCalledOnce();
});

test("keeps text signal updates inside their range while toggling a trailing sibling", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const watched = vi.fn();
  const unwatched = vi.fn();
  const text = signal<Child>("start", { watched, unwatched });
  renderer.render(<div>{text}</div>);
  const div = root.querySelector("div")!;
  const original = div.firstChild;
  renderer.render(
    <div>
      {text}
      <span>end</span>
    </div>,
  );
  expect(original?.parentNode).toBe(div);
  text.value = "middle";
  expect(div.textContent).toBe("middleend");
  text.value = <i>changed</i>;
  const item = div.querySelector("i");
  renderer.render(<div>{text}</div>);
  expect(div.childNodes).toHaveLength(1);
  expect(div.firstChild).toBe(item);
  expect(watched).toHaveBeenCalledOnce();
  renderer.clear();
  expect(unwatched).toHaveBeenCalledOnce();
});
