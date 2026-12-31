# @yukino.js/backbone

A browser-only ESM framework with function components, DOM JSX and Preact Signals. Set `jsx` to `"react-jsx"` or `"react-jsxdev"` and `jsxImportSource` to `"@yukino.js/backbone"` in TypeScript.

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

Use `ComponentProps<"input">` or `ComponentProps<typeof Counter>` to derive wrapper props. `JSX` includes Preact event types, typed refs, HTML, SVG and MathML attributes adapted for DOM children and signal bindings. `PreactJSX` exposes Preact's original namespace. Individual CSS entries accept signals, for example `style={{ color, opacity }}`.

In the default direct DOM mode, pass signals as children or attributes to update just those bindings synchronously. Use `batch` to group writes. Reading `.value` while rendering JSX schedules that component when the value changes. Updates run parent first in a microtask. Await `renderer.whenReady()` in tests. A standalone `renderer.render(() => ...)` factory tracks reads synchronously. Function components inside it still have independent lifetimes.

Component identity follows the function and sibling key or position. Equal props skip rendering. Use immutable updates and stable keys, including for components returning several nodes. Function JSX is evaluated at mount. Use the renderer to attach components and bindings to the DOM.

## Installation and runtime

Install `@yukino.js/backbone` with pnpm. The runtime uses ES modules, DOM APIs and `Promise.withResolvers`. Use a browser that provides those APIs. The optional build integrations use Vite 8 or webpack 5. Import the runtime from the package root and configure automatic JSX with `jsxImportSource` set to `@yukino.js/backbone`.

Keep form fields controlled through their live properties. Removing `indeterminate` from a reused input clears the mixed state. When transferring a ref object between siblings, the new owner retains it until that owner unmounts.

## Rendering cost

By default, intrinsic JSX tags create real DOM nodes immediately. The default renderer has no virtual DOM. On a component update, the renderer compares the new nodes with the mounted tree and patches compatible elements in place. Stable keys preserve identity during moves, including components that return multiple siblings.

For frequently changing text, pass a signal directly as the element's only child. The renderer updates one text node and allocates a child rendering scope only when it needs to handle structured content. Mixed children use boundary markers to isolate each reactive range. Adding or removing siblings after the same leading signal preserves its mounted children. Treat the markers as internal details.

For large lists, retain each item's JSX element if its dynamic fields are signal bindings. Return the elements in the new order from a computed signal. This avoids recreating unchanged subtrees. Use a separate element for each item and release cached elements when their items are removed.

See [the keyed benchmark guide](BENCHMARK.md) for local comparisons with React Hooks and Vue.

## Hooks and profiling

Call hooks in a consistent order. `useSignal` and `useRef` retain local state. `useMemo` and `useCallback` compare explicit dependencies with `Object.is`. `useComputed` creates a derived signal. Provide a dependency list to reuse it across renders and include non-signal inputs captured by its closure.

`useEffect` runs after the DOM commit. Its cleanup runs before replacement and on unmount. Use `[]` for mount lifetime or omit the list for every commit. `useSignalEffect` also tracks signals read in the callback. `useAbortSignal()` returns a component-owned abort signal. `useTask(async signal => { ... }, [id])` starts abortable work after commit. Readiness waits for current tasks, including work started by child components. Pass `{ onError }` as the second argument to `Renderer` for errors from scheduled renders and tasks. Use `createContext(defaultValue)`, `<Context.Provider value={value}>` and `useContext(Context)` for subtree data.

```ts
import { observePerformance } from "@yukino.js/backbone";

const stop = observePerformance(({ phase, name, startTime, duration, failed }) => {
  console.log(phase, name, startTime, duration, failed);
});
// Call stop() to unsubscribe.
```

Events cover render, commit, effect, binding and dispose. Times are in milliseconds and commits include nested work. Name signals with `signal(0, { name: "count" })`. With no observers the framework skips clock reads.

Use `useId()` for stable DOM IDs. `useSyncExternalStore(subscribe, getSnapshot)` bridges external data sources. Use stable functions and immutable snapshots. A `<Profiler id="cart" onRender={report}>` calls `report(id, phase, duration, startTime, componentName)` for each descendant component render. The phase is `"mount"` or `"update"`. Use the global observer for DOM binding and commit costs.

## SWR

Import `useSWR` from `@yukino.js/backbone/swr`. TanStack Query Core shares cached data and in-flight requests by key. Return a value or a promise and forward the supplied abort signal to your transport.

```tsx
import { useSWR } from "@yukino.js/backbone/swr";

function Title({ id }: { id: number | null }) {
  const { data, error, isValidating, revalidate } = useSWR(
    id === null ? null : ["/api/notes", id],
    async ([url, id], signal) => {
      const response = await fetch(`${url}/${id}`, { signal });
      if (!response.ok) throw new Error(response.statusText);
      return response.text();
    },
    { staleTime: 30_000 },
  );
  return (
    <section aria-busy={isValidating}>
      <h1>{data}</h1>
      {error.value != null && (
        <button onClick={() => void revalidate().catch(console.error)}>Retry</button>
      )}
    </section>
  );
}
```

A string key is equivalent to a single-element array. Include all request inputs in a JSON-serializable key. Pass `null` to pause. Cached content stays visible during refresh and after a failed refresh. `data`, `error`, `isLoading` and `isValidating` are read-only signals. `isLoading` covers the initial load. `isValidating` includes background requests. Use `await mutate(valueOrUpdater)` to cancel pending reads and update the cache. `await revalidate()` explicitly fetches fresh data and rejects on failure.

Stale entries refresh on mount, focus and reconnect. Options include `staleTime` and `refreshInterval` in milliseconds, `retry`, `revalidateOnFocus` and `revalidateOnReconnect`. By default entries are stale immediately, retries and polling are off. Pass a separate `client: new QueryClient()` per cache scope, created outside render, to isolate sessions. `renderer.whenReady()` does not wait for background queries.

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

Use `lazy: () => import("./note.js")` for a route module exporting `Component` and optional data functions. `createRoutesFromElements(<Route ... />)` also builds the array accepted by a data router. Links resolve relative to the matched route. Set `relative="path"` to resolve by URL segment. With a basename, `useLocation().pathname` is relative to the application root.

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

Keep the mount in `main.tsx` and export `App` from a separate component module. The plugin accepts component updates without rerunning the entry, so the root needs no `import.meta.hot.dispose()` handler. Editing the entry itself reloads the page. Call `renderer.clear()` when your application explicitly unmounts the root.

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

### Optional virtual DOM

Both plugins accept `vaporMode`. It defaults to `false`, which selects direct DOM JSX and keeps the Preact virtual DOM renderer out of the application bundle. Set it to `true` to let Preact reconcile virtual nodes.

| Build   | Direct DOM (default)   | Preact virtual DOM                        |
| ------- | ---------------------- | ----------------------------------------- |
| Vite    | `backbone()`           | `backbone({ vaporMode: true })`           |
| webpack | `new BackbonePlugin()` | `new BackbonePlugin({ vaporMode: true })` |

Keep importing `Renderer`, hooks and signals from `@yukino.js/backbone`. The plugin selects the renderer and JSX runtime together at build time. Set TypeScript's `jsxImportSource` to `"@yukino.js/backbone/vdom"` when enabled so JSX expressions are typed as Preact VNodes. Restore `"@yukino.js/backbone"` when disabling the option. Restart the development server after switching modes.

In virtual mode use refs to access mounted elements. Raw DOM nodes as children require direct mode. The first render replaces existing content in the root. Subsequent renders reuse compatible nodes, including inputs whose attributes switch between signals and plain values. Preact batches component and signal updates together. Await `renderer.whenReady()` before reading the updated DOM. Backbone hooks, Signals, the router, stores and SWR keep their usual imports.

The initial `render()` call throws synchronous errors directly. A scheduled render failure calls the renderer's `onError` handler and rejects `whenReady()`. If an existing component fails while evaluating its own update, its last committed output stays visible and a later signal change can retry it. If mounting a new descendant fails during an update, the virtual renderer clears the failed tree. Call `renderer.render(...)` again to show a fallback or retry.

## Entry points and migration

Mount one `Renderer` per DOM root and nest components directly. This replaces `boot`, `ViewFrame` and frame hooks. Move hash routes to `/router` using `HashRouter` or `createHashRouter`. Import `Outlet` from that entry. Replace shared `State` with signals or a Zustand store from `/store`. Use the native URL and DOM APIs for paths, parameters and selectors. Import `ServiceClient`, `ServiceQueue` and their types from `/service` for registered requests and ordered batches.

See the [rendering](https://github.com/hangtiancheng/yukino.js/blob/main/.agents/skills/yukino-backbone/references/rendering.md), [application](https://github.com/hangtiancheng/yukino.js/blob/main/.agents/skills/yukino-backbone/references/application.md) and [service](https://github.com/hangtiancheng/yukino.js/blob/main/.agents/skills/yukino-backbone/references/services.md) guides. Run `pnpm check` for types, lint, formatting, coverage, browser declaration tests in both JSX modes and Vite and webpack integration tests.
