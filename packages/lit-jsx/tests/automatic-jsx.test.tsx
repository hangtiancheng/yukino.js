import { expect, it, vi } from "vitest";
import {
  LitElement,
  createRoot,
  customElement,
  property,
} from "@yukino.js/lit-jsx";

@customElement("test-jsx-counter")
class Counter extends LitElement {
  @property() label = "";

  protected override render() {
    return <output>{this.label}</output>;
  }
}

it("compiles JSX fragments, class components and event handlers through the public entry", async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const onClick = vi.fn();
  const view = (label: string) => (
    <>
      <Counter label={label} />
      <button onClick={onClick}>Update</button>
    </>
  );

  try {
    root.render(view("initial"));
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
