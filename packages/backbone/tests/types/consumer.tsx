import { computed, signal, View, ViewFrame, type Component, type JSX } from "@yukino.js/backbone";
import type { JSX as PreactJSX } from "preact";

const checked = signal(false);
const label = signal("label");
const style: PreactJSX.CSSProperties = { color: "red", marginTop: "1rem" };
const onInput: PreactJSX.InputEventHandler<HTMLInputElement> = (event) => {
  checked.value = event.currentTarget.checked;
};

const Toggle: Component<{ name: string }> = ({ name }) => (
  <input
    name={name}
    type="checkbox"
    style={computed(() => style)}
    checked={checked}
    onInput={onInput}
    on:focus={(event) => event.currentTarget.select()}
    ref={(element) => element?.select()}
    aria-checked={checked}
    data-label={label}
  />
);

export const tree: JSX.Element = (
  <>
    <Toggle name="a" key={1} />
    <svg viewBox="0 0 20 20">
      <circle strokeWidth={signal(2)} ref={(element) => element?.getTotalLength()} />
    </svg>
    <math>
      <mi>x</mi>
    </math>
    <user-card style={style}>{label}</user-card>
  </>
);

// @ts-expect-error checked requires a boolean
<input checked={label} />;
// @ts-expect-error Preact's button types are literal types
<button type="invalid-mode" />;
// @ts-expect-error event callbacks receive the input element
<input onInput={(event) => event.currentTarget.href} />;
// @ts-expect-error no HTML injection API
<div dangerouslySetInnerHTML={{ __html: "unsafe" }} />;
// @ts-expect-error ref is typed to the tag
<input ref={(element: HTMLAnchorElement | null) => element?.focus()} />;
// @ts-expect-error unsupported child
<div>{signal({ name: "object" })}</div>;
// @ts-expect-error required component props
<Toggle />;
// @ts-expect-error invalid style entry
<div style={{ color: false }} />;

class Greeting extends View<{ name: string }> {
  protected render() {
    return <p>{this.props.name}</p>;
  }
}
const frame = new ViewFrame(document.body);
void frame.mount(Greeting, { name: "Ada" });
// @ts-expect-error mount checks props inferred from the view
void frame.mount(Greeting, { name: 1 });
