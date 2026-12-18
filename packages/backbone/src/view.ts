import { effect, signal } from "@preact/signals-core";
import type { Signal } from "@preact/signals-core";
import { EventEmitter } from "./event-emitter.js";
import { jsx } from "./jsx-runtime.js";
import { withDocument } from "./document.js";
import type { Child } from "./jsx-types.js";
import { runAll } from "./lifecycle.js";
import { Renderer, setOutlet } from "./renderer.js";
import type { ViewFrame } from "./view-frame.js";

export const viewLifecycle = Symbol();
export const updateProps = Symbol();

export interface ViewLifecycle {
  readonly [viewLifecycle]: {
    start(): Promise<void>;
    pending(): Promise<void> | undefined;
    dispose(): void;
  };
}

export interface ViewInstance<Props extends object> extends ViewLifecycle {
  [updateProps](props: Readonly<Props>): void;
}

export type ViewConstructor<
  Props extends object,
  AppData extends object,
  Instance extends ViewInstance<Props> = ViewInstance<Props>,
> = new (context: ViewContext<Props, AppData>) => Instance;

export interface ViewContext<Props extends object, AppData extends object = Record<never, never>> {
  readonly frame: ViewFrame<AppData>;
  readonly props: Readonly<Props>;
}

export interface ViewEvents {
  beforeRender: void;
  afterRender: void;
  destroy: void;
}

export interface OutletProps<Props extends object, AppData extends object> {
  readonly view: ViewConstructor<Props, AppData>;
  readonly props: NoInfer<Readonly<Props>>;
  readonly tag?: keyof HTMLElementTagNameMap;
}

interface Resource {
  readonly dispose: () => void;
  readonly untilRender: boolean;
}

function equalProps(left: object, right: object): boolean {
  const keys = Reflect.ownKeys(left);
  return (
    keys.length === Reflect.ownKeys(right).length &&
    keys.every(
      (key) =>
        Object.hasOwn(right, key) && Object.is(Reflect.get(left, key), Reflect.get(right, key)),
    )
  );
}

export abstract class View<
  Props extends object = Record<never, never>,
  AppData extends object = Record<never, never>,
>
  extends EventEmitter<ViewEvents>
  implements ViewInstance<Props>
{
  readonly frame: ViewFrame<AppData>;
  readonly #abort = new AbortController();
  readonly #renderer: Renderer;
  readonly #resources = new Map<PropertyKey, Resource>();
  readonly #subscriptions = new Set<() => void>();
  readonly #props: Signal<Readonly<Props>>;
  #stopRender: (() => void) | undefined;
  #renderWork: Promise<void> | undefined;
  #rendered = false;
  #queued = false;
  #renderVersion = 0;

  constructor({ frame, props }: ViewContext<Props, AppData>) {
    super();
    this.frame = frame;
    this.#props = signal(Object.freeze({ ...props }));
    this.#renderer = new Renderer(frame.element);
  }

  get props(): Readonly<Props> {
    return this.#props.value;
  }

  get element(): Element {
    return this.frame.element;
  }

  get signal(): AbortSignal {
    return this.#abort.signal;
  }

  protected init(): void | PromiseLike<void> {}

  protected abstract render(): Child;

  capture<ResourceValue>(
    key: PropertyKey,
    value: ResourceValue,
    dispose: (value: ResourceValue) => void,
    { lifetime = "view" }: { lifetime?: "render" | "view" } = {},
  ): ResourceValue {
    const cleanup = () => dispose(value);
    if (this.signal.aborted) {
      cleanup();
      return value;
    }
    const previous = this.#resources.get(key);
    this.#resources.delete(key);
    this.#resources.set(key, { dispose: cleanup, untilRender: lifetime === "render" });
    previous?.dispose();
    return value;
  }

  release(key: PropertyKey): boolean {
    const resource = this.#resources.get(key);
    if (!resource) return false;
    this.#resources.delete(key);
    resource.dispose();
    return true;
  }

  guardCallback<Args extends unknown[], Result>(
    callback: (...args: Args) => Result,
  ): (...args: Args) => Result | undefined {
    const version = this.#renderVersion;
    return (...args) =>
      !this.signal.aborted && this.#renderVersion === version ? callback(...args) : undefined;
  }

  confirmNavigation(message: string, shouldConfirm: () => boolean): () => void {
    const router = this.frame.router;
    const window = this.element.ownerDocument.defaultView;
    if (!router || !window || this.signal.aborted) return () => {};

    const offChange = router.on("beforeNavigate", (navigation) => {
      if (shouldConfirm() && !window.confirm(message)) navigation.cancel();
    });
    const offUnload = router.on("beforeUnload", (event) => {
      if (shouldConfirm()) event.preventDefault();
    });
    const unsubscribe = () => {
      this.#subscriptions.delete(unsubscribe);
      offChange();
      offUnload();
    };
    this.#subscriptions.add(unsubscribe);
    return unsubscribe;
  }

  protected readonly Outlet = <ChildProps extends object>({
    view,
    props,
    tag = "div",
  }: OutletProps<ChildProps, AppData>): Element => {
    const host = jsx(tag, {});
    setOutlet(host, {
      owner: this,
      update: (element) => this.frame.mountChild(element, view, props),
      remove: (element) => this.frame.unmountChild(element),
    });
    return host;
  };

  [updateProps](props: Readonly<Props>): void {
    if (!equalProps(this.#props.peek(), props)) this.#props.value = Object.freeze({ ...props });
  }

  readonly [viewLifecycle] = {
    start: async (): Promise<void> => {
      await withDocument(this.element.ownerDocument, () => this.init());
      if (this.signal.aborted) return;
      this.#render();
    },
    pending: (): Promise<void> | undefined => this.#renderWork,
    dispose: (): void => {
      this.#abort.abort();
      const subscriptions = [...this.#subscriptions];
      this.#subscriptions.clear();
      const keys = [...this.#resources.keys()].reverse();
      runAll([
        () => this.#stopRender?.(),
        ...subscriptions,
        () => {
          if (this.#rendered) this.#renderer.clear();
        },
        ...keys.map((key) => () => this.release(key)),
        () => this.emit("destroy", undefined),
      ]);
    },
  };

  #requestRender(): void {
    if (!this.#queued && !this.signal.aborted) {
      this.#queued = true;
      this.#renderWork = Promise.resolve().then(() => {
        this.#queued = false;
        if (!this.signal.aborted) this.#render();
      });
      void this.#renderWork.catch(this.frame.reportError);
    }
  }

  #render(): void {
    this.#renderVersion++;
    const transient: Array<() => void> = [];
    for (const [key, resource] of this.#resources) {
      if (!resource.untilRender) continue;
      this.#resources.delete(key);
      transient.push(resource.dispose);
    }
    runAll(transient.reverse());
    if (this.signal.aborted) return;
    this.emit("beforeRender", undefined);
    if (this.signal.aborted) return;
    this.#stopRender?.();
    let result: { content: Child } | { error: unknown } | undefined;
    let tracking = true;
    const dispose = effect(() => {
      if (!tracking) {
        this.#requestRender();
        return;
      }
      tracking = false;
      try {
        result = { content: withDocument(this.element.ownerDocument, () => this.render()) };
      } catch (error) {
        result = { error };
      }
    });
    const output = result;
    result = undefined;
    if (this.signal.aborted) {
      dispose();
      return;
    }
    this.#stopRender = dispose;
    if (output && "error" in output) throw output.error;
    this.#rendered = true;
    this.#renderer.render(output?.content);
    if (!this.signal.aborted) this.emit("afterRender", undefined);
  }
}
