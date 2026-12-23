import { EventEmitter } from "./event-emitter.js";
import { withDocument } from "./document.js";
import { runAll } from "./lifecycle.js";
import type { Router } from "./hash-router.js";
import { State } from "./state.js";
import { ensureElementId } from "./utilities.js";
import { Renderer, setOutlet } from "./renderer.js";
import { jsx } from "./jsx-runtime.js";
import type { Component } from "./jsx-types.js";
import { useFrame } from "./hooks.js";
import { sameComponent } from "./hmr.js";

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
  readonly type: Component<never>;
  readonly renderer: Renderer;
  mounted: boolean;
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
  #ready: Promise<void> = Promise.resolve();
  #version = 0;
  #destroyed = false;

  constructor(element: Element, options: ViewFrameOptions<AppData> = {}) {
    super();
    this.element = element;
    this.id = ensureElementId(element);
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

  find(target: string | Element): ViewFrame<AppData> | undefined {
    if (target === this.id || target === this.element) return this;
    for (const child of this.#children.values()) {
      const match = child.find(target);
      if (match) return match;
    }
    return undefined;
  }

  async mount<Props extends object>(
    type: Component<Props>,
    props: NoInfer<Props>,
  ): Promise<boolean> {
    if (this.#destroyed) throw new Error("This view frame has been destroyed");
    let mount = this.#mount;
    if (!mount || !sameComponent(mount.type, type)) {
      const version = this.#version + 1;
      this.unmount();
      if (this.#destroyed || this.#version !== version) return false;
      mount = this.#mount = {
        type,
        mounted: false,
        renderer: new Renderer(this.element, this as unknown as ViewFrame),
      };
    }
    const current = mount;
    const ready = (this.#ready = Promise.resolve().then(() => {
      if (this.#mount !== current || ready !== this.#ready) return;
      try {
        current.renderer.render(withDocument(this.element.ownerDocument, () => jsx(type, props)));
        if (this.#mount === current && !current.mounted) {
          this.emit("ready", this);
          current.mounted = true;
        }
      } catch (error) {
        if (this.#mount === current && !current.mounted) {
          this.#mount = undefined;
          try {
            this.#dispose(current);
          } catch (cleanupError) {
            throw new AggregateError([error, cleanupError]);
          }
        }
        throw error;
      }
    }));
    await ready;
    return this.#mount === current && this.#ready === ready;
  }

  mountChild<Props extends object>(
    element: Element,
    type: Component<Props>,
    props: NoInfer<Props>,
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
    void child.mount(type, props).catch(this.reportError);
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
        await this.#mount?.renderer.whenReady();
        const children = this.children();
        await Promise.all(children.map((child) => child.whenReady()));
        if (
          ready === this.#ready &&
          children.length === this.#children.size &&
          children.every((child) => this.#children.get(child.element) === child)
        )
          return;
      } catch (error) {
        if (ready === this.#ready) throw error;
      }
    }
  }

  unmount(): void {
    this.#version++;
    const mount = this.#mount;
    this.#mount = undefined;
    this.#ready = Promise.resolve();
    this.#dispose(mount);
  }

  destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    if (this.#parent) this.#parent.#children.delete(this.element);
    this.#parent = undefined;
    runAll([() => this.unmount(), () => this.emit("destroy", this)]);
  }

  #dispose(mount: Mount | undefined): void {
    const children = this.children();
    runAll([() => mount?.renderer.clear(), ...children.map((child) => () => child.destroy())]);
  }
}

export interface OutletProps<Props extends object> {
  component: Component<Props>;
  props: NoInfer<Props>;
  tag?: keyof HTMLElementTagNameMap;
}

export function Outlet<Props extends object>({
  component,
  props,
  tag = "div",
}: OutletProps<Props>): Element {
  const frame = useFrame();
  const host = jsx(tag, {});
  setOutlet(host, {
    owner: frame,
    update: (element) => frame.mountChild(element, component, props),
    remove: (element) => frame.unmountChild(element),
  });
  return host;
}
