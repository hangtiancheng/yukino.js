import { beforeEach, describe, expect, it, vi } from "vitest";
import { html, noChange, render } from "lit";
import { isTemplateResult } from "lit/directive-helpers.js";
import { jsx, Fragment } from "@/jsx-runtime";
import { customElement } from "@/decorators";
import type { ClassDescriptor } from "@/types";
import customElementRegistry from "@/utils/custom-element-registry";

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  return () => {
    container.remove();
  };
});

describe("jsx runtime component handling", () => {
  it("invokes functional components with their props", () => {
    const Greeting = ({ name }: { name: string }) =>
      jsx("div", { children: `hi ${name}` });
    render(jsx(Greeting, { name: "ada" }) as never, container);
    expect(container.querySelector("div")?.textContent).toBe("hi ada");
  });

  it("reuses existing templates and wraps other component results", () => {
    const template = html`<strong>kept</strong>`;
    expect(jsx(() => template, {})).toBe(template);

    const text = jsx(() => "plain text", {});
    expect(isTemplateResult(text)).toBe(true);
    render(text, container);
    expect(container.textContent).toBe("plain text");

    const empty = jsx(() => null, {});
    expect(isTemplateResult(empty)).toBe(true);
    render(empty, container);
    expect(container.textContent).toBe("");
  });

  it.each([
    { part: "root", wrap: (value: unknown) => value },
    { part: "child", wrap: (value: unknown) => html`<main>${value}</main>` },
  ])(
    "preserves DOM when a component returns noChange in a Lit $part part",
    ({ wrap }) => {
      const View = ({ loading }: { loading: boolean }) =>
        loading ? noChange : html`<input />`;

      render(wrap(jsx(View, { loading: false })), container);
      const input = container.querySelector("input")!;
      input.value = "edited";

      const pending = jsx(View, { loading: true });
      expect(pending).toBe(noChange);
      render(wrap(pending), container);
      expect(container.querySelector("input")).toBe(input);
      expect(input.value).toBe("edited");
    },
  );

  it("renders fragments as lists of children", () => {
    const fragment = Fragment({
      children: [
        jsx("span", { children: "a" }),
        jsx("span", { children: "b" }),
      ],
    });
    expect(Array.isArray(fragment)).toBe(true);
    render(fragment as never, container);
    expect(container.querySelectorAll("span")).toHaveLength(2);
  });

  it("wraps a single fragment child in an array", () => {
    const child = jsx("span", { children: "only" });
    const fragment = Fragment({ children: child });
    expect(Array.isArray(fragment)).toBe(true);
    expect(fragment).toHaveLength(1);
    render(fragment as never, container);
    expect(container.querySelector("span")?.textContent).toBe("only");
  });

  it("renders custom element classes via their registered tag name", () => {
    @customElement("wc-counter")
    class WcCounter extends HTMLElement {}

    render(jsx(WcCounter, { count: 3 }) as never, container);
    const el = container.querySelector("wc-counter");
    expect(el).toBeTruthy();
    expect((el as { count?: unknown }).count).toBe(3);
  });

  it("caches the tag of a class registered outside the decorator", () => {
    const construct = vi.fn();
    class ExternalElement extends HTMLElement {
      constructor() {
        super();
        construct();
      }
    }
    customElements.define("external-jsx-element", ExternalElement);

    const initial = jsx(ExternalElement, { label: "first" });
    const updated = jsx(ExternalElement, { label: "second" });
    expect(construct).toHaveBeenCalledOnce();

    render(initial, container);
    const element = container.firstElementChild;
    expect(element).toBeInstanceOf(ExternalElement);
    render(updated, container);
    expect(container.firstElementChild).toBe(element);
    expect(element).toHaveProperty("label", "second");
  });

  it("registers a descriptor-decorated class through its finisher", () => {
    const descriptor: ClassDescriptor = { kind: "class", elements: [] };
    const decorated = customElement("descriptor-jsx-element")(descriptor);
    expect(decorated.kind).toBe("class");
    expect(decorated.elements).toBe(descriptor.elements);

    class DescriptorElement extends HTMLElement {}
    decorated.finisher!(DescriptorElement);
    expect(customElementRegistry.get(DescriptorElement)).toBe(
      "descriptor-jsx-element",
    );
    render(jsx(DescriptorElement, {}), container);
    expect(container.firstElementChild).toBeInstanceOf(DescriptorElement);
  });

  it("forwards props as properties and does not auto-bind events on custom elements", () => {
    class MyWidget extends HTMLElement {}
    customElements.define("my-widget", MyWidget);

    const onClick = vi.fn();
    render(jsx("my-widget", { widgetName: "x", onClick }) as never, container);
    const el = container.querySelector("my-widget") as HTMLElement;
    expect(el).toBeTruthy();
    expect((el as { widgetName?: unknown }).widgetName).toBe("x");

    el.dispatchEvent(new Event("click"));
    expect(onClick).not.toHaveBeenCalled();
    expect((el as { onClick?: unknown }).onClick).toBe(onClick);
  });

  it("keeps valid registrations across cancelled navigation", () => {
    @customElement("unload-jsx-element")
    class UnloadElement extends HTMLElement {}

    expect(customElementRegistry.get(UnloadElement)).toBe("unload-jsx-element");
    window.dispatchEvent(new Event("beforeunload"));
    expect(customElementRegistry.get(UnloadElement)).toBe("unload-jsx-element");
    expect(() =>
      customElement("duplicate-jsx-element")(UnloadElement),
    ).toThrow();
    expect(customElementRegistry.get(UnloadElement)).toBe("unload-jsx-element");
  });

  it("filters component children from a separate JSX runtime instance", async () => {
    vi.resetModules();
    const { jsx: otherJSX } = await import("@/jsx-runtime");
    expect(otherJSX).not.toBe(jsx);

    const Hidden = () => false;
    render(
      jsx("a", { children: [otherJSX(Hidden, {}), "visible"] }),
      container,
    );
    expect(container.querySelector("a")?.textContent).toBe("visible");
  });
});
