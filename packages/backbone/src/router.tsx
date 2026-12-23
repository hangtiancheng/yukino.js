import {
  createBrowserHistory,
  createHashHistory,
  createMemoryHistory,
  createRouter,
  matchRoutes,
  resolveTo,
  stripBasename,
  joinPaths,
  type Router,
  type RouterState,
  type AgnosticRouteObject,
  type AgnosticRouteMatch,
  type To,
  type RouterNavigateOptions,
  type History,
  type MemoryHistoryOptions,
  type BrowserHistoryOptions,
} from "@remix-run/router";
import type { ReadonlySignal } from "@preact/signals-core";
import { createContext, useContext, useEffect, useMemo, useComputed } from "./hooks.js";
import { externalSignal } from "./external.js";
import type { Child, Component, IntrinsicElements } from "./jsx-types.js";
import { fragments, invocations } from "./dom-nodes.js";
import { isSignal } from "./reactivity.js";

export {
  redirect,
  replace,
  generatePath,
  isRouteErrorResponse,
  matchPath,
  matchRoutes,
  resolvePath,
  createPath,
  parsePath,
  type Router,
  type RouterState,
  type Location,
  type Params,
  type To,
  type LoaderFunctionArgs,
  type ActionFunctionArgs,
  type RouterNavigateOptions,
} from "@remix-run/router";

interface Elements {
  Component?: Component;
  element?: Child;
  errorElement?: Child;
  ErrorBoundary?: Component;
}
export type RouteObject = AgnosticRouteObject & Elements & { children?: RouteObject[] | undefined };
type Options = BrowserHistoryOptions & { basename?: string };
type MemoryOptions = MemoryHistoryOptions & Options;

function dataRouter(history: History, routes: RouteObject[], { window, basename }: Options) {
  return createRouter({
    history,
    routes,
    ...(window && { window }),
    ...(basename && { basename }),
    future: { v7_prependBasename: true, v7_relativeSplatPath: true, v7_normalizeFormMethod: true },
    mapRouteProperties(route: RouteObject) {
      return { hasErrorBoundary: !!route.ErrorBoundary || route.errorElement !== undefined };
    },
  }).initialize();
}
export function createBrowserRouter(routes: RouteObject[], options: Options = {}) {
  return dataRouter(createBrowserHistory(options), routes, options);
}
export function createHashRouter(routes: RouteObject[], options: Options = {}) {
  return dataRouter(createHashHistory(options), routes, options);
}
export function createMemoryRouter(routes: RouteObject[], options: MemoryOptions = {}) {
  return dataRouter(createMemoryHistory(options), routes, options);
}

interface Routing {
  router: Router;
  state: ReadonlySignal<RouterState>;
}
interface Branch {
  match: AgnosticRouteMatch;
  outlet: Child;
  paths: string[];
}
const RoutingContext = createContext<Routing | undefined>(undefined);
const BranchContext = createContext<Branch | undefined>(undefined);

function useRouting() {
  const routing = useContext(RoutingContext);
  if (!routing) throw new Error("Missing router provider");
  return routing;
}
export function useRouter() {
  return useRouting().router;
}
function useSlice<T>(selector: (state: RouterState) => T) {
  const { state } = useRouting();
  return useComputed(() => selector(state.value), [state, selector]).value;
}
export function useLocation() {
  return useSlice((state) => state.location);
}
export function useNavigation() {
  return useSlice((state) => state.navigation);
}
export function useParams<Key extends string = string>() {
  return (useContext(BranchContext)?.match.params ?? {}) as Readonly<
    Record<Key, string | undefined>
  >;
}
function useRouteId() {
  const id = useContext(BranchContext)?.match.route.id;
  if (id === undefined) throw new Error("Data hooks require a matched data route");
  return id;
}
export function useLoaderData<T = unknown>() {
  const id = useRouteId();
  return useSlice((state) => state.loaderData[id] as T);
}
export function useActionData<T = unknown>() {
  const id = useRouteId();
  return useSlice((state) => state.actionData?.[id] as T | undefined);
}
export function useRouteError() {
  const id = useRouteId();
  return useSlice((state) => state.errors?.[id] as unknown);
}
export function Outlet() {
  return useContext(BranchContext)?.outlet;
}
function useResolve() {
  const { router } = useRouting();
  const paths = useContext(BranchContext)?.paths ?? [];
  return (to: To) =>
    resolveTo(
      to,
      paths,
      stripBasename(router.state.location.pathname, router.basename ?? "/") ?? "/",
    );
}
export function useNavigate() {
  const router = useRouter();
  const resolve = useResolve();
  return (to: To | number, options?: RouterNavigateOptions) =>
    typeof to === "number" ? router.navigate(to) : router.navigate(resolve(to), options);
}
export function useSearchParams() {
  const { search } = useLocation();
  const navigate = useNavigate();
  return [
    new URLSearchParams(search),
    (params: ConstructorParameters<typeof URLSearchParams>[0], options?: RouterNavigateOptions) =>
      navigate({ search: "?" + new URLSearchParams(params) }, options),
  ] as const;
}
type Destination = { to: To; replace?: boolean; state?: unknown };
export function Navigate({ to, replace = false, state }: Destination) {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate(to, { replace, state });
  }, [to, replace, state]);
  return null;
}
export function Link({
  to,
  replace = false,
  state,
  onClick,
  ...rest
}: Destination & Omit<IntrinsicElements["a"], "href">) {
  const router = useRouter();
  useLocation();
  const path = useResolve()(to);
  const href = router.createHref({
    ...router.state.location,
    ...path,
    pathname: joinPaths([router.basename ?? "/", path.pathname]),
  });
  return (
    <a
      {...rest}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        const anchor = event.currentTarget;
        if (
          event.defaultPrevented ||
          event.button ||
          event.metaKey ||
          event.altKey ||
          event.ctrlKey ||
          event.shiftKey ||
          anchor.hasAttribute("download") ||
          (anchor.target && anchor.target !== "_self")
        )
          return;
        event.preventDefault();
        void router.navigate(path, { replace, state });
      }}
    />
  );
}

function renderMatches(matches: AgnosticRouteMatch[], errors?: RouterState["errors"]): Child {
  let outlet: Child;
  const paths = matches.map((match) => match.pathnameBase);
  for (let index = matches.length - 1; index >= 0; index--) {
    const match = matches[index]!;
    const { Component, element, ErrorBoundary, errorElement, id } = match.route as RouteObject;
    const failed = errors && id && Object.hasOwn(errors, id);
    const content = failed ? (
      ErrorBoundary ? (
        <ErrorBoundary />
      ) : (
        (errorElement ?? String(errors[id]))
      )
    ) : Component ? (
      <Component />
    ) : element === undefined ? (
      outlet
    ) : (
      element
    );
    outlet = (
      <BranchContext.Provider
        key={id ?? index}
        value={{ match, outlet, paths: paths.slice(0, index + 1) }}
      >
        {content}
      </BranchContext.Provider>
    );
  }
  return outlet;
}

export interface RouterProviderProps {
  router: Router;
  fallbackElement?: Child;
  children?: Child;
}
export function RouterProvider({ router, fallbackElement, children }: RouterProviderProps) {
  const routing = useMemo(
    () => ({
      router,
      state: externalSignal(() => router.state, router.subscribe),
    }),
    [router],
  );
  if (children != null)
    return <RoutingContext.Provider value={routing}>{children}</RoutingContext.Provider>;
  const state = routing.state.value;
  return (
    <RoutingContext.Provider value={routing}>
      {state.initialized ? renderMatches(state.matches, state.errors) : fallbackElement}
    </RoutingContext.Provider>
  );
}

function declarative<Options extends MemoryOptions>(
  create: (routes: RouteObject[], options: Options) => Router,
) {
  return function HistoryRouter({ children, ...options }: Options & { children?: Child }) {
    const router = useMemo(() => create([{ path: "*" }], options as Options), []);
    useEffect(() => () => router.dispose(), [router]);
    return <RouterProvider router={router}>{children}</RouterProvider>;
  };
}
export const BrowserRouter = declarative<Options>(createBrowserRouter);
export const HashRouter = declarative<Options>(createHashRouter);
export const MemoryRouter = declarative(createMemoryRouter);

type RouteProps = Elements &
  Pick<RouteObject, "path" | "caseSensitive" | "id" | "index"> & { children?: Child };
export function Route(_props: RouteProps): never {
  throw new Error("Route belongs inside Routes");
}

export function createRoutesFromElements(children: Child): RouteObject[] {
  const routes: RouteObject[] = [];
  function visit(child: Child): void {
    if (child == null || typeof child === "boolean") return;
    if (Array.isArray(child)) return child.forEach(visit);
    if (isSignal(child)) return visit(child.value);
    const node = child as Node;
    if (node.nodeType === 11) {
      visit(fragments.get(node));
      return;
    }
    const source = invocations.get(node);
    if (source?.type !== Route) throw new Error("Routes expects Route elements");
    const { children, index, ...props } = source.props as RouteProps;
    if (index && children != null) throw new Error("Index routes cannot have children");
    routes.push(
      index ? { ...props, index } : { ...props, children: createRoutesFromElements(children) },
    );
  }
  visit(children);
  return routes;
}
export function Routes({ children }: { children?: Child }) {
  const { basename } = useRouter();
  return renderMatches(
    matchRoutes(createRoutesFromElements(children), useLocation(), basename) ?? [],
  );
}
