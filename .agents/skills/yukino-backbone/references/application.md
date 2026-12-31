# Function components, routing and stores

## Component ownership

Use `renderer.render(<Page {...props} />)`. Call `renderer.clear()` to release the tree.
Await `renderer.whenReady()` for scheduled renders and current tasks. The renderer accepts
an optional second argument `{ onError }` for asynchronous errors.

Call hooks in a consistent order. The task scheduler needs a runtime with `Promise.withResolvers`. Use `useSignal(initial)` for local state,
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

Use `useSyncExternalStore(subscribe, getSnapshot)` to consume other immutable snapshots.
Pass stable functions so the subscription can be retained across renders.

See `src/renderer.ts`, `src/hooks.ts`, `src/router.tsx` and `src/store.ts`.
Run the lifecycle, router and store tests after changing these APIs.
