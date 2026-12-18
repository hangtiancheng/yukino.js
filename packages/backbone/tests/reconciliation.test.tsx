import { describe, expect, test, vi } from "vitest";
import { computed, Renderer, signal, type Child, type Style } from "@yukino.js/backbone";

function setup() {
  const root = document.createElement("main");
  return { root, renderer: new Renderer(root) };
}

describe("DOM reconciliation", () => {
  test("reserves reused DOM nodes before positional matching", () => {
    const { root, renderer } = setup();
    const original = <p>original</p>;
    renderer.render([original, <p>other</p>]);
    renderer.render([<p>new</p>, original]);
    expect(root.textContent).toBe("neworiginal");
    expect(root.lastChild).toBe(original);
    expect(root.firstChild).not.toBe(original);
  });

  test("rejects a duplicate node before a nested JSX append moves it", () => {
    const { root, renderer } = setup();
    const node = document.createElement("button");
    renderer.render(node);
    expect(() => renderer.render(<section>{[node, [node]]}</section>)).toThrow("only appear once");
    expect(root.firstChild).toBe(node);
  });

  test.each([true, false])(
    "preserves connected keyed siblings with moveBefore available = %s",
    (supported) => {
      const { root, renderer } = setup();
      // jsdom may lack moveBefore. Exercise both browser capabilities deterministically.
      const move = vi.fn((node: Node, before: Node | null) => root.insertBefore(node, before));
      Object.defineProperty(root, "moveBefore", { value: supported ? move : undefined });
      document.body.append(root);
      try {
        const render = (keys: number[]) =>
          renderer.render(keys.map((key) => <p key={key}>{key}</p>));
        render([1, 2, 3, 4]);
        const [a, b, c, d] = root.children;
        render([4, 2, 1, 3]);
        expect([...root.children]).toEqual([d, b, a, c]);
        expect(root.firstChild).toBe(d);
        if (supported) expect(move).toHaveBeenCalledWith(d, a);
        else expect(move).not.toHaveBeenCalled();
        render([3, 1]);
        expect(root.firstChild).toBe(c);
        expect(root.lastChild).toBe(a);
      } finally {
        renderer.clear();
        root.remove();
      }
    },
  );

  test("reconciles only the active text region across primitive and structural updates", () => {
    const { root, renderer } = setup();
    const content = signal<Child>("text");
    renderer.render(
      <div>
        {content}
        <em>end</em>
      </div>,
    );
    const parent = root.firstElementChild!;
    const text = parent.childNodes[1];
    const sibling = parent.lastChild;
    const create = vi.spyOn(document, "createTextNode");
    try {
      content.value = 7;
      content.value = 7n;
      content.value = "";
      expect(parent.childNodes[1]).toBe(text);
      expect(text?.nodeValue).toBe("");
      expect(create).not.toHaveBeenCalled();
    } finally {
      create.mockRestore();
    }
    content.value = <strong>bold</strong>;
    expect(parent.textContent).toBe("boldend");
    content.value = false;
    expect(parent.textContent).toBe("end");
    content.value = "restored";
    expect(parent.textContent).toBe("restoredend");
    expect(parent.lastChild).toBe(sibling);
    renderer.clear();
  });

  test("does not attach a replacement ref after the previous ref cleared its owner", () => {
    const { root, renderer } = setup();
    const replacement = vi.fn();
    renderer.render(
      <p
        ref={(element) => {
          if (!element) renderer.clear();
        }}
      />,
    );
    renderer.render(<p ref={replacement} />);
    expect(root.childNodes).toHaveLength(0);
    expect(replacement).not.toHaveBeenCalled();
  });

  test("retries failed attribute and region subscriptions and releases both on removal", () => {
    const { root, renderer } = setup();
    const ready = signal(false);
    const text = computed(() => {
      if (!ready.value) throw new Error("unavailable");
      return "ready";
    });
    const render = () => renderer.render(<p title={text}>{text}</p>);
    expect(render).toThrow(AggregateError);
    ready.value = true;
    render();
    const p = root.querySelector("p")!;
    expect(p.title).toBe("ready");
    expect(p.textContent).toBe("ready");
    renderer.render(<p>plain</p>);
    ready.value = false;
    expect(p.title).toBe("");
    expect(p.textContent).toBe("plain");
  });
});

describe("DOM properties", () => {
  test("replaces text and object styles, including CSS variables and SVG styles", () => {
    const { root, renderer } = setup();
    const style = signal<Style>({
      backgroundColor: "red",
      "--myColor": "gold",
      opacity: 0.5,
      left: null,
    });
    renderer.render(<p style={style} />);
    const p = root.querySelector("p")!;
    expect(p.style.backgroundColor).toBe("red");
    expect(p.style.getPropertyValue("--myColor")).toBe("gold");
    expect(p.style.opacity).toBe("0.5");
    style.value = "color: blue";
    expect(p.style.backgroundColor).toBe("");
    expect(p.style.color).toBe("blue");
    style.value = {};
    expect(p.hasAttribute("style")).toBe(false);
    renderer.render(<p style={{ fontSize: "2rem" }} />);
    style.value = null;
    expect(p.style.fontSize).toBe("2rem");
    renderer.render(
      <svg>
        <a style={{ strokeWidth: 2 }} />
      </svg>,
    );
    expect(root.querySelector("a")?.style.strokeWidth).toBe("2");
  });

  test("resyncs controlled values without resubscribing or overwriting default-only fields", () => {
    const { root, renderer } = setup();
    const watched = vi.fn();
    const value = signal("b", { watched });
    const checked = signal(true);
    const render = (items: string[]) =>
      renderer.render(
        <>
          <select value={value}>
            {items.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
          <input value={value} />
          <input type="checkbox" checked={checked} />
          <textarea defaultValue="initial" />
        </>,
      );
    render(["a"]);
    const select = root.querySelector("select")!;
    const input = root.querySelector("input")!;
    const checkbox = root.querySelector<HTMLInputElement>('[type="checkbox"]')!;
    const textarea = root.querySelector("textarea")!;
    expect(select.value).toBe("");
    input.value = "edited";
    checkbox.checked = false;
    textarea.value = "edited";
    render(["a", "b"]);
    expect(select.value).toBe("b");
    expect(input.value).toBe("b");
    expect(checkbox.checked).toBe(true);
    expect(textarea.value).toBe("edited");
    expect(watched).toHaveBeenCalledOnce();
    renderer.clear();
  });
});

test("preserves keys passed by spread props or after a spread in automatic JSX", () => {
  const { root, renderer } = setup();
  function render(order: string[]) {
    renderer.render(
      order.map((id) => {
        const props = { title: id };
        const keyed = { key: id, ...props };
        return id === "a" ? (
          <button {...keyed}>{id}</button>
        ) : (
          <button {...props} key={id}>
            {id}
          </button>
        );
      }),
    );
  }
  render(["a", "b", "c"]);
  const [a, b, c] = root.children;
  render(["c", "a", "b"]);
  expect(root.children[0]).toBe(c);
  expect(root.children[1]).toBe(a);
  expect(root.children[2]).toBe(b);
});

test("reuses standalone text across factory updates but replaces keyed text", () => {
  const { root, renderer } = setup();
  const number = signal(1);
  renderer.render(() => number.value);
  const first = root.firstChild;
  number.value = 2;
  expect(first?.nodeValue).toBe("2");
  expect(root.firstChild).toBe(first);
  const Text = () => "keyed";
  renderer.render(<Text key={1} />);
  const keyed = root.firstChild;
  expect(keyed).not.toBe(first);
  renderer.render("plain");
  expect(root.firstChild).not.toBe(keyed);
  expect(root.textContent).toBe("plain");
  number.value = 3;
  expect(root.textContent).toBe("plain");
});

test("retains additional DOM attributes when adopting a shared tag into SVG", () => {
  const { root, renderer } = setup();
  const link = document.createElement("a");
  const xml = "http://www.w3.org/XML/1998/namespace";
  link.setAttribute("aria-label", "link");
  link.setAttributeNS(xml, "xml:lang", "fr");
  renderer.render(<svg>{link}</svg>);
  const adopted = root.querySelector("a");
  expect(adopted?.namespaceURI).toBe("http://www.w3.org/2000/svg");
  expect(adopted?.getAttribute("aria-label")).toBe("link");
  expect(adopted?.getAttributeNS(xml, "lang")).toBe("fr");
});

test("keeps multiple children and empty elements after spread props with an explicit key", () => {
  const { root, renderer } = setup();
  const props = { title: "spread" };
  renderer.render(
    <>
      <p {...props} key="p">
        one{"two"}
      </p>
      <input {...props} key="input" />
    </>,
  );
  expect(root.textContent).toBe("onetwo");
  expect(root.querySelector("input")?.title).toBe("spread");
});
