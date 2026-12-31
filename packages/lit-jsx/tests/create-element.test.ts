import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "lit";
import { jsx } from "@/jsx-runtime";
import { createRef } from "@/directives";

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  return () => {
    container.remove();
  };
});

describe("createElement prop semantics", () => {
  it("renders basic tags with text children", () => {
    render(jsx("div", { children: "hello" }) as never, container);
    expect(container.querySelector("div")?.textContent).toBe("hello");
  });

  it("renders nested elements", () => {
    render(
      jsx("div", { children: jsx("span", { children: "in" }) }) as never,
      container,
    );
    expect(container.querySelector("div span")?.textContent).toBe("in");
  });

  it("flattens array children and skips null/false", () => {
    render(
      jsx("div", { children: ["a", null, false, "b"] }) as never,
      container,
    );
    expect(container.querySelector("div")?.textContent).toBe("ab");
  });

  it("maps class and className to the className property", () => {
    render(jsx("div", { class: "a" }) as never, container);
    expect((container.firstElementChild as HTMLElement).className).toBe("a");
    render(jsx("div", { className: "b" }) as never, container);
    expect((container.firstElementChild as HTMLElement).className).toBe("b");
  });

  it("binds onXxx props as event listeners on primitives", () => {
    const onClick = vi.fn();
    render(jsx("div", { onClick }) as never, container);
    (container.firstElementChild as HTMLElement).dispatchEvent(
      new Event("click"),
    );
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("maps wheel/touchend/invalid/composition/toggle/animationstart/transitionstart/beforeinput events", () => {
    const handler = vi.fn();
    render(
      jsx("div", {
        onWheel: handler,
        onTouchEnd: handler,
        onInvalid: handler,
        onCompositionStart: handler,
        onCompositionUpdate: handler,
        onCompositionEnd: handler,
        onToggle: handler,
        onAnimationStart: handler,
        onTransitionStart: handler,
        onBeforeInput: handler,
      }) as never,
      container,
    );
    const el = container.firstElementChild as HTMLElement;
    for (const type of [
      "wheel",
      "touchend",
      "invalid",
      "compositionstart",
      "compositionupdate",
      "compositionend",
      "toggle",
      "animationstart",
      "transitionstart",
      "beforeinput",
    ]) {
      handler.mockClear();
      el.dispatchEvent(new Event(type));
      expect(handler, `expected a ${type} listener`).toHaveBeenCalledOnce();
    }
  });

  it("renders hyphenated props as attributes", () => {
    render(
      jsx("div", { "data-x": "1", "aria-label": "hi" }) as never,
      container,
    );
    const el = container.firstElementChild as HTMLElement;
    expect(el.getAttribute("data-x")).toBe("1");
    expect(el.getAttribute("aria-label")).toBe("hi");
  });

  it("applies boolean props as boolean attributes and properties", () => {
    render(jsx("input", { disabled: true }) as never, container);
    const on = container.querySelector("input")!;
    expect(on.disabled).toBe(true);
    expect(on.hasAttribute("disabled")).toBe(true);
    render(jsx("input", { disabled: false }) as never, container);
    const off = container.querySelector("input")!;
    expect(off.disabled).toBe(false);
    expect(off.hasAttribute("disabled")).toBe(false);
  });

  it("assigns scalar props as properties (value, src, ...)", () => {
    render(jsx("input", { value: "abc" }) as never, container);
    expect((container.querySelector("input") as HTMLInputElement).value).toBe(
      "abc",
    );
  });

  it("omits nullish primitive props and event handlers", () => {
    const defaultMaxLength = document.createElement("input").maxLength;

    render(
      jsx("input", { maxLength: undefined, onInput: undefined }) as never,
      container,
    );
    const input = container.querySelector("input")!;
    expect(input.maxLength).toBe(defaultMaxLength);
    expect(input.hasAttribute("maxlength")).toBe(false);
    expect(() => input.dispatchEvent(new Event("input"))).not.toThrow();

    render(
      jsx("input", { maxLength: null, onInput: null }) as never,
      container,
    );
    expect(container.querySelector("input")).toBe(input);
    expect(input.maxLength).toBe(defaultMaxLength);
    expect(input.hasAttribute("maxlength")).toBe(false);
    expect(() => input.dispatchEvent(new Event("input"))).not.toThrow();
  });

  it("applies style objects via styleMap", () => {
    render(
      jsx("div", {
        style: { backgroundColor: "red", paddingTop: "4px" },
      }) as never,
      container,
    );
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.backgroundColor).toBe("red");
    expect(el.style.paddingTop).toBe("4px");
  });

  it("supports object refs and callback refs", () => {
    const ref = createRef<HTMLElement>();
    render(jsx("div", { ref }) as never, container);
    expect(ref.value).toBe(container.firstElementChild);

    let captured: unknown;
    render(
      jsx("span", { ref: (node: unknown) => (captured = node) }) as never,
      container,
    );
    expect(captured).toBe(container.querySelector("span"));
  });

  it("does not leak the key prop onto the DOM element", () => {
    render(jsx("div", { key: "k1", id: "x" }) as never, container);
    const el = container.firstElementChild as HTMLElement;
    expect(el.getAttribute("key")).toBeNull();
    expect((el as { key?: unknown }).key).toBeUndefined();
  });

  it("falls back to a div for unknown, unregistered tags", () => {
    render(jsx("not-registered-tag", {}) as never, container);
    expect(container.querySelector("not-registered-tag")).toBeNull();
    expect(container.querySelector("div")).toBeTruthy();
  });
});

describe("SVG and MathML", () => {
  const htmlNamespace = "http://www.w3.org/1999/xhtml";
  const svgNamespace = "http://www.w3.org/2000/svg";
  const mathmlNamespace = "http://www.w3.org/1998/Math/MathML";

  it("renders SVG tags with their native attributes and events", () => {
    const onClick = vi.fn();
    const view = (strokeWidth?: number) =>
      jsx("svg", {
        viewBox: "0 0 16 16",
        className: "icon",
        children: jsx("path", { d: "M0 0 L16 16", strokeWidth, onClick }),
      });
    render(view(2), container);

    const svg = container.querySelector("svg")!;
    const path = container.querySelector("path")!;
    expect(svg.namespaceURI).toBe(svgNamespace);
    expect(svg.getAttribute("viewBox")).toBe("0 0 16 16");
    expect(svg.getAttribute("class")).toBe("icon");
    expect(path.namespaceURI).toBe(svgNamespace);
    expect(path.getAttribute("d")).toBe("M0 0 L16 16");
    expect(path.getAttribute("stroke-width")).toBe("2");
    path.dispatchEvent(new Event("click"));
    expect(onClick).toHaveBeenCalledOnce();

    render(view(), container);
    expect(container.querySelector("path")).toBe(path);
    expect(path.hasAttribute("stroke-width")).toBe(false);
  });

  it("resolves shared HTML and SVG tag names using the parent", () => {
    const link = (id: string) => jsx("a", { id, href: "/", children: "Link" });
    render(
      jsx("div", {
        children: [
          link("html-link"),
          jsx("svg", {
            children: [
              jsx("title", { children: "Icon" }),
              link("svg-link"),
              jsx("foreignObject", { children: link("embedded-html-link") }),
            ],
          }),
        ],
      }),
      container,
    );
    expect(container.querySelector("#html-link")?.namespaceURI).toBe(
      htmlNamespace,
    );
    expect(container.querySelector("#svg-link")?.namespaceURI).toBe(
      svgNamespace,
    );
    expect(container.querySelector("#embedded-html-link")?.namespaceURI).toBe(
      htmlNamespace,
    );
    expect(container.querySelector("svg title")?.textContent).toBe("Icon");
  });

  it("assigns and removes namespaced SVG attributes", () => {
    const xlinkNamespace = "http://www.w3.org/1999/xlink";
    const view = (xlinkHref?: string) =>
      jsx("svg", { children: jsx("use", { xlinkHref }) });
    render(view("#shape"), container);
    const use = container.querySelector("use")!;
    expect(use.getAttributeNS(xlinkNamespace, "href")).toBe("#shape");

    render(view(), container);
    expect(use.hasAttributeNS(xlinkNamespace, "href")).toBe(false);
  });

  it.each(["svg", "math"])(
    "updates and clears XML and XMLNS attributes on <%s>",
    (tag) => {
      const xmlNamespace = "http://www.w3.org/XML/1998/namespace";
      const xmlnsNamespace = "http://www.w3.org/2000/xmlns/";
      const elementNamespace = tag === "svg" ? svgNamespace : mathmlNamespace;
      const view = (language: string, declaration: string) =>
        jsx(tag, {
          "xml:lang": language,
          xmlns: elementNamespace,
          "xmlns:example": declaration,
        });

      render(view("en", "urn:example:first"), container);
      const element = container.querySelector(tag)!;
      expect(element.getAttributeNS(xmlNamespace, "lang")).toBe("en");
      expect(element.getAttributeNS(xmlnsNamespace, "xmlns")).toBe(
        elementNamespace,
      );
      expect(element.getAttributeNS(xmlnsNamespace, "example")).toBe(
        "urn:example:first",
      );

      render(view("fr", "urn:example:second"), container);
      expect(container.querySelector(tag)).toBe(element);
      expect(element.getAttributeNS(xmlNamespace, "lang")).toBe("fr");
      expect(element.getAttributeNS(xmlnsNamespace, "example")).toBe(
        "urn:example:second",
      );

      render(jsx(tag, { "xml:lang": null }), container);
      expect(element.hasAttributeNS(xmlNamespace, "lang")).toBe(false);
      expect(element.hasAttributeNS(xmlnsNamespace, "xmlns")).toBe(false);
      expect(element.hasAttributeNS(xmlnsNamespace, "example")).toBe(false);
    },
  );

  it("renders MathML descendants with MathML attributes", () => {
    render(
      jsx("math", {
        display: "block",
        children: jsx("mfrac", {
          children: [
            jsx("mi", { mathvariant: "normal", children: "x" }),
            jsx("mn", { children: 2 }),
          ],
        }),
      }),
      container,
    );

    for (const tag of ["math", "mfrac", "mi", "mn"]) {
      expect(container.querySelector(tag)?.namespaceURI).toBe(mathmlNamespace);
    }
    expect(container.querySelector("math")?.getAttribute("display")).toBe(
      "block",
    );
    expect(container.querySelector("mi")?.getAttribute("mathvariant")).toBe(
      "normal",
    );
    expect(container.querySelector("mfrac")?.textContent).toBe("x2");
  });

  it("renders a tag shared by SVG and MathML in both namespaces in the same view", () => {
    const view = (id: string) => jsx("set", { id });
    render(
      [
        jsx("svg", { children: view("svg-set") }),
        jsx("math", { children: view("math-set") }),
      ],
      container,
    );
    expect(container.querySelector("#svg-set")?.namespaceURI).toBe(
      svgNamespace,
    );
    expect(container.querySelector("#math-set")?.namespaceURI).toBe(
      mathmlNamespace,
    );
  });

  it("renders shared tags inside an HTML MathML annotation as HTML", () => {
    render(
      jsx("math", {
        children: jsx("annotation-xml", {
          encoding: "application/xhtml+xml",
          children: jsx("select", {
            value: "yes",
            children: jsx("option", { value: "yes", children: "Yes" }),
          }),
        }),
      }),
      container,
    );
    const select = container.querySelector("select")!;
    expect(select.namespaceURI).toBe(htmlNamespace);
    expect(select.value).toBe("yes");
  });
});

describe("createElement content-restricted tags", () => {
  it("renders textarea without a child expression (no lit warning)", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      render(jsx("textarea", { value: "abc" }) as never, container);
      expect(
        (container.querySelector("textarea") as HTMLTextAreaElement).value,
      ).toBe("abc");
      expect(warn).not.toHaveBeenCalledWith(
        expect.stringContaining("textarea"),
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("drops textarea children instead of warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      render(
        jsx("textarea", { children: "unsupported", value: "v" }) as never,
        container,
      );
      expect(
        (container.querySelector("textarea") as HTMLTextAreaElement).value,
      ).toBe("v");
      expect(warn).not.toHaveBeenCalledWith(
        expect.stringContaining("textarea"),
      );
    } finally {
      warn.mockRestore();
    }
  });

  it("uses text children as the textarea initial value (React semantics)", () => {
    render(jsx("textarea", { children: "init" }) as never, container);
    expect(
      (container.querySelector("textarea") as HTMLTextAreaElement).value,
    ).toBe("init");
  });

  it("joins string and number children, skipping nullish/boolean ones", () => {
    render(
      jsx("textarea", { children: ["a", 2, null, false, "b"] }) as never,
      container,
    );
    expect(
      (container.querySelector("textarea") as HTMLTextAreaElement).value,
    ).toBe("a2b");
  });

  it("lets an explicit value prop win over textarea children", () => {
    render(
      jsx("textarea", { children: "init", value: "v" }) as never,
      container,
    );
    expect(
      (container.querySelector("textarea") as HTMLTextAreaElement).value,
    ).toBe("v");
  });

  it("lets an explicit defaultValue prop win over textarea children", () => {
    render(
      jsx("textarea", { children: "init", defaultValue: "d" }) as never,
      container,
    );
    expect(
      (container.querySelector("textarea") as HTMLTextAreaElement).value,
    ).toBe("d");
  });

  it("still drops non-text textarea children", () => {
    render(
      jsx("textarea", { children: jsx("span", { children: "x" }) }) as never,
      container,
    );
    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    expect(textarea.value).toBe("");
    expect(textarea.childElementCount).toBe(0);
  });

  it("preserves user edits across re-renders with unchanged children", () => {
    render(jsx("textarea", { children: "init" }) as never, container);
    const textarea = container.querySelector("textarea") as HTMLTextAreaElement;
    textarea.value = "edited";
    render(jsx("textarea", { children: "init" }) as never, container);
    expect(textarea.value).toBe("edited");
  });

  it("uses textarea children as a resettable default without overwriting edits", () => {
    const view = (children: string) =>
      jsx("form", {
        children: jsx("textarea", { children }),
      });
    render(view("initial") as never, container);
    const textarea = container.querySelector("textarea")!;
    expect(textarea.defaultValue).toBe("initial");
    textarea.value = "edited";
    render(view("new default") as never, container);
    expect(textarea.value).toBe("edited");
    container.querySelector("form")!.reset();
    expect(textarea.value).toBe("new default");
  });

  it("renders template without a child expression (no throw)", () => {
    expect(() => render(jsx("template", {}) as never, container)).not.toThrow();
    expect(container.querySelector("template")).toBeTruthy();
  });
});
