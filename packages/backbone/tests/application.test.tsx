import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { boot, computed, signal, State, ViewFrame, View } from "@yukino.js/backbone";
import type { Application, RouteLocation, ViewContext } from "@yukino.js/backbone";

interface AppData {
  count: number;
  unrelated: boolean;
}

interface Label {
  label: string;
}

describe("application and views", () => {
  let target: HTMLElement;
  let app: Application<AppData> | undefined;
  let frame: ViewFrame | undefined;

  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    document.title = "Default";
    target = document.createElement("main");
    document.body.append(target);
  });

  afterEach(() => {
    app?.destroy();
    frame?.destroy();
    app = undefined;
    frame = undefined;
    target.remove();
  });

  test("boots JSX routes and preserves the view for parameter changes", async () => {
    window.history.replaceState(null, "", "/?base=one");
    app = boot<AppData>({
      root: target,
      defaultPath: "/home",
      routes: {
        "/home": {
          title: ({ get }) => get("name", "Home"),
          render: ({ get }) => <h1>{get("name", "Home")}</h1>,
        },
      },
      fallbackRoute: { render: () => <p>Missing route</p> },
    });
    await app.whenReady();
    const heading = target.querySelector("h1");
    expect(heading?.textContent).toBe("Home");

    app.router.navigate({ name: "Ada" });
    await app.whenReady();
    expect(target.querySelector("h1")).toBe(heading);
    expect(heading?.textContent).toBe("Ada");
    expect(document.title).toBe("Ada");
    expect(app.router.snapshot().get("base")).toBe("one");

    app.router.navigate("/missing");
    await app.whenReady();
    expect(target.textContent).toBe("Missing route");
    expect(document.title).toBe("Default");
    app.destroy();
    app.router.navigate("/home");
    expect(target.childNodes).toHaveLength(0);
  });

  test("reuses child outlets, binds local and shared signals, and disposes captured resources", async () => {
    const childInit = vi.fn<() => void>();
    const childRender = vi.fn<() => void>();
    const childDestroy = vi.fn<(value: number) => void>();
    class Counter extends View<Label, AppData> {
      readonly clicks = signal(0);
      readonly label = computed(() => this.props.label);

      protected override init(): void {
        childInit();
        this.capture("resource", 7, childDestroy);
      }

      protected override render() {
        childRender();
        return (
          <button onClick={() => this.clicks.value++}>
            {this.label}:{this.frame.state.select("count")}:{this.clicks}
          </button>
        );
      }
    }
    class Layout extends View<RouteLocation, AppData> {
      protected override render() {
        return this.props.get("hide") ? (
          <p>hidden</p>
        ) : (
          <section>
            <this.Outlet
              key="counter"
              view={Counter}
              props={{ label: this.props.get("label") ?? "main" }}
            />
          </section>
        );
      }
    }

    const state = new State<AppData>({ count: 1 });
    app = boot({ root: target, state, view: Layout });
    await app.whenReady();
    const child = app.root.children()[0];
    const button = target.querySelector("button");
    expect(child?.parent).toBe(app.root);
    expect(child && app.root.find(child.id)).toBe(child);
    expect(button?.textContent).toBe("main:1:0");

    state.patch({ unrelated: true });
    await app.whenReady();
    expect(childRender).toHaveBeenCalledTimes(1);
    state.patch({ count: 2 });
    button?.click();
    await app.whenReady();
    expect(button?.textContent).toBe("main:2:1");
    expect(childRender).toHaveBeenCalledTimes(1);

    app.router.navigate({ label: "next" });
    await app.whenReady();
    expect(target.querySelector("button")).toBe(button);
    expect(button?.textContent).toBe("next:2:1");
    expect(child?.element.id).toBe(child?.id);
    expect(document.getElementById(child!.id)).toBe(child?.element);
    expect(childInit).toHaveBeenCalledTimes(1);
    expect(await child?.invoke(Counter, (view) => view.clicks.value)).toBe(1);

    app.router.navigate({ hide: true });
    await app.whenReady();
    expect(target.textContent).toBe("hidden");
    expect(app.root.children()).toHaveLength(0);
    expect(childDestroy).toHaveBeenCalledExactlyOnceWith(7);
  });

  test("supersedes an initializing view even if it ignores its abort signal", async () => {
    const gate = Promise.withResolvers<void>();
    const initialized = Promise.withResolvers<AbortSignal>();
    const staleRender = vi.fn<() => void>();
    const cleanup = vi.fn<() => void>();
    class Slow extends View {
      constructor(context: ViewContext<Record<never, never>>) {
        super(context);
      }

      protected override init(): Promise<void> {
        this.capture("resource", null, cleanup);
        initialized.resolve(this.signal);
        return gate.promise;
      }

      protected override render() {
        staleRender();
        return <p>stale</p>;
      }
    }
    class Fast extends View {
      constructor(context: ViewContext<Record<never, never>>) {
        super(context);
      }

      protected override render() {
        return <p>current</p>;
      }
    }

    frame = new ViewFrame(target);
    const stale = frame.mount(Slow, {});
    const signal = await initialized.promise;
    const current = frame.mount(Fast, {});
    await expect(stale).resolves.toBeUndefined();
    await expect(current).resolves.toBeInstanceOf(Fast);
    gate.resolve();
    await frame.whenReady();
    expect(signal.aborted).toBe(true);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(staleRender).not.toHaveBeenCalled();
    expect(target.textContent).toBe("current");
  });

  test("reports a failed mount and recovers on the next route", async () => {
    const error = new Error("render failed");
    const onError = vi.fn<(error: unknown) => void>();
    app = boot<AppData>({
      root: target,
      onError,
      routes: {
        "/": {
          render: () => {
            throw error;
          },
        },
        "/ok": { render: () => <p>Recovered</p> },
      },
    });
    await expect(app.whenReady()).rejects.toBe(error);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledExactlyOnceWith(error));
    app.router.navigate("/ok");
    await app.whenReady();
    expect(target.textContent).toBe("Recovered");
  });

  test("exposes a failed rerender and retries with updated props", async () => {
    const error = new Error("invalid parameter");
    const onError = vi.fn<(error: unknown) => void>();
    app = boot<AppData>({
      root: target,
      onError,
      defaultRoute: {
        render: ({ get }) => {
          if (get("fail")) throw error;
          return <p>{get("message", "Ready")}</p>;
        },
      },
    });
    await app.whenReady();
    app.router.navigate({ fail: true });
    await expect(app.whenReady()).rejects.toBe(error);
    expect(target.textContent).toBe("Ready");
    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    app.router.navigate({ fail: null, message: "Retried" });
    await app.whenReady();
    expect(target.textContent).toBe("Retried");
  });
});

test("uses the rendered route to decide whether to remount after silent navigation", async () => {
  window.history.replaceState(null, "", "/");
  const started = vi.fn();
  class Page extends View<RouteLocation> {
    protected override init() {
      started(this.props.path);
    }
    protected render() {
      return this.props.path;
    }
  }
  const app = boot({
    root: document.createElement("main"),
    view: Page,
    routes: {
      "/": { render: () => null },
      "/next": { render: () => null },
    },
  });
  try {
    await app.whenReady();
    app.router.navigate("/next", { silent: true });
    await app.whenReady();
    expect(app.root.element.textContent).toBe("/");
    app.router.navigate({ q: 1 });
    await app.whenReady();
    expect(started.mock.calls).toEqual([["/"], ["/next"]]);
    expect(app.root.element.textContent).toBe("/next");
  } finally {
    app.destroy();
  }
});
