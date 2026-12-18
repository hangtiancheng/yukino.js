import { describe, expect, test, vi } from "vitest";
import { Router, signal, ViewFrame, View } from "@yukino.js/backbone";
import type { ViewContext } from "@yukino.js/backbone";

type Empty = Record<never, never>;

class StaticView extends View {
  readonly suffix = signal("");

  protected override render() {
    return <p>view{this.suffix.value}</p>;
  }
}

describe("view lifecycle resources", () => {
  test("releases replacements and transient resources and invalidates stale callbacks", async () => {
    const target = document.createElement("main");
    const frame = new ViewFrame(target);
    const view = await frame.mount(StaticView, {});
    if (!view) throw new Error("Expected view");
    const dispose = vi.fn();
    const beforeRender = vi.fn();
    const afterRender = vi.fn();
    view.on("beforeRender", beforeRender);
    view.on("afterRender", afterRender);
    expect(view.capture("one", "original", dispose)).toBe("original");
    view.capture("one", "replacement", dispose);
    view.capture("transient", "render", dispose, { lifetime: "render" });
    const callback = view.guardCallback((number: number) => number * 2);
    expect(callback(4)).toBe(8);
    expect(view.release("unknown")).toBe(false);
    view.suffix.value += "!";
    await frame.whenReady();
    expect(callback(4)).toBeUndefined();
    expect(beforeRender).toHaveBeenCalledTimes(1);
    expect(afterRender).toHaveBeenCalledTimes(1);
    expect(dispose.mock.calls).toEqual([["original"], ["render"]]);
    expect(view.release("one")).toBe(true);
    const beforeAbort = view.guardCallback(() => true);
    frame.destroy();
    expect(beforeAbort()).toBeUndefined();
    view.capture("after", "closed", dispose);
    view.suffix.value += "!";
    await frame.whenReady();
    expect(dispose.mock.calls).toEqual([["original"], ["render"], ["replacement"], ["closed"]]);
    expect(target.textContent).toBe("");
  });

  test("finishes unmount and reports every cleanup failure", async () => {
    const frame = new ViewFrame(document.createElement("main"));
    const view = await frame.mount(StaticView, {});
    if (!view) throw new Error("Expected view");
    const first = new Error("first resource");
    const second = new Error("second resource");
    const close = vi.fn();
    view.capture("first", first, (error) => {
      throw error;
    });
    view.capture("second", second, (error) => {
      throw error;
    });
    view.on("destroy", close);
    expect(() => frame.destroy()).toThrow(expect.objectContaining({ errors: [second, first] }));
    expect(close).toHaveBeenCalledTimes(1);
    expect(view.signal.aborted).toBe(true);
    expect(frame.element.childNodes).toHaveLength(0);
    expect(() => frame.destroy()).not.toThrow();
    await expect(frame.whenReady()).resolves.toBeUndefined();
    await expect(frame.mount(StaticView, {})).rejects.toThrow("This view frame has been destroyed");
  });

  test("waits for a replacement mount and reports constructor and init cleanup failures", async () => {
    const frame = new ViewFrame(document.createElement("main"));
    const initError = new Error("init");
    const cleanupError = new Error("cleanup");
    class Broken extends StaticView {
      protected override init() {
        this.capture("resource", null, () => {
          throw cleanupError;
        });
        throw initError;
      }
    }
    class BadConstructor extends StaticView {
      constructor(context: ViewContext<Empty>) {
        super(context);
        throw initError;
      }
    }

    await expect(frame.mount(BadConstructor, {})).rejects.toBe(initError);
    await expect(frame.mount(Broken, {})).rejects.toMatchObject({
      errors: [initError, cleanupError],
    });
    const superseded = frame.mount(Broken, {});
    const wait = frame.whenReady();
    const replacement = frame.mount(StaticView, {});
    await expect(superseded).resolves.toBeUndefined();
    await expect(replacement).resolves.toBeInstanceOf(StaticView);
    await wait;
    expect(frame.element.textContent).toBe("view");
    await expect(frame.invoke(Broken, () => true)).resolves.toBeUndefined();
    await expect(frame.invoke(StaticView, () => true)).resolves.toBe(true);
    expect(frame.find("missing")).toBeUndefined();
    expect(() => frame.mountChild(frame.element, StaticView, {})).toThrow(
      "A child view frame requires a host inside its parent",
    );
    frame.destroy();
  });

  test("skips a render when a beforeRender listener unmounts the view", async () => {
    const frame = new ViewFrame(document.createElement("main"));
    const view = await frame.mount(StaticView, {});
    if (!view) throw new Error("Expected view");
    const after = vi.fn();
    view.on("afterRender", after);
    view.on("beforeRender", () => frame.unmount());
    view.suffix.value += "!";
    await frame.whenReady();
    expect(after).not.toHaveBeenCalled();
    expect(frame.element.childNodes).toHaveLength(0);
    frame.destroy();
  });

  test("waits for nested views and reports an asynchronous child initialization failure", async () => {
    const target = document.createElement("main");
    const onError = vi.fn();
    const frame = new ViewFrame(target, { onError });
    const initialized = Promise.withResolvers<void>();
    const gate = Promise.withResolvers<void>();
    const failure = new Error("Child initialization failed");
    class Child extends StaticView {
      protected override init() {
        initialized.resolve();
        return gate.promise;
      }
    }
    class Parent extends StaticView {
      protected override render() {
        return (
          <section>
            <this.Outlet tag="article" view={Child} props={{}} />
          </section>
        );
      }
    }

    try {
      await frame.mount(Parent, {});
      await initialized.promise;
      const child = frame.children()[0];
      expect(child?.element.localName).toBe("article");
      expect(child && frame.find(child.element)).toBe(child);
      expect(child?.parent).toBe(frame);
      const checked = expect(frame.whenReady()).rejects.toBe(failure);
      gate.reject(failure);
      await checked;
      expect(onError).toHaveBeenCalledExactlyOnceWith(failure);
      expect(target.querySelector("article")?.childNodes).toHaveLength(0);
      frame.unmountChild(child?.element ?? target);
      expect(frame.children()).toHaveLength(0);
    } finally {
      frame.destroy();
    }
  });

  test("disposes a view superseded while its constructor runs", async () => {
    const frame = new ViewFrame(document.createElement("main"));
    const dispose = vi.fn();
    class Redirect extends StaticView {
      constructor(context: ViewContext<Empty>) {
        super(context);
        this.on("destroy", dispose);
        void context.frame.mount(StaticView, {});
      }
    }

    await expect(frame.mount(Redirect, {})).resolves.toBeUndefined();
    await frame.whenReady();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(frame.element.textContent).toBe("view");
    frame.destroy();
  });
});

describe("view routing integration", () => {
  test("observes selected location changes and releases navigation guards on unmount", async () => {
    window.history.replaceState(null, "", "/");
    const router = new Router(window);
    const frame = new ViewFrame(document.createElement("main"), { router });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const observed = vi.fn();
    const dirty = { value: false };
    class Editor extends StaticView {
      readonly path = router.select((location) => location.path);
      readonly selected = router.select((location) => location.get("selected"));

      protected override init(): void {
        this.confirmNavigation("Leave the editor?", () => dirty.value);
      }

      protected override render() {
        observed(this.path.value);
        return <textarea defaultValue={this.selected.value ?? ""} />;
      }
    }

    router.start();
    try {
      await frame.mount(Editor, {});
      router.navigate({ other: "some" });
      await frame.whenReady();
      expect(observed).toHaveBeenCalledTimes(1);
      router.navigate({ selected: "yes" });
      await frame.whenReady();
      router.navigate("/next");
      await frame.whenReady();
      expect(observed.mock.calls).toEqual([["/"], ["/"], ["/next"]]);
      dirty.value = true;
      router.navigate("/blocked");
      expect(router.snapshot().path).toBe("/next");
      expect(confirm).toHaveBeenCalledExactlyOnceWith("Leave the editor?");
      expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(false);
      confirm.mockReturnValue(true);
      router.navigate("/confirmed");
      await frame.whenReady();
      expect(router.snapshot().path).toBe("/confirmed");
      frame.unmount();
      confirm.mockReturnValue(false);
      router.navigate("/unrestricted");
      expect(router.snapshot().path).toBe("/unrestricted");
      expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
    } finally {
      frame.destroy();
      router.stop();
      confirm.mockRestore();
    }
  });
});

test("keeps a replacement resource owned when the previous disposer throws", async () => {
  const frame = new ViewFrame(document.createElement("section"));
  const view = (await frame.mount(StaticView, {}))!;
  const dispose = vi.fn();
  view.capture("key", 1, () => {
    throw new Error("cleanup failed");
  });
  expect(() => view.capture("key", 2, dispose)).toThrow("cleanup failed");
  frame.destroy();
  expect(dispose).toHaveBeenCalledExactlyOnceWith(2);
});

test("releases render resources in reverse order without releasing newly captured replacements", async () => {
  const frame = new ViewFrame(document.createElement("section"));
  const view = (await frame.mount(StaticView, {}))!;
  const releases: string[] = [];
  const capture = (key: string, value: string) =>
    view.capture(key, value, (item) => releases.push(item), { lifetime: "render" });
  capture("first", "old");
  view.capture(
    "second",
    "second",
    (item) => {
      releases.push(item);
      capture("first", "new");
    },
    { lifetime: "render" },
  );
  view.suffix.value = "next";
  await frame.whenReady();
  expect(releases).toEqual(["second", "old"]);
  frame.destroy();
  expect(releases).toEqual(["second", "old", "new"]);
});

test("disposes tracking when a render synchronously unmounts itself", async () => {
  const frame = new ViewFrame(document.createElement("section"));
  const unwatched = vi.fn();
  const visible = signal(true, { unwatched });
  class LeavingView extends View {
    protected render() {
      if (visible.value) this.frame.unmount();
      return <b>superseded</b>;
    }
  }
  await expect(frame.mount(LeavingView, {})).resolves.toBeUndefined();
  expect(unwatched).toHaveBeenCalledOnce();
  expect(frame.element.childNodes).toHaveLength(0);
  frame.destroy();
});

test("destroys manually mounted children even when the parent has no mounted view", async () => {
  const root = document.createElement("main");
  const host = document.createElement("article");
  root.append(host);
  const frame = new ViewFrame(root);
  const child = frame.mountChild(host, StaticView, {});
  const destroyed = vi.fn();
  child.on("destroy", destroyed);
  await frame.whenReady();
  expect(root.textContent).toBe("view");
  frame.destroy();
  expect(destroyed).toHaveBeenCalledOnce();
  expect(root.textContent).toBe("");
});
