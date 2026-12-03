import { EventEmitter } from "./event-emitter.js";
import { withDocument } from "./jsx-runtime.js";
import { runAll } from "./lifecycle.js";
import type { Router } from "./router.js";
import { State } from "./state.js";
import { nodeId } from "./utilities.js";
import { updateProps, viewLifecycle } from "./view.js";
import type { ViewConstructor, ViewInstance, ViewLifecycle } from "./view.js";

export interface ViewFrameOptions<AppData extends object> {
  readonly state?: State<AppData>;
  readonly router?: Router;
  readonly onError?: (error: unknown) => void;
}

interface ViewFrameEvents<AppData extends object> {
  ready: ViewFrame<AppData>;
  destroy: ViewFrame<AppData>;
}

interface Mount {
  readonly type: object;
  readonly view: ViewLifecycle;
  readonly cancel: () => void;
}

export class ViewFrame<AppData extends object = Record<never, never>> extends EventEmitter<
  ViewFrameEvents<AppData>
> {
  readonly id: string;
  readonly element: Element;
  readonly state: State<AppData>;
  readonly router: Router | undefined;
  readonly reportError: (error: unknown) => void;
  readonly #children = new Map<Element, ViewFrame<AppData>>();
  #parent: ViewFrame<AppData> | undefined;
  #mount: Mount | undefined;
  #ready: Promise<boolean> = Promise.resolve(false);
  #version = 0;
  #destroyed = false;

  constructor(element: Element, options: ViewFrameOptions<AppData> = {}) {
    super();
    this.element = element;
    this.id = nodeId(element);
    this.state = options.state ?? new State<AppData>();
    this.router = options.router;
    this.reportError = options.onError ?? ((error) => console.error(error));
  }

  get parent(): ViewFrame<AppData> | undefined {
    return this.#parent;
  }

  children(): readonly ViewFrame<AppData>[] {
    return [...this.#children.values()];
  }

  get(target: string | Element): ViewFrame<AppData> | undefined {
    if (target === this.id || target === this.element) return this;
    for (const child of this.#children.values()) {
      const match = child.get(target);
      if (match) return match;
    }
    return undefined;
  }

  async mountView<Props extends object, Instance extends ViewInstance<Props>>(
    type: ViewConstructor<Props, AppData, Instance>,
    props: NoInfer<Readonly<Props>>,
  ): Promise<Instance | undefined> {
    if (this.#destroyed) throw new Error("This view frame has been destroyed");
    const current = this.#mount;
    if (current?.type === type && current.view instanceof type) {
      current.view[updateProps](props);
      return (await this.#ready) && this.#mount === current ? current.view : undefined;
    }

    const version = this.#version + 1;
    this.unmountView();
    if (this.#destroyed || this.#version !== version) return undefined;

    const ready = Promise.withResolvers<boolean>();
    this.#ready = ready.promise;
    let view: Instance;
    try {
      view = withDocument(this.element.ownerDocument, () => new type({ owner: this, props }));
    } catch (error) {
      ready.reject(error);
      await ready.promise;
      return undefined;
    }
    if (this.#version !== version) {
      ready.resolve(false);
      view[viewLifecycle].dispose();
      return undefined;
    }

    const mount: Mount = { type, view, cancel: () => ready.resolve(false) };
    this.#mount = mount;
    void this.#start(mount, ready);
    return (await ready.promise) && this.#mount === mount ? view : undefined;
  }

  async invoke<Props extends object, Instance extends ViewInstance<Props>, Result>(
    type: ViewConstructor<Props, AppData, Instance>,
    callback: (view: Instance) => Result,
  ): Promise<Result | undefined> {
    const mount = this.#mount;
    if ((await this.#ready) && this.#mount === mount && mount?.view instanceof type) {
      return callback(mount.view);
    }
    return undefined;
  }

  mountChild<Props extends object, Instance extends ViewInstance<Props>>(
    element: Element,
    type: ViewConstructor<Props, AppData, Instance>,
    props: NoInfer<Readonly<Props>>,
  ): ViewFrame<AppData> {
    if (this.#destroyed || element === this.element || !this.element.contains(element)) {
      throw new Error("A child view frame requires a host inside its parent");
    }

    let child = this.#children.get(element);
    if (!child) {
      child = new ViewFrame(element, {
        state: this.state,
        ...(this.router && { router: this.router }),
        onError: this.reportError,
      });
      this.#children.set(element, child);
      child.#parent = this;
    }
    void child.mountView(type, props).catch(this.reportError);
    return child;
  }

  unmountChild(element: Element): void {
    this.#children.get(element)?.destroy();
  }

  async whenReady(): Promise<void> {
    while (!this.#destroyed) {
      const ready = this.#ready;
      try {
        await ready;
        if (ready !== this.#ready) continue;
        const pending = this.#mount?.view[viewLifecycle].pending();
        await pending;
        const children = this.children();
        await Promise.all(children.map((child) => child.whenReady()));
        if (
          ready === this.#ready &&
          pending === this.#mount?.view[viewLifecycle].pending() &&
          children.length === this.#children.size &&
          children.every((child) => this.#children.get(child.element) === child)
        )
          return;
      } catch (error) {
        if (ready === this.#ready) throw error;
      }
    }
  }

  unmountView(): void {
    this.#version++;
    const mount = this.#mount;
    this.#mount = undefined;
    this.#ready = Promise.resolve(false);
    mount?.cancel();
    this.#dispose(mount);
  }

  destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    if (this.#parent) this.#parent.#children.delete(this.element);
    this.#parent = undefined;
    runAll([() => this.unmountView(), () => this.emit("destroy", this)]);
  }

  async #start(mount: Mount, ready: PromiseWithResolvers<boolean>): Promise<void> {
    try {
      await Promise.resolve();
      if (this.#mount !== mount) return;
      await mount.view[viewLifecycle].start();
      if (this.#mount === mount) {
        this.emit("ready", this);
        ready.resolve(true);
      }
    } catch (error) {
      if (this.#mount !== mount) return;
      this.#mount = undefined;
      try {
        this.#dispose(mount);
        ready.reject(error);
      } catch (cleanupError) {
        ready.reject(new AggregateError([error, cleanupError]));
      }
    }
  }

  #dispose(mount: Mount | undefined): void {
    const children = this.children();
    runAll([
      () => mount?.view[viewLifecycle].dispose(),
      ...children.map((child) => () => child.destroy()),
    ]);
  }
}
