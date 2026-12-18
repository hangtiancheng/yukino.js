# Application, view lifecycle, and routing

## Mounting and ownership

`boot({ root, routes, view, state, onError })` mounts a root view and starts a
router. `root` accepts an element or an element ID such as `"app"`. The default
root view calls the matched route's `render(location)`. A custom root view
receives `RouteLocation` as props and can delegate to `this.props.route`.
`app.whenReady()` waits for current view initialization and pending renders,
including nested outlets. Use it in tests before asserting after a mount or
navigation. `app.destroy()` stops the router and tears down the root frame.

Inside a class view, implement `protected override render()` and optionally
`protected override init()`. `init` may return a promise. `this.signal` is the
view's `AbortSignal`. Pass it to cancelable async work and use `guardCallback` to
ignore callbacks after a newer render or teardown. Store disposable resources
with `capture(key, value, dispose)`. A replacement releases the old resource,
and a fourth argument of `{ lifetime: "render" }` scopes cleanup to the next render.

Render nested class views with `<this.Outlet view={ChildView} props={...} />`.
Use `View<Props, AppData>` for both parent and child when sharing typed state.
An outlet owns a host element and mounts a child frame beneath it. Child frames
share the parent's state, router, and error handler. The same class at a reused
host receives updated props. Removing the host tears down the child frame.

`ViewFrame.mount(ViewClass, props)` returns the mounted instance or
`undefined` if superseded. `frame.invoke(ViewClass, callback)` runs the callback
after the matching view is ready if it is still mounted. `unmount()` clears
the current view and allows another mount. Use `frame.find(idOrElement)` to locate a frame. `destroy()` retires the frame.

## Hash routes and parameters

- Define `routes` as an exact path lookup, with each entry exposing `render(location)` and optional `title`. Use `defaultPath`, `defaultRoute`, `fallbackRoute`, and `rewrite(path, params)` to select the relevant route. `hashPrefix` defaults to `#` and starts with `#` when customized.
- `router.navigate("/notes", { params: { filter: "open" } })` navigates to `#/notes?filter=open` with the default prefix. Passing only a parameter record updates the current path. `replace: true` replaces the history entry. `silent: true` updates the location and signals without the `change` event or title update. The default root view updates through `change`.
- `location.query` describes the outer browser path and query, and `location.hash` describes the hash path and query. `location.params` merges them with hash parameters taking precedence. A blank hash value masks an outer query value. `location.get(key, fallback)` preserves explicitly blank values.
- `router.on("change", ...)` receives path and route identity flags and a map of changed parameters. Parameter updates keep the root view instance while a different rendered route object remounts it. The `lastChange` property exposes the latest emitted change. Use `router.select(location => ...)` for a derived signal or `router.snapshot()` with `router.subscribe(listener)` for snapshot-based consumers.
- Call `navigation.defer()` synchronously from `beforeNavigate` to defer navigation, then call `resume()` or `cancel()`. A newer navigation supersedes the pending one. For a view-owned confirmation on navigation and page unload, use `this.confirmNavigation(message, shouldConfirm)`.

## State

Pass `new State<AppData>(initial)` into `boot` or a standalone `ViewFrame`.
Views access it through `this.frame.state`. `patch(partial)` applies a shallow
patch and emits a typed change with keys, previous snapshot, and current
snapshot. Use immutable updates for nested data so reference changes are
observable. `select(key)` returns a per-key signal, `get(key)` tracks that field
when called in a reactive scope, and `snapshot()` tracks the entire state.
`retain(keys)` returns an idempotent release callback. Releasing the last
retainer removes those keys from shared state.

See `src/application.ts`, `src/view.ts`, `src/view-frame.ts`, `src/router.ts`,
and `src/state.ts`. Run the focused tests in `tests/application.test.tsx`,
`tests/view-lifecycle.test.tsx`, `tests/router.test.ts`, and `tests/core.test.ts`.
