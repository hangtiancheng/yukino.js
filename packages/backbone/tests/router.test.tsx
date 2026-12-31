import { test, expect, vi } from "vitest";
import { Renderer, signal } from "@yukino.js/backbone";
import {
  createBrowserRouter,
  createHashRouter,
  createMemoryRouter,
  RouterProvider,
  MemoryRouter,
  HashRouter,
  BrowserRouter,
  Routes,
  Route,
  Link,
  Outlet,
  Navigate,
  useLocation,
  useNavigate,
  useLoaderData,
  useActionData,
  useNavigation,
  useParams,
  useRouteError,
  useSearchParams,
  createRoutesFromElements,
} from "@yukino.js/backbone/router";

function setup() {
  const root = document.createElement("main");
  return { root, renderer: new Renderer(root) };
}

test("matches nested declarations, relative links, params, search and history traversal", async () => {
  const { root, renderer } = setup();
  let navigate: ReturnType<typeof useNavigate>;
  function Details() {
    const { id } = useParams<"id">();
    const [params, set] = useSearchParams();
    navigate = useNavigate();
    return (
      <button onClick={() => void set({ q: "next" })}>
        {id}/{params.get("q")}
      </button>
    );
  }
  function Layout() {
    return (
      <section>
        <Link to="item/2?q=first">go</Link>
        <Outlet />
      </section>
    );
  }
  renderer.render(
    <MemoryRouter initialEntries={["/app"]}>
      <Routes>
        <Route path="/app" Component={Layout}>
          <Route index element={<b>start</b>} />
          <Route path="item/:id" Component={Details} />
        </Route>
        <Route path="/redirect" element={<Navigate to="/app" replace />} />
        <Route path="*" element="missing" />
      </Routes>
    </MemoryRouter>,
  );
  expect(root.textContent).toBe("gostart");
  const link = root.querySelector("a")!;
  expect(link.getAttribute("href")).toBe("/app/item/2?q=first");
  const event = new MouseEvent("click", { ctrlKey: true, cancelable: true });
  link.addEventListener(
    "click",
    (e) => {
      expect(e.defaultPrevented).toBe(false);
      e.preventDefault();
    },
    { once: true },
  );
  link.dispatchEvent(event);
  link.click();
  await renderer.whenReady();
  expect(root.textContent).toBe("go2/first");
  root.querySelector("button")!.click();
  await renderer.whenReady();
  expect(root.textContent).toBe("go2/next");
  await navigate!(-1);
  await renderer.whenReady();
  expect(root.textContent).toBe("go2/first");
  await navigate!("/redirect");
  await renderer.whenReady();
  expect(root.textContent).toBe("gostart");
  await navigate!("/404");
  await renderer.whenReady();
  expect(root.textContent).toBe("missing");
  renderer.clear();
});

test("loads nested data, handles submissions and redirects errors to the nearest boundary", async () => {
  const { root, renderer } = setup();
  const pending = Promise.withResolvers<string>();
  const error = new Error("failed");
  const router = createMemoryRouter([
    {
      path: "/",
      element: <Outlet />,
      children: [
        { index: true, loader: () => pending.promise, action: () => "saved", Component: Page },
        {
          path: "fail",
          loader: () => {
            throw error;
          },
          ErrorBoundary: Failure,
        },
        {
          path: "plain",
          loader: () => {
            throw error;
          },
          errorElement: "oops",
        },
      ],
    },
  ]);
  function Page() {
    return (
      <p>
        {useLoaderData<string>()}/{useActionData<string>()}/{useNavigation().state}
      </p>
    );
  }
  function Failure() {
    return (useRouteError() as Error).message;
  }
  try {
    renderer.render(<RouterProvider router={router} fallbackElement="loading" />);
    expect(root.textContent).toBe("loading");
    pending.resolve("loaded");
    await vi.waitFor(() => expect(root.textContent).toBe("loaded//idle"));
    await router.navigate("/?index", { formMethod: "post", formData: new FormData() });
    await renderer.whenReady();
    expect(root.textContent).toBe("loaded/saved/idle");
    await router.navigate("/fail");
    await renderer.whenReady();
    expect(root.textContent).toBe("failed");
    await router.navigate("/plain");
    await renderer.whenReady();
    expect(root.textContent).toBe("oops");
  } finally {
    renderer.clear();
    router.dispose();
  }
});

test("aborts superseded loaders and detaches subscriptions on unmount", async () => {
  const { root, renderer } = setup();
  const started = Promise.withResolvers<AbortSignal>();
  const gate = Promise.withResolvers<void>();
  const router = createMemoryRouter([
    { path: "/", element: "ready" },
    {
      path: "/slow",
      loader: ({ request }) => {
        started.resolve(request.signal);
        return gate.promise;
      },
    },
  ]);
  renderer.render(<RouterProvider router={router} />);
  const slow = router.navigate("/slow");
  const abort = await started.promise;
  await router.navigate("/");
  expect(abort.aborted).toBe(true);
  gate.resolve();
  await slow;
  await renderer.whenReady();
  expect(root.textContent).toBe("ready");
  renderer.clear();
  router.dispose();
});

test.each([
  ["browser", BrowserRouter, createBrowserRouter],
  ["hash", HashRouter, createHashRouter],
] as const)("supports %s history", async (kind, Wrapper, create) => {
  window.history.replaceState(null, "", "/");
  const { root, renderer } = setup();
  function Path() {
    return useLocation().pathname;
  }
  renderer.render(
    <Wrapper window={window}>
      <Link to="/next">go</Link>
      <Path />
    </Wrapper>,
  );
  root.querySelector("a")!.click();
  await renderer.whenReady();
  expect(root.textContent).toBe("go/next");
  expect(kind === "hash" ? location.hash : location.pathname).toBe(
    kind === "hash" ? "#/next" : "/next",
  );
  renderer.clear();
  const router = create([{ path: "/next", Component: Path }], { window });
  expect(router.state.location.pathname).toBe("/next");
  router.dispose();
  window.history.replaceState(null, "", "/");
});

test("validates route declarations and missing providers", () => {
  const { renderer } = setup();
  expect(() => renderer.render(<Routes />)).toThrow("provider");
  expect(() => renderer.render(<Route />)).toThrow("inside Routes");
  expect(() => createRoutesFromElements(<div />)).toThrow("expects Route");
  expect(() =>
    createRoutesFromElements(
      <Route index>
        <Route />
      </Route>,
    ),
  ).toThrow("Index");
  expect(
    createRoutesFromElements(
      <>
        <Route path="a" />
        <Route path="b" />
      </>,
    ),
  ).toHaveLength(2);
  expect(createRoutesFromElements([false, signal(<Route />), null])).toHaveLength(1);
  renderer.render(<Outlet />);
  renderer.clear();
});

test("resolves basenames, pathless layouts, splats, path-relative links and external URLs", async () => {
  const { root, renderer } = setup();
  function File() {
    const location = useLocation();
    return (
      <section>
        {location.pathname}
        <Link to=".">here</Link>
        <Link to="..">parent</Link>
        <Link to=".." relative="path">
          up
        </Link>
        <Link to="https://example.com/page">external</Link>
      </section>
    );
  }
  renderer.render(
    <MemoryRouter basename="/app" initialEntries={["/app/docs/files/a/b"]}>
      <Routes>
        <Route path="docs" element={<Outlet />}>
          <Route element={<Outlet />}>
            <Route path="files/*" Component={File} />
          </Route>
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  expect(root.textContent).toContain("/docs/files/a/b");
  const links = root.querySelectorAll("a");
  expect(Array.from(links, (a) => a.getAttribute("href"))).toEqual([
    "/app/docs/files/a/b",
    "/app/docs",
    "/app/docs/files/a",
    "https://example.com/page",
  ]);
  links[2]!.click();
  await renderer.whenReady();
  expect(links[0]!.getAttribute("href")).toBe("/app/docs/files/a");
  renderer.clear();
});

test("builds lazy data routes from elements and handles errors without an explicit boundary", async () => {
  const { root, renderer } = setup();
  const router = createMemoryRouter(
    createRoutesFromElements(
      <>
        <Route path="/" loader={() => "index"} Component={() => useLoaderData<string>()} />
        <Route path="/lazy" lazy={async () => ({ Component: () => "lazy" })} />
        <Route
          path="/bad"
          loader={() => {
            throw new Error("oops");
          }}
        />
      </>,
    ),
  );
  renderer.render(<RouterProvider router={router} />);
  await vi.waitFor(() => expect(root.textContent).toBe("index"));
  await router.navigate("/lazy");
  await renderer.whenReady();
  expect(root.textContent).toBe("lazy");
  await router.navigate("/bad");
  await renderer.whenReady();
  expect(root.textContent).toContain("oops");
  renderer.clear();
  router.dispose();
});

test("reports data hook misuse and missing matches", () => {
  const { renderer, root } = setup();
  renderer.render(
    <MemoryRouter>
      <Routes>
        <Route path="/missing" />
      </Routes>
    </MemoryRouter>,
  );
  expect(root.textContent).toBe("");
  expect(() => renderer.render(() => useLoaderData<string>())).toThrow("data route");
  renderer.clear();
});
