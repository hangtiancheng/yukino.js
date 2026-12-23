import { computed, signal, ViewFrame, type Component, type JSX } from "@yukino.js/backbone";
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
      <circle
        strokeWidth={signal(2)}
        ref={(element) => {
          element?.getTotalLength();
        }}
      />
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

function Greeting({ name }: { name: string }) {
  return <p>{name}</p>;
}
const frame = new ViewFrame(document.body);
void frame.mount(Greeting, { name: "Ada" });
// @ts-expect-error mount checks props inferred from the view
void frame.mount(Greeting, { name: 1 });

import {
  useRef,
  useSignal,
  type PropsWithChildren,
  type ComponentProps,
  type RefObject,
  type PreactJSX as DOM,
  Outlet,
} from "@yukino.js/backbone";
import {
  createMemoryRouter,
  RouterProvider,
  MemoryRouter,
  Route,
  Routes,
  useParams,
} from "@yukino.js/backbone/router";
import { create, createStore, useStore, subscribeWithSelector } from "@yukino.js/backbone/store";

const useCount = create<{ count: number }>()(() => ({ count: 0 }));
const store = createStore(subscribeWithSelector(() => ({ text: "hello" })));
store.subscribe(
  (state) => state.text,
  (text) => text.toUpperCase(),
);
function Page({ children }: PropsWithChildren) {
  const ref: RefObject<HTMLInputElement> = useRef<HTMLInputElement | null>(null);
  const title = useStore(store, (s) => s.text);
  const styles: JSX.CSSProperties = { display: "block" };
  const click: DOM.MouseEventHandler<HTMLInputElement> = (e) => e.currentTarget.select();
  const id = useParams<"id">().id;
  const props: ComponentProps<"input"> = {
    ref,
    title,
    style: styles,
    onClick: click,
    value: useSignal(useCount((s) => s.count)),
  };
  return (
    <section>
      {children}
      {id}
      <input {...props} />
    </section>
  );
}
const router = createMemoryRouter([
  {
    path: "/",
    children: [
      { path: "items/:id", Component: Page, loader: ({ params }) => params["id"] ?? null },
    ],
  },
]);
<RouterProvider router={router} />;
<MemoryRouter initialEntries={["/"]}>
  <Routes>
    <Route path="/" element={<Page />} />
  </Routes>
</MemoryRouter>;
// @ts-expect-error wrong component props
<Outlet component={Greeting} props={{ name: 1 }} />;
// @ts-expect-error unknown state
useCount((s) => s.missing);
// @ts-expect-error unknown field
store.setState({ missing: true });
// @ts-expect-error class components are unsupported
import { View } from "@yukino.js/backbone";
void View;

const bound = create<{ title: string }>()(subscribeWithSelector(() => ({ title: "hello" })));
bound.subscribe(
  (s) => s.title,
  (title) => title.toLowerCase(),
);
class ClassComponent {
  render() {
    return null;
  }
}
// @ts-expect-error only function components are valid JSX types
<ClassComponent />;

import { createElement } from "@yukino.js/backbone";
import { jsxDEV } from "@yukino.js/backbone/jsx-dev-runtime";
createElement("input", { checked, onInput: (e) => e.currentTarget.select() });
jsxDEV("button", { onClick: (e) => (e.currentTarget.disabled = true) }, undefined, false, {}, null);
// @ts-expect-error intrinsic JSX factory rejects invalid values
createElement("input", { checked: label });
// @ts-expect-error factory checks component props
createElement(Greeting, { name: 1 });
