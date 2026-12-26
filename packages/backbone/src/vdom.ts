import {
  Component as PreactComponent,
  Fragment as PreactFragment,
  createRef,
  type RefObject,
  h,
  render,
  type ComponentChildren,
  type VNode,
} from "preact";
import type { ReadonlySignal } from "@preact/signals-core";
import { createInstance, type Invocation } from "./component.js";
import { isRef, resolveStyle, setReactiveProperty, updateRef } from "./dom-bindings.js";
import { fragments, invocations } from "./dom-nodes.js";
import { familyOf } from "./hmr.js";
import type { Scope } from "./hooks.js";
import type { Child, Component, IntrinsicElements as Tags, Key } from "./jsx-types.js";
import { isSignal, renderEffect } from "./reactivity.js";
import { runAll } from "./lifecycle.js";
import { Scheduler } from "./scheduler.js";

export * from "./index.js";

export declare namespace JSX {
  export type Element = VNode<any>;
  export type ElementType = keyof Tags | Component<never>;
  export type IntrinsicElements = Tags;
  export interface ElementChildrenAttribute {
    children: object;
  }
  export interface IntrinsicAttributes {
    key?: Key;
  }
}

// Preact batches updates across roots. Track only this renderer's work and
// release children that a parent removed before their turn in the queue.
class VirtualScheduler extends Scheduler {
  rendering = false;
  readonly #dirty = new Set<PreactComponent>();
  #batch: PromiseWithResolvers<void> | undefined;

  request(view: PreactComponent) {
    if (this.#dirty.has(view)) return;
    if (!this.#dirty.size) {
      this.beginRender();
      this.#batch = Promise.withResolvers<void>();
      this.tasks.add(this.#batch.promise);
    }
    this.#dirty.add(view);
    view.forceUpdate();
  }

  report(error: unknown) {
    if (this.rendering) throw error;
    this.enqueue(() => {
      throw error;
    }, 0);
  }

  finish(view: PreactComponent) {
    if (this.#dirty.delete(view) && !this.#dirty.size) {
      this.tasks.delete(this.#batch!.promise);
      this.#batch!.resolve();
      this.#batch = undefined;
    }
  }
}

interface Context {
  backbone: Owner;
  select?: Select;
}

interface Owner {
  scheduler: VirtualScheduler;
  document: Document;
  scope?: Scope;
}

// Preact owns reconciliation and refs. The existing Backbone instance owns
// signal tracking, hook state, context, refresh and task scheduling.
class View extends PreactComponent<{ input: Invocation }> {
  declare context: Context;
  readonly #instance: ReturnType<typeof createInstance>;
  readonly #owner: Owner;
  #revision = 0;
  #failed = false;
  #content: ComponentChildren;

  constructor(props: { input: Invocation }, context: Context) {
    super(props, context);
    const { scheduler, document, scope } = context.backbone;
    this.#owner = { scheduler, document };
    this.#instance = createInstance(
      props.input,
      scheduler,
      document,
      (content, owner) => {
        if (this.#owner.scope && this.#owner.scope !== owner) this.#revision++;
        this.#owner.scope = owner;
        this.#content = childrenOf(content);
      },
      scope,
      () => scheduler.request(this),
    );
  }

  override getChildContext() {
    return { backbone: this.#owner };
  }

  override render() {
    this.#owner.scheduler.finish(this);
    try {
      this.#instance.update(this.props.input);
      this.#failed = false;
    } catch (error) {
      // A mounted component can retry its own failed evaluation on the next
      // signal change. Initial mount failures need the root error boundary.
      if (!this.#owner.scope) throw error;
      this.#failed = true;
      this.#owner.scheduler.report(error);
    }
    return this.#revision
      ? h(PreactFragment, { key: this.#revision }, this.#content)
      : this.#content;
  }

  override componentDidMount() {
    this.#instance.flush();
  }
  override componentDidUpdate() {
    if (this.#failed) return;
    this.context.select?.sync();
    this.#instance.flush();
  }
  override componentWillUnmount() {
    this.#owner.scheduler.finish(this);
    this.#instance.dispose();
  }
}

// Give each component family a stable Preact type so a key cannot transfer
// hooks between two unrelated functions.
const views = new WeakMap<object, typeof View>();
function component(input: Invocation, key?: Key): JSX.Element {
  const family = familyOf(input.type) ?? input.type;
  let view = views.get(family);
  if (!view) {
    view = class extends View {};
    views.set(family, view);
  }
  const node = h(view, { input, key });
  invocations.set(node, input);
  return node;
}

type Props = Record<string, unknown> & { children?: Child; key?: Key };
type BindingProps = { source: ReadonlySignal<Child> };

class Binding extends PreactComponent<BindingProps> {
  declare context: Context;
  #content: ComponentChildren;
  readonly #tracker = renderEffect(
    () => {
      this.#content = childrenOf(this.props.source.value);
    },
    () => this.context.backbone.scheduler.request(this),
  );

  override render() {
    this.context.backbone.scheduler.finish(this);
    this.#tracker.execute();
    return this.#content;
  }

  override componentDidUpdate() {
    this.context.select?.sync();
  }

  override componentWillUnmount() {
    this.context.backbone.scheduler.finish(this);
    this.#tracker.dispose();
  }
}

type AttributeProps = {
  host: RefObject<Element>;
  inputs: Record<string, unknown> | undefined;
  userRef: unknown;
};

// Keep the native tag as Preact's reconciliation boundary. Only hosts with
// signals or refs need a non-rendering child to manage their subscriptions.
class Attributes extends PreactComponent<AttributeProps> {
  declare context: Context;
  #element: Element | undefined;
  #tracker?: ReturnType<typeof renderEffect>;

  override render() {
    return null;
  }

  #commit() {
    const element = this.props.host.current!;
    this.#element = element;
    this.context.backbone.scheduler.finish(this);
    if (this.props.inputs || this.#tracker) {
      this.#tracker ??= renderEffect(
        () => {
          const { inputs } = this.props;
          for (const name in inputs) {
            const input = inputs[name];
            const value = isSignal(input) ? input.value : input;
            setReactiveProperty(element, name, name === "style" ? resolveStyle(value) : value);
          }
        },
        () => this.context.backbone.scheduler.request(this),
      );
      this.#tracker.execute();
    }
    this.context.select?.sync();
    const ref = this.props.userRef;
    if (isRef(ref)) updateRef(element, () => this.#element === element, ref);
    else updateRef(element);
  }

  override componentDidMount() {
    this.#commit();
  }

  override componentDidUpdate() {
    this.#commit();
  }

  override componentWillUnmount() {
    this.context.backbone.scheduler.finish(this);
    const element = this.#element;
    this.#element = undefined;
    if (element) runAll([() => this.#tracker?.dispose(), () => updateRef(element)]);
  }
}

class Select extends PreactComponent<{ props: Props }> {
  override getChildContext() {
    return { select: this };
  }

  override render() {
    return element("select", this.props.props);
  }

  // Descendants may commit independently, including a range with no DOM left.
  sync() {
    const select = this.base as HTMLSelectElement;
    const input = this.props.props.value;
    const value = isSignal(input) ? input.peek() : input;
    if (value != null && select.value !== String(value)) select.value = String(value);
  }
}

function childrenOf(child: Child): ComponentChildren {
  if (Array.isArray(child)) return child.map(childrenOf);
  if (isSignal(child)) return h(Binding, { source: child });
  if (child && typeof child === "object" && "nodeType" in child)
    throw new TypeError("Use a ref for DOM nodes in vaporMode");
  return child;
}

function element(tag: string, props: Props, key?: Key): JSX.Element {
  const attributes: Record<string, unknown> = { key };
  let inputs: Record<string, unknown> | undefined;
  for (let name in props) {
    if (
      name === "key" ||
      name === "children" ||
      name === "dangerouslySetInnerHTML" ||
      name === "ref"
    )
      continue;
    const value = props[name];
    if (
      isSignal(value) ||
      (name === "style" &&
        value &&
        typeof value === "object" &&
        Object.values(value).some(isSignal))
    ) {
      (inputs ??= {})[name] = value;
      // Give Preact a placeholder so it also removes a retired binding.
      attributes[name] = name === "style" ? "" : null;
      continue;
    }
    if (name.startsWith("on:")) name = "on" + name.slice(3);
    if (name === "onDoubleClick") name = "ondblclick";
    if (value != null && !(name === "style" && value === "")) attributes[name] = value;
  }
  const children = childrenOf(props.children);
  if (!inputs && !props.ref) return h(tag, attributes, children);
  const host = createRef<Element>();
  attributes.ref = host;
  const binding = h(Attributes, { host, inputs, userRef: props.ref, key: "" });
  return h(tag, attributes, Array.isArray(children) ? [...children, binding] : [children, binding]);
}

export function Fragment(props: { children?: Child }): JSX.Element {
  const node = h(PreactFragment, null, childrenOf(props.children));
  fragments.set(node, props.children);
  return node;
}

export function jsx(type: string | Component<never>, props: Props, key = props.key): JSX.Element {
  if (type === Fragment && key === undefined) return Fragment(props);
  if (type === "select") return h(Select, { props, key });
  if (typeof type === "string") return element(type, props, key);
  return component({ type, props }, key);
}

export const jsxs = jsx;
export const jsxDEV = jsx;

export function createElement(type: string | Component<never>, props: Props, ...children: Child[]) {
  if (!children.length) return jsx(type, props);
  return jsx(type, { ...props, children: children.length === 1 ? children[0] : children });
}

class Root extends PreactComponent<{ owner: Owner; content: Child }> {
  #failed = false;
  override componentDidCatch(error: unknown) {
    const { scheduler } = this.props.owner;
    scheduler.report(error);
    this.#failed = true;
    this.forceUpdate();
  }

  override getChildContext() {
    return { backbone: this.props.owner };
  }
  override render() {
    if (!this.#failed) return childrenOf(this.props.content);
    this.#failed = false;
    return null;
  }
}

export class Renderer {
  readonly #owner: Owner;
  #mounted = false;
  constructor(
    private readonly root: Element,
    { onError }: { onError?: (error: unknown) => void } = {},
  ) {
    this.#owner = { scheduler: new VirtualScheduler(onError), document: root.ownerDocument };
  }

  render(content: Child | (() => Child)): void {
    this.#owner.scheduler.beginRender();
    const value = typeof content === "function" ? component({ type: content, props: {} }) : content;
    if (!this.#mounted) {
      this.root.replaceChildren();
      this.#mounted = true;
    }
    this.#commit(h(Root, { owner: this.#owner, content: value }));
  }

  #commit(tree: JSX.Element | null) {
    const previous = this.#owner.scheduler.rendering;
    this.#owner.scheduler.rendering = true;
    try {
      render(tree, this.root);
    } finally {
      this.#owner.scheduler.rendering = previous;
    }
  }

  whenReady(): Promise<void> {
    return this.#owner.scheduler.whenReady();
  }

  clear(): void {
    this.#owner.scheduler.beginRender();
    this.#mounted = false;
    this.#commit(null);
  }
}
