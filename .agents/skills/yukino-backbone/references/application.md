# Function components, routing and stores

## Component ownership

Render `<Page {...props} />` with a `Renderer` or call `await frame.mount(Page, props)`.
The result of mount is false when superseded. `frame.unmount()` allows a new mount.
`frame.destroy()` retires the frame. Use `renderer.clear()` for direct rendering.

Call hooks in a consistent order. Use `useSignal(initial)` for local state,
`useComputed(read, deps)` for derived signals, `useRef(initial)` for mutable
values and `useMemo` or `useCallback` with explicit dependency lists.
`useEffect(setup, deps)` runs after commit. Return a disposer for replacement
and unmount. Pass `[]` for a mount effect. `useSignalEffect` tracks reactive reads
in its callback. Use `useAbortSignal()` for component lifetime and
`useTask(async signal => { ... }, [id])` for cancelable asynchronous work.

## Router and store entry points

Import `createBrowserRouter`, `createHashRouter` or `createMemoryRouter` and
`RouterProvider` from `@yukino.js/backbone/router` for data routing. Supply
a route array with `path`, `Component` or `element`, optional `children`,
`loader`, `action` and `errorElement` or `ErrorBoundary`. Use `request.signal`
in loaders. Await `router.navigate()` for data navigation. Dispose a router
created outside JSX when its owner is destroyed.

For declarative routes, nest `Routes` and `Route` under `BrowserRouter`,
`HashRouter` or `MemoryRouter`. Use the router entry's `Outlet` to render
nested matches. Import `Link`, `useNavigate`, `useLocation`, `useParams` and
`useSearchParams` from the same entry. Use `useLoaderData`, `useActionData`
and `useRouteError` within matched data routes.

Import `create` or `createStore` from `@yukino.js/backbone/store`. Use
`create<T>()(initializer)` for a bound store, then call `useCart(selector)`
inside a function component or bind `useCart.select(selector)` directly in JSX.
Use `useStore(store, selector)` for vanilla stores. Pass `shallow` as the
equality function for object selections. Call the unsubscribe function returned
by `store.subscribe` for manual subscriptions.

## Integrated hash application

`boot({ root, routes, component, state, onError })` starts a hash router and
mounts a function receiving `RouteLocation`. The default component renders
the matched route. Use `useFrame<AppData>()` for frame access. The package
root's `<Outlet component={Child} props={...} />` mounts a separate child
frame sharing state and router. Use normal JSX for other component nesting.
`app.whenReady()` waits for pending renders and tasks including child frames.
`app.destroy()` stops routing and tears down the root.

## Hash routes and parameters

- Define `routes` as an exact path lookup, with each entry exposing `render(location)` and optional `title`. Use `defaultPath`, `defaultRoute`, `fallbackRoute`, and `rewrite(path, params)` to select the relevant route. `hashPrefix` defaults to `#` and starts with `#` when customized.
- `router.navigate("/notes", { params: { filter: "open" } })` navigates to `#/notes?filter=open` with the default prefix. Passing only a parameter record updates the current path. `replace: true` replaces the history entry. `silent: true` updates the location and signals without the `change` event or title update. The default root component updates through `change`.
- `location.query` describes the outer browser path and query, and `location.hash` describes the hash path and query. `location.params` merges them with hash parameters taking precedence. A blank hash value masks an outer query value. `location.get(key, fallback)` preserves explicitly blank values.
- `router.on("change", ...)` receives path and route identity flags and a map of changed parameters. Parameter updates keep the root component state while a different rendered route object remounts it. The `lastChange` property exposes the latest emitted change. Use `router.select(location => ...)` for a derived signal or `router.snapshot()` with `router.subscribe(listener)` for snapshot-based consumers.
- Call `navigation.defer()` synchronously from `beforeNavigate` to defer navigation, then call `resume()` or `cancel()`. A newer navigation supersedes the pending one. For a component-owned confirmation on navigation and page unload, use `useConfirmNavigation(message, shouldConfirm)`.

## State

Pass `new State<AppData>(initial)` into `boot` or a standalone `ViewFrame`.
Components access it through `useFrame<AppData>().state`. `patch(partial)` applies a shallow
patch and emits a typed change with keys, previous snapshot, and current
snapshot. Use immutable updates for nested data so reference changes are
observable. `select(key)` returns a per-key signal, `get(key)` tracks that field
when called in a reactive scope, and `snapshot()` tracks the entire state.
`retain(keys)` returns an idempotent release callback. Releasing the last
retainer removes those keys from shared state.

See `src/application.ts`, `src/view-frame.ts`, `src/hash-router.ts`, `src/router.tsx`,
`src/state.ts` and `src/store.ts`. Run the application, lifecycle, router and store tests.
