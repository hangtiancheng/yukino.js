import { describe, expect, expectTypeOf, test, vi } from "vitest";
import { Renderer, dispatchCustomEvent, signal } from "@yukino.js/backbone";
import type { Component } from "@yukino.js/backbone";
import type { JSX } from "@yukino.js/backbone/jsx-runtime";

describe("DOM JSX", () => {
  test("patches keyed nodes, event handlers, refs and form properties", () => {
    const target = document.createElement("div");
    const renderer = new Renderer(target);
    const before = vi.fn<(element: HTMLInputElement | null) => void>();
    const after = vi.fn<(element: HTMLInputElement | null) => void>();
    const click = vi.fn<(value: string) => void>();
    const Item: Component<{ id: string; value: string }> = ({ id, value }) => (
      <button onClick={(event) => click(event.currentTarget.value)} value={value}>
        {id}
      </button>
    );

    renderer.render(() => (
      <>
        <Item key="a" id="A" value="old" />
        <Item key="b" id="B" value="b" />
        <input key="input" value="initial" checked ref={before} />
      </>
    ));
    const button = target.querySelector("button");
    const input = target.querySelector("input");
    expect(before).toHaveBeenCalledExactlyOnceWith(input);
    button?.click();
    if (input) input.value = "edited";

    renderer.render(() => (
      <>
        <Item key="b" id="B" value="b" />
        <Item key="a" id="A" value="new" />
        <input key="input" value="initial" checked={false} ref={after} />
      </>
    ));

    expect(target.textContent).toBe("BA");
    expect(target.children[1]).toBe(button);
    expect(target.children[2]).toBe(input);
    expect(input?.value).toBe("initial");
    expect(input?.checked).toBe(false);
    button?.click();
    expect(click.mock.calls).toEqual([["old"], ["new"]]);
    expect(before.mock.calls).toEqual([[input], [null]]);
    expect(after).toHaveBeenCalledExactlyOnceWith(input);
    renderer.clear();
    expect(after.mock.calls).toEqual([[input], [null]]);
  });

  test("creates SVG and MathML in the render document and escapes text", () => {
    const other = document.implementation.createHTMLDocument();
    const renderer = new Renderer(other.body);
    const label = "<b>text</b>";
    const render = (reference: string) =>
      renderer.render(() => (
        <>
          <svg viewBox="0 0 10 10">
            <title>
              {label}
              {"!"}
            </title>
            <use xlink:href={reference} />
            <foreignObject>
              <div>Hello</div>
            </foreignObject>
          </svg>
          <math>
            <mrow>
              <mi>x</mi>
              <mo>=</mo>
              <mn>3</mn>
            </mrow>
          </math>
        </>
      ));
    render("#one");
    const title = other.body.querySelector("title");
    const use = other.body.querySelector("use");
    render("#two");
    expect(title?.ownerDocument).toBe(other);
    expect(title?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(title?.textContent).toBe(`${label}!`);
    expect(other.body.querySelector("b")).toBeNull();
    expect(other.body.querySelector("div")?.namespaceURI).toBe("http://www.w3.org/1999/xhtml");
    expect(other.body.querySelector("mi")?.namespaceURI).toBe("http://www.w3.org/1998/Math/MathML");
    expect(use?.getAttributeNS("http://www.w3.org/1999/xlink", "href")).toBe("#two");
  });

  test("rejects duplicate sibling keys before patching the tree", () => {
    const target = document.createElement("div");
    const renderer = new Renderer(target);
    renderer.render(() => (
      <section>
        <b>original</b>
      </section>
    ));
    expect(() =>
      renderer.render(() => (
        <section>
          <i key={1}>one</i>
          <i key={1}>two</i>
        </section>
      )),
    ).toThrow('Duplicate JSX key "1"');
    expect(target.textContent).toBe("original");
  });

  test("renders native elements with their original identity and listeners", () => {
    const target = document.createElement("div");
    const renderer = new Renderer(target);
    const previous = document.createElement("button");
    const next = document.createElement("button");
    const click = vi.fn();
    next.addEventListener("click", click);
    renderer.render(() => <section>{previous}</section>);
    renderer.render(() => <section>{next}</section>);
    expect(target.querySelector("button")).toBe(next);
    next.click();
    expect(click).toHaveBeenCalledTimes(1);
  });

  test("dispatches a cancelable native custom event", () => {
    const target = document.createElement("div");
    target.addEventListener("selection", (event) => {
      if (event instanceof CustomEvent && event.detail === 7) event.preventDefault();
    });
    expect(dispatchCustomEvent(target, "selection", 7)).toBe(false);
    expect(dispatchCustomEvent(target, "selection", 8)).toBe(true);
  });

  test("uses Preact attribute types and maps handlers to native capture and bubbling phases", () => {
    type Input = JSX.IntrinsicElements["input"];
    expectTypeOf<"dangerouslySetInnerHTML">().not.toExtend<keyof Input>();
    expectTypeOf<Input["ref"]>().toEqualTypeOf<
      import("preact").Ref<HTMLInputElement> | undefined
    >();
    const target = document.createElement("div");
    const renderer = new Renderer(target);
    const order: string[] = [];
    const render = (capture: boolean) =>
      renderer.render(() => (
        <label
          htmlFor="field"
          {...(capture && { onClickCapture: () => order.push("capture") })}
          onClick={() => order.push("bubble")}
        >
          <input
            id="field"
            type="checkbox"
            defaultChecked
            defaultValue="preset"
            inputMode="numeric"
            on:click={(event) => {
              expectTypeOf(event.currentTarget).toEqualTypeOf<HTMLInputElement>();
              order.push(event.currentTarget.value);
            }}
            onGotPointerCapture={() => order.push("pointer")}
          />
        </label>
      ));
    render(true);
    const input = target.querySelector("input");
    expect(input?.checked).toBe(true);
    expect(input?.value).toBe("preset");
    expect(input?.getAttribute("inputmode")).toBe("numeric");
    expect(target.querySelector("label")?.htmlFor).toBe("field");
    input?.click();
    input?.dispatchEvent(new Event("gotpointercapture"));
    render(false);
    expect(target.querySelector("input")).toBe(input);
    expect(input?.checked).toBe(false);
    input?.click();
    expect(order).toEqual(["capture", "preset", "bubble", "pointer", "preset", "bubble"]);
  });

  test("preserves HTML controls in foreignObject and namespaced attributes in SVG updates", () => {
    const target = document.createElement("div");
    const renderer = new Renderer(target);
    const xml = "http://www.w3.org/XML/1998/namespace";
    const xlink = "http://www.w3.org/1999/xlink";
    const click = vi.fn();
    const render = (translated: boolean) =>
      renderer.render(() => (
        <svg xmlnsXlink={xlink}>
          <a
            key="link"
            {...(translated ? { xmlLang: "fr" } : { "xml:lang": "en" })}
            onDblClick={click}
          >
            Link
          </a>
          <use {...(!translated && { xlinkHref: "#linked" })} />
          <foreignObject>
            <button>Native HTML</button>
          </foreignObject>
        </svg>
      ));
    render(false);
    const link = target.querySelector("svg > a");
    const use = target.querySelector("use");
    expect(link?.getAttributeNS(xml, "lang")).toBe("en");
    expect(use?.getAttributeNS(xlink, "href")).toBe("#linked");
    link?.dispatchEvent(new MouseEvent("dblclick"));
    render(true);
    expect(target.querySelector("svg > a")).toBe(link);
    expect(link?.getAttributeNS(xml, "lang")).toBe("fr");
    expect(use?.getAttributeNS(xlink, "href")).toBeNull();
    expect(target.querySelector("button")).toBeInstanceOf(HTMLButtonElement);
    expect(click).toHaveBeenCalledTimes(1);
  });

  test("normalizes HTML and SVG attributes and preserves MathML and custom attribute names", () => {
    const target = document.createElement("div");
    const renderer = new Renderer(target);
    const xlink = "http://www.w3.org/1999/xlink";
    const constructorAttribute = { constructor: "literal" };
    const customAttributes = { customAttribute: "mixed-case", "data-visible": false };
    const nativeLink = (
      <a href="/initial" {...{ strokeWidth: 3, xlinkActuate: "onRequest" }}>
        Link
      </a>
    );
    if (nativeLink instanceof Element) nativeLink.setAttribute("href", "/updated");

    renderer.render(() => (
      <>
        <form acceptCharset="UTF-8">
          <input disabled hidden={false} />
          <div
            {...constructorAttribute}
            {...{ ariaLabel: "Label", "DATA-STATE": false }}
            draggable={false}
            translate={false}
          />
        </form>
        <svg viewBox="0 0 20 20" tabIndex={0}>
          <circle strokeWidth={2} fillOpacity={0.5} {...customAttributes} />
          {nativeLink}
        </svg>
        <math>
          <mi {...{ mathvariant: "bold", customAttribute: "mixed-case" }}>x</mi>
        </math>
      </>
    ));

    expect(target.querySelector("form")?.getAttribute("accept-charset")).toBe("UTF-8");
    const input = target.querySelector("input");
    expect(input?.disabled).toBe(true);
    expect(input?.hasAttribute("hidden")).toBe(false);
    const div = target.querySelector("form > div");
    expect(div?.getAttribute("constructor")).toBe("literal");
    expect(div?.getAttribute("aria-label")).toBe("Label");
    expect(div?.getAttribute("data-state")).toBe("false");
    expect(div?.getAttribute("draggable")).toBe("false");
    expect(div?.getAttribute("translate")).toBe("no");

    const svg = target.querySelector("svg");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 20 20");
    expect(svg?.getAttribute("tabindex")).toBe("0");
    const circle = svg?.querySelector("circle");
    expect(circle?.getAttribute("stroke-width")).toBe("2");
    expect(circle?.hasAttribute("strokeWidth")).toBe(false);
    expect(circle?.getAttribute("fill-opacity")).toBe("0.5");
    expect(circle?.getAttribute("data-visible")).toBe("false");
    expect(circle?.getAttribute("customAttribute")).toBe("mixed-case");
    const link = svg?.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/updated");
    expect(link?.getAttribute("stroke-width")).toBe("3");
    expect(link?.hasAttribute("strokewidth")).toBe(false);
    expect(link?.getAttributeNS(xlink, "actuate")).toBe("onRequest");

    const mathIdentifier = target.querySelector("mi");
    expect(mathIdentifier?.getAttribute("mathvariant")).toBe("bold");
    expect(mathIdentifier?.getAttribute("customAttribute")).toBe("mixed-case");
  });

  test("renders mixed fragments and supports keyed components with multiple nodes", () => {
    const target = document.createElement("div");
    const renderer = new Renderer(target);
    const Empty = () => null;
    const Pair = () => [<b>one</b>, <b>two</b>];
    const Value = () => 7n;
    renderer.render(() => (
      <>
        <Empty />
        <Value />
        <Pair />
        {false}
        {undefined}
      </>
    ));
    expect(target.textContent).toBe("7onetwo");
    renderer.render(() => <Pair key="pair" />);
    expect(target.textContent).toBe("onetwo");
    const node = document.createTextNode("shared");
    expect(() => renderer.render([node, node])).toThrow(
      "A DOM node can only appear once among its siblings",
    );
    expect(target.textContent).toBe("onetwo");
  });

  test("runs sibling ref cleanup after a ref clears the renderer during attachment", () => {
    const target = document.createElement("div");
    const renderer = new Renderer(target);
    const other = vi.fn();
    const calls: (HTMLElement | null)[] = [];
    renderer.render(() => (
      <>
        <div
          ref={(element) => {
            calls.push(element);
            if (element) renderer.clear();
          }}
        />
        <div ref={other} />
      </>
    ));
    expect(calls).toEqual([expect.any(HTMLDivElement), null]);
    expect(target.childNodes).toHaveLength(0);
    expect(other).not.toHaveBeenCalled();
  });
});

test("supports Preact ref objects and callback disposers across replacements", () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const ref = { current: null as HTMLButtonElement | null };
  const cleanup = vi.fn();
  renderer.render(<button ref={ref} />);
  expect(ref.current).toBe(root.firstElementChild);
  renderer.render(<button ref={() => cleanup} />);
  expect(ref.current).toBeNull();
  renderer.clear();
  expect(cleanup).toHaveBeenCalledOnce();
  renderer.render(
    <button
      ref={(node) => {
        if (node) renderer.clear();
        return cleanup;
      }}
    />,
  );
  expect(cleanup).toHaveBeenCalledTimes(2);
});

test("retains fragment children passed through a rerendering component", async () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const count = signal(0);
  function Wrapper({ children }: import("@yukino.js/backbone").PropsWithChildren) {
    return (
      <section>
        {count.value}
        {children}
      </section>
    );
  }
  renderer.render(
    <Wrapper>
      <>
        <b>value</b>
        {count}
      </>
    </Wrapper>,
  );
  count.value = 1;
  await renderer.whenReady();
  expect(root.textContent).toBe("1value1");
  renderer.render(document.createDocumentFragment());
  renderer.clear();
});

test("moving a ref to an earlier sibling keeps its new target and clears indeterminate", () => {
  const root = document.createElement("div");
  const renderer = new Renderer(root);
  const ref = { current: null as HTMLInputElement | null };
  renderer.render([<input indeterminate={true} />, <input ref={ref} />]);
  expect((root.firstChild as HTMLInputElement).indeterminate).toBe(true);
  renderer.render([<input ref={ref} />, <input />]);
  expect(ref.current).toBe(root.firstChild);
  expect(ref.current?.indeterminate).toBe(false);
  renderer.clear();
  expect(ref.current).toBeNull();
});
