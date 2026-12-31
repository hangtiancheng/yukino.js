# JSX rendering and signals

The implementation spans `src/jsx-runtime.ts`, `src/jsx-types.ts`,
`src/dom-nodes.ts`, `src/dom-bindings.ts`, `src/document.ts`, `src/renderer.ts`, `src/reactivity.ts`, `src/hooks.ts` and `src/component.ts`. The focused tests are
`tests/rendering.test.tsx`, `tests/reconciliation.test.tsx`, and `tests/signals.test.tsx`.

## Choosing the reactive scope

- Pass a signal directly as a child or supported attribute to update that DOM binding in isolation. Use `computed` from the package root for derived bindings or a fragment or list that changes independently.
- Read `.value` in a function component when its structure depends on that value. Each mounted component has its own tracking scope. Changes are batched in a microtask and applied parent first. Use `await renderer.whenReady()` before asserting the result.
- Use `renderer.render(() => ...)` when a standalone renderer should re-evaluate JSX after tracked reads. Use `renderer.render(content)` for already constructed content. Both forms support direct signal bindings.
- Create JSX in the rendering callback when targeting another document. The renderer and component supply the target document, and `computed` captures that document when created inside that scope.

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

- Use stable `string` or `number` keys for reordered siblings. Duplicate keys and repeated references to the same sibling node throw. Keyed components can return multiple nodes. Equal props skip component evaluation. The package exports `createElement` for transforms that emit it when a key follows a prop spread.
- Unkeyed children reconcile by position. JSX-created elements can be reused when tag, namespace, and custom-element `is` value match. Supply existing DOM nodes in the correct namespace to retain their identity.
- Use a Preact ref object or callback. A callback receives the mounted element and can return a cleanup function. Otherwise it receives `null` on removal or replacement. A moved object ref stays attached to the new element during sibling cleanup. Prefer stable callbacks when the ref installation owns a resource. The renderer disposes removed signal subscriptions and refs.
- `onClick`, `onDoubleClick`, and `onClickCapture` bind native events in the expected phase. `on:click` uses an explicit event name. `onGotPointerCapture` and `onLostPointerCapture` name native events themselves.
- `style` accepts CSS text, a Preact CSS properties object, or a signal of either form. Include units in strings such as `"12px"`. Numeric values are serialized verbatim. Individual CSS values can be signals. Text children are rendered as text nodes. JSX supports DOM nodes, fragments, arrays, signals and scalar children, with nullish values and booleans treated as empty children.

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
`defaultValue` or `defaultChecked` for defaults. Omitting indeterminate clears the mixed state on a reused input. Select values apply after
option children, including when a reactive option region changes. When debugging
forms, inspect live properties and serialized attributes separately.

## Profiling and module refresh

Use `<Profiler id="cart" onRender={report}>` for per-component render times inside a subtree. Use `observePerformance(listener)` to sample render, commit, effect, dispose and
binding times. Call the returned function to unsubscribe. Signal names appear
in binding events. Keep profiling callbacks free of state writes.

Configure Vite 8 with the default plugin from `@yukino.js/backbone/react` or
webpack 5 with `new BackbonePlugin()` from `@yukino.js/backbone/webpack` and
dev server HMR. Keep runtime exports in component files limited to PascalCase
functions and default functions. Changed component bodies trigger local refresh.
Hook signature changes reset state. Mixed exports propagate to the importer.
See `src/transform.ts`, `src/hmr.ts`, `tests/plugins.test.ts` and `tests/hmr.test.tsx`.
