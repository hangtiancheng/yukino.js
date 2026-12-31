/** @jsxImportSource @yukino.js/backbone/vdom */
import type { VNode } from "preact";
import { Renderer, useSignal, type Component } from "@yukino.js/backbone";
import { RouterProvider, createMemoryRouter } from "@yukino.js/backbone/router";
import type { JSX } from "@yukino.js/backbone/vdom";

const Counter: Component<{ start: number }> = ({ start }) => {
  const count = useSignal(start);
  return (
    <button
      on:click={(event) => {
        event.currentTarget.focus();
        count.value++;
      }}
    >
      {count}
    </button>
  );
};
const view: VNode = <Counter start={1} />;
const router = createMemoryRouter([{ path: "/", element: view }]);
const root: JSX.Element = <RouterProvider router={router} />;
new Renderer(document.body).render(root);
// @ts-expect-error Virtual JSX is a VNode, never a mounted DOM element.
view.focus();
// @ts-expect-error Component props remain required.
<Counter />;
// @ts-expect-error Native event targets retain their tag-specific type.
<button onClick={(event) => event.currentTarget.href} />;
