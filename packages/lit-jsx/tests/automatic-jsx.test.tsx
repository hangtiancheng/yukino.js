import { expect, it, vi } from "vitest";
import { isTemplateResult } from "lit/directive-helpers.js";
import {
  LitElement,
  assignElements,
  createRoot,
  customElement,
  property,
  resetElements,
  type TemplateResult,
} from "@yukino.js/lit-jsx";

@customElement("test-jsx-counter")
class Counter extends LitElement {
  @property() label = "";

  protected override render(): TemplateResult {
    return <output>{this.label}</output>;
  }
}

it("compiles JSX fragments, class components and event handlers through the public entry", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const onClick = vi.fn();
  const view = (label: string): TemplateResult => (
    <>
      <Counter label={label} />
      <button onClick={onClick}>Update</button>
    </>
  );

  try {
    const initial = view("initial");
    expect(isTemplateResult(initial)).toBe(true);
    root.render(initial);
    const counter = container.querySelector<Counter>("test-jsx-counter")!;
    await counter.updateComplete;
    expect(counter.shadowRoot?.querySelector("output")?.textContent).toBe(
      "initial",
    );
    const button = container.querySelector("button")!;
    button.click();
    expect(onClick).toHaveBeenCalledOnce();

    root.render(view("updated"));
    await counter.updateComplete;
    expect(container.querySelector("test-jsx-counter")).toBe(counter);
    expect(container.querySelector("button")).toBe(button);
    expect(counter.shadowRoot?.querySelector("output")?.textContent).toBe(
      "updated",
    );
  } finally {
    root.unmount();
    container.remove();
  }
});

it("preserves fragment children and component values inside JSX elements", () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  const Label = () => "text";
  const Empty = () => null;
  assignElements({ string: "mark" });

  try {
    root.render(
      <>
        <p>
          <>
            <Label />
            <Empty />
          </>
        </p>
        <textarea>
          <Label />
          <Empty />
        </textarea>
        <svg>
          <>
            <a id="svg-link" />
          </>
        </svg>
      </>,
    );

    expect(container.querySelector("p")?.textContent).toBe("text");
    expect(container.querySelector("p > mark")?.textContent).toBe("text");
    expect(container.querySelector("textarea")?.value).toBe("text");
    expect(container.querySelector("#svg-link")?.namespaceURI).toBe(
      "http://www.w3.org/2000/svg",
    );
  } finally {
    root.unmount();
    resetElements();
  }
});
