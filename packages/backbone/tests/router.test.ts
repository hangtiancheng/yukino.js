import { beforeEach, describe, expect, test, vi } from "vitest";
import { Router, boot } from "@yukino.js/backbone";
import type { Navigation } from "@yukino.js/backbone";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("hash routing", () => {
  test("handles a custom hash prefix, caches parses, and distinguishes hash and query data", () => {
    expect(() => new Router(window, { hashPrefix: "!" })).toThrow(
      "A hash prefix must start with #",
    );
    const rewrite = vi.fn((path: string) => path);
    const route = { render: () => null, title: "Home" };
    const router = new Router(window, {
      hashPrefix: "#route:",
      routes: { "/home": route },
      rewrite,
    });
    const href = "/?filter=query&fixed=yes#route:/home?filter=hash";
    const location = router.parse(href);
    expect(router.parse(href)).toBe(location);
    expect(rewrite).toHaveBeenCalledTimes(2);
    expect(location.query.params["filter"]).toBe("query");
    expect(location.hash.params["filter"]).toBe("hash");
    expect(location.params["filter"]).toBe("hash");
    expect(location.get("fixed")).toBe("yes");
    expect(location.route).toBe(route);
    expect(router.parse("/#/home").route).toBe(route);
  });

  test("rejects a browser navigation, ignores duplicate notifications, and cancels stale guards", () => {
    window.history.replaceState({ marker: true }, "", "/#/home");
    const router = new Router(window);
    const navigations: Navigation[] = [];
    const change = vi.fn((navigation: Navigation) => {
      navigations.push(navigation);
      navigation.defer();
    });
    const stopChange = router.on("beforeNavigate", change);
    const subscribe = vi.fn();
    const unsubscribe = router.subscribe(subscribe);
    router.start();
    router.start();
    expect(subscribe).toHaveBeenCalledTimes(1);

    try {
      window.history.replaceState({ marker: true }, "", "/#/external");
      router.syncFromLocation();
      router.syncFromLocation();
      expect(change).toHaveBeenCalledTimes(1);
      navigations[0]?.cancel();
      expect(window.location.hash).toBe("#/home");
      expect(window.history.state).toEqual({ marker: true });

      router.navigate("/older");
      router.navigate("/latest");
      navigations[1]?.resume();
      navigations[1]?.cancel();
      expect(router.snapshot().path).toBe("/home");
      navigations[2]?.resume();
      navigations[2]?.resume();
      expect(router.snapshot().path).toBe("/latest");
      expect(subscribe).toHaveBeenCalledTimes(2);

      router.navigate("/pending");
      router.stop();
      navigations[3]?.resume();
      expect(router.snapshot().path).toBe("/latest");
    } finally {
      stopChange();
      unsubscribe();
      router.stop();
    }
  });

  test("restores a browser URL when a guard throws and dispatches page-unload events only while started", () => {
    const router = new Router(window);
    const error = new Error("Navigation guard failed");
    const stop = router.on("beforeNavigate", () => {
      throw error;
    });
    const unload = vi.fn((event: BeforeUnloadEvent) => event.preventDefault());
    router.on("beforeUnload", unload);
    router.start();

    try {
      window.history.replaceState(null, "", "/#/failed");
      expect(() => router.syncFromLocation()).toThrow(error);
      expect(window.location.hash).toBe("");
      const event = new Event("beforeunload", { cancelable: true });
      expect(window.dispatchEvent(event)).toBe(false);
      expect(unload).toHaveBeenCalledExactlyOnceWith(event);
      stop();
      router.navigate("/ok");
      expect(window.location.hash).toBe("#/ok");
      router.stop();
      expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
      expect(unload).toHaveBeenCalledTimes(1);
    } finally {
      router.stop();
    }
  });

  test("suppresses inherited query values and keeps explicitly blank overrides", () => {
    window.history.replaceState(null, "", "/?filter=outer");
    const router = new Router(window);
    router.navigate({ filter: null, onlyHash: "on" });
    expect(router.snapshot().params).toEqual({ filter: "", onlyHash: "on" });
    router.navigate("?onlyHash=off", { params: { added: 2 } });
    expect(router.snapshot().params).toEqual({ filter: "", onlyHash: "off", added: "2" });
    router.navigate("/new");
    expect(router.snapshot().params).toEqual({ filter: "" });
    router.navigate("/new");
    expect(router.snapshot().params).toEqual({ filter: "" });
  });
});

describe("boot validation", () => {
  test("resolves an application root by ID and handles missing roots and windows", async () => {
    const target = document.createElement("div");
    target.id = "boot-by-id";
    document.body.append(target);
    const doc = document.implementation.createHTMLDocument();
    const foreign = doc.createElement("main");
    expect(() => boot({ root: foreign })).toThrow("An application requires a browser window");
    expect(() => boot({ root: foreign, window })).toThrow("The root belongs to a different window");
    expect(() => boot({ root: "missing", window })).toThrow(
      'Application root "missing" was not found',
    );
    const app = boot({ root: target.id, window });
    try {
      await app.whenReady();
      expect(app.root.element).toBe(target);
    } finally {
      app.destroy();
      target.remove();
    }
  });

  test("cleans up router listeners when startup throws", () => {
    const target = document.createElement("main");
    const error = new Error("Title failed");
    const removeListener = vi.spyOn(window, "removeEventListener");
    try {
      expect(() =>
        boot({
          root: target,
          defaultRoute: {
            render: () => null,
            title: () => {
              throw error;
            },
          },
        }),
      ).toThrow(error);
      for (const name of ["popstate", "hashchange", "beforeunload"]) {
        expect(removeListener).toHaveBeenCalledWith(name, expect.any(Function));
      }
    } finally {
      removeListener.mockRestore();
    }
  });
});

test("rolls back a failed title for both programmatic and browser navigations", () => {
  const failure = new Error("title failed");
  const router = new Router(window, {
    routes: {
      "/broken": {
        title: () => {
          throw failure;
        },
        render: () => null,
      },
      "/ok": { title: "OK", render: () => null },
    },
  });
  router.start();
  try {
    const initial = router.snapshot();
    const change = router.lastChange;
    const previousTitle = document.title;
    expect(() => router.navigate("/broken")).toThrow(failure);
    expect(router.snapshot()).toBe(initial);
    expect(window.location.href).toBe(initial.href);
    window.history.replaceState({ marker: true }, "", "/#/broken");
    expect(() => router.syncFromLocation()).toThrow(failure);
    expect(window.location.href).toBe(initial.href);
    expect(router.lastChange).toBe(change);
    expect(document.title).toBe(previousTitle);
    router.navigate("/ok");
    expect(document.title).toBe("OK");
  } finally {
    router.stop();
  }
});

test("restarts a standalone router after failed startup without retaining old listeners", () => {
  let fail = true;
  const router = new Router(window, {
    defaultRoute: {
      title: () => {
        if (fail) throw new Error("not ready");
        return "ready";
      },
      render: () => null,
    },
  });
  const listener = vi.fn();
  router.subscribe(listener);
  expect(() => router.start()).toThrow("not ready");
  fail = false;
  window.history.replaceState(null, "", "/#/other");
  window.dispatchEvent(new PopStateEvent("popstate"));
  expect(listener).not.toHaveBeenCalled();
  router.start();
  expect(listener).toHaveBeenCalledOnce();
  expect(router.snapshot().path).toBe("/other");
  router.stop();
});

test("cancels deferred browser navigation when the current path is selected again", () => {
  window.history.replaceState(null, "", "/#/home");
  const router = new Router(window);
  let pending: Navigation | undefined;
  router.on("beforeNavigate", (navigation) => {
    pending = navigation;
    navigation.defer();
  });
  window.history.replaceState(null, "", "/#/other");
  router.syncFromLocation();
  router.navigate("/home");
  pending?.resume();
  expect(window.location.hash).toBe("#/home");
  expect(router.snapshot().path).toBe("/home");
});
