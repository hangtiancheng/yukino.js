# JSX rendering and signals

The implementation spans `src/jsx-runtime.ts`, `src/jsx-types.ts`,
`src/dom-nodes.ts`, `src/dom-bindings.ts`, `src/document.ts`, `src/renderer.ts`, and `src/reactivity.ts`. The focused tests are
`tests/rendering.test.tsx`, `tests/reconciliation.test.tsx`, and `tests/signals.test.tsx`.

## Choosing the reactive scope

- Pass a signal directly as a child or supported attribute to update that DOM binding in isolation. Use `computed` from the package root for derived bindings or a fragment or list that changes independently.
- Read `.value` inside `View.render()` when the view structure depends on that value. The view coalesces tracked changes into a microtask. A normal function component executes when its JSX is evaluated and inherits the surrounding tracking scope.
- Use `renderer.render(() => ...)` when a standalone renderer should re-evaluate JSX after tracked reads. Use `renderer.render(content)` for already constructed content. Both forms support direct signal bindings.
- Create JSX in the rendering callback when targeting another document. The renderer and view supply the target document, and `computed` captures that document when created inside that scope.

```tsx
import { computed, Renderer, signal } from "@yukino.js/backbone";

function mountCounter(root: Element): () => void {
  const count = signal(0);
  const renderer = new Renderer(root);
  renderer.render(() => (
    <button
      type="button"
      aria-label={computed(() => `Count ${count.value}`)}
      onClick={() => count.value++}
    >
      {count}
    </button>
  ));
  return () => renderer.clear();
}
```

## DOM identity and bindings

- Use stable `string` or `number` keys for reordered siblings. Duplicate keys and repeated references to the same sibling node throw. A keyed function component can render one DOM node or one signal region. Use a wrapper element when keying a component with several roots. The package exports `createElement` for transforms that emit it when a key follows a prop spread.
- Unkeyed children reconcile by position. JSX-created elements can be reused when tag, namespace, custom-element `is` value, and outlet ownership match. Supply existing DOM nodes in the correct namespace to retain their identity.
- A callback `ref` receives the mounted element and later `null` on removal or replacement of the callback. Prefer stable callbacks when the ref installation owns a resource. The renderer disposes removed signal subscriptions and refs.
- `onClick`, `onDoubleClick`, and `onClickCapture` bind native events in the expected phase. `on:click` uses an explicit event name. `onGotPointerCapture` and `onLostPointerCapture` name native events themselves.
- `style` accepts CSS text, a Preact CSS properties object, or a signal of either form. Include units in strings such as `"12px"`. Numeric values are serialized verbatim. Text children are rendered as text nodes. JSX supports DOM nodes, fragments, arrays, signals and scalar children, with nullish values and booleans treated as empty children.

## Attributes and forms

`property-information` resolves HTML and SVG aliases, and `web-namespaces`
supplies DOM namespace identifiers. Static values and signals share resolution.
For example `className` maps to `class`, `strokeWidth` to `stroke-width`, and
`viewBox` keeps its SVG spelling. `aria-*` and `data-*` serialize boolean
values as strings. Ordinary boolean attributes use presence, and nullish values
remove attributes. XML, XLink, and XMLNS attributes use namespaced DOM methods.
MathML preserves its own attribute names. Shared tag names infer their namespace
from their parent, and children of SVG `foreignObject` can use HTML controls.

HTML form bindings also synchronize properties such as `value`, `checked`,
and `selected`. Use `value` or `checked` for controlled fields and
`defaultValue` or `defaultChecked` for defaults. Select values apply after
option children, including when a reactive option region changes. When debugging
forms, inspect live properties and serialized attributes separately.
