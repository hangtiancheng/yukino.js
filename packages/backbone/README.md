# @yukino.js/backbone

A browser-only ESM framework with function components, DOM JSX, Preact Signals, routing and stores. Set `jsx` to `"react-jsx"` or `"react-jsxdev"` and `jsxImportSource` to `"@yukino.js/backbone"` in TypeScript.

```tsx
import { Renderer, useSignal, useComputed } from "@yukino.js/backbone";

function Counter({ initial }: { initial: number }) {
  const count = useSignal(initial);
  const title = useComputed(() => `Count ${count.value}`, [count]);
  return (
    <button title={title} onClick={() => count.value++}>
      {count}
    </button>
  );
}

const renderer = new Renderer(document.getElementById("app")!);
renderer.render(<Counter initial={0} />);
// Call renderer.clear() when the host is removed.
```

Pass signals as children or attributes to update just those bindings synchronously. Use `batch` to group writes. Reading `.value` while rendering JSX schedules that component when the value changes. Updates run parent first in a microtask. Await `renderer.whenReady()` in tests. A standalone `renderer.render(() => ...)` factory tracks reads synchronously. Function components inside it still have independent lifetimes.

Component identity follows the function and sibling key or position. Equal props skip rendering. Use immutable updates and stable keys, including for components returning several nodes. Function JSX is evaluated at mount. Use the renderer to attach components and bindings to the DOM.

## Hooks and profiling

Call hooks in a consistent order. `useSignal` and `useRef` retain local state. `useMemo` and `useCallback` compare explicit dependencies with `Object.is`. `useComputed` creates a derived signal. Provide a dependency list to reuse it across renders and include non-signal inputs captured by its closure.

`useEffect` runs after the DOM commit. Its cleanup runs before replacement and on unmount. Use `[]` for mount lifetime or omit the list for every commit. `useSignalEffect` also tracks signals read in the callback. `useAbortSignal()` returns a component-owned abort signal. `useTask(async signal => { ... }, [id])` starts abortable work after commit. Readiness waits for current tasks, including nested frames. Use `createContext(defaultValue)`, `<Context.Provider value={value}>` and `useContext(Context)` for subtree data.

```ts
import { observePerformance } from "@yukino.js/backbone";

const stop = observePerformance(({ phase, name, startTime, duration, failed }) => {
  console.log(phase, name, startTime, duration, failed);
});
// Call stop() to unsubscribe.
```

Events cover render, commit, effect, binding and dispose. Times are in milliseconds and commits include nested work. Name signals with `signal(0, { name: "count" })`. With no observers the framework skips clock reads.

## Router

The `/router` entry uses the framework-independent core of React Router. Choose `createBrowserRouter`, `createHashRouter` or `createMemoryRouter` for data routes. Browser history requires the server to serve the app on direct visits to client routes. The caller owns the router and calls `router.dispose()` at teardown.

```tsx
import { Renderer } from "@yukino.js/backbone";
import {
  createBrowserRouter,
  Link,
  Outlet,
  RouterProvider,
  useLoaderData,
} from "@yukino.js/backbone/router";

function Layout() {
  return (
    <main>
      <Link to="/notes/42">Open</Link>
      <Outlet />
    </main>
  );
}
function Note() {
  return <h1>{useLoaderData<{ title: string }>().title}</h1>;
}
const router = createBrowserRouter([
  {
    path: "/",
    Component: Layout,
    children: [
      {
        path: "notes/:id",
        Component: Note,
        loader: ({ params, request }) =>
          fetch(`/api/notes/${params.id}`, { signal: request.signal }),
        errorElement: <p>Could not load the note</p>,
      },
    ],
  },
]);
const renderer = new Renderer(document.getElementById("app")!);
renderer.render(<RouterProvider router={router} fallbackElement="Loading…" />);
```

Use `action` with `router.navigate(path, { formMethod: "post", formData })`. Read results with `useActionData`, pending status with `useNavigation`, and loader or action failures with `useRouteError` in the route's `ErrorBoundary`. Await `router.navigate()` for data navigation before waiting for component work.

For declarative routing, use `BrowserRouter`, `HashRouter` or `MemoryRouter`. These components own their history and clean up automatically.

```tsx
import { MemoryRouter, Route, Routes, useParams } from "@yukino.js/backbone/router";

function Item() {
  return <p>{useParams<"id">().id}</p>;
}
function App() {
  return (
    <MemoryRouter initialEntries={["/items/42"]}>
      <Routes>
        <Route path="/items/:id" Component={Item} />
        <Route path="*" element={<p>Missing</p>} />
      </Routes>
    </MemoryRouter>
  );
}
```

## Store

`/store` uses Zustand vanilla and exposes its middleware. Use `createStore` with `useStore(store, selector)` for standalone stores or `create` for a callable store. Selectors compare values with `Object.is` by default. Pass `shallow` for object or array selections. A bound store also exposes `getState`, `getInitialState`, `setState`, `subscribe` and signal selectors.

```tsx
import { create } from "@yukino.js/backbone/store";

const useCount = create<{ count: number; increment(): void }>()((set) => ({
  count: 0,
  increment: () => set((state) => ({ count: state.count + 1 })),
}));
const count = useCount.select((state) => state.count);
function Button() {
  const increment = useCount((state) => state.increment);
  return <button onClick={increment}>{count}</button>;
}
```

## Builds and refresh

Use the Backbone plugin in place of `@vitejs/plugin-react` in Vite 8.

```ts
import { defineConfig } from "vite";
import backbone from "@yukino.js/backbone/react";

export default defineConfig({ plugins: [backbone()] });
```

For webpack 5 use an ESM config. The plugin installs a JSX and TypeScript loader. Enable the dev server's HMR transport for live updates.

```js
import BackbonePlugin from "@yukino.js/backbone/webpack";

export default {
  mode: "development",
  plugins: [new BackbonePlugin()],
  devServer: { hot: true },
};
```

Both plugins accept `include` and `exclude` regular expressions and `refresh: false`. Development refresh recognizes PascalCase function declarations and function variables, including named exports, aliases and default functions. Keep component exports together. Mixed runtime exports propagate the update to importers. Changes to shared module code may refresh every local component. A changed hook signature resets the component subtree. For compatible edits, signals and refs survive and memoized values and effects refresh. Production builds omit registration.

## Migration

Replace `extends View` with a function receiving props. Move initialization to hooks. Use `boot({ root, component: Page, routes })` for the integrated hash application, or mount a function with `frame.mount(Page, props)`. The result is a boolean indicating whether the mount is current. `useFrame<AppData>()` accesses shared state and routing inside a frame. Ordinary nesting uses JSX. The root package's `<Outlet component={Page} props={props} />` creates a dedicated child frame. Import the separate route outlet from `/router` for nested routes.

See the [rendering](skills/yukino-backbone/references/rendering.md), [application](skills/yukino-backbone/references/application.md) and [service](skills/yukino-backbone/references/services.md) guides. Run `pnpm check` for types, lint, formatting, tests with coverage, builds and browser declaration tests for both JSX modes.
