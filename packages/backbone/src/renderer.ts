import { createInstance } from "./component.js";
import { sameComponent } from "./hmr.js";
import { Scheduler } from "./scheduler.js";
import type { Scope } from "./hooks.js";
import type { ViewFrame } from "./view-frame.js";
import { childNodes, getKey, getRegion, isJSXText, type Region } from "./dom-nodes.js";
import {
  hasBindings,
  isJSXElement,
  namespaceChild,
  patchBindings,
  signalAttributes,
  syncSelectValue,
  updateElementSignals,
  updateRef,
} from "./dom-bindings.js";
import type { Child, Key } from "./jsx-types.js";
import { runAll } from "./lifecycle.js";
import { SignalSubscription } from "./reactivity.js";

interface Outlet {
  readonly owner: object;
  update(element: Element): void;
  remove(element: Element): void;
}

const outlets = new WeakMap<Element, Outlet>();

export function setOutlet(element: Element, outlet: Outlet): void {
  outlets.set(element, outlet);
}

function isElement(node: Node): node is Element {
  return node.nodeType === 1;
}

function canReuse(current: Node, next: Node): boolean {
  if (current === next) return true;
  if (isElement(current) && isElement(next)) {
    return (
      isJSXElement(current) &&
      isJSXElement(next) &&
      current.localName === next.localName &&
      current.namespaceURI === next.namespaceURI &&
      current.getAttribute("is") === next.getAttribute("is") &&
      outlets.get(current)?.owner === outlets.get(next)?.owner
    );
  }
  if (isJSXText(current) && isJSXText(next)) return true;
  const left = getRegion(current)?.source;
  const right = getRegion(next)?.source;
  if (!left || !right) return false;
  return "type" in left
    ? "type" in right && sameComponent(left.type, right.type)
    : !("type" in right);
}

function patchAttributes(current: Element, next: Element): void {
  const reactive = signalAttributes(next);
  for (const attribute of current.getAttributeNames()) {
    if (reactive?.has(attribute)) continue;
    const existing = current.getAttributeNode(attribute);
    if (existing && !next.hasAttributeNS(existing.namespaceURI, existing.localName)) {
      current.removeAttributeNode(existing);
    }
  }
  for (const { name, localName, namespaceURI, value } of next.attributes) {
    const existing = current.getAttributeNodeNS(namespaceURI, localName);
    if (existing?.value !== value || existing.name !== name) {
      if (namespaceURI) current.setAttributeNS(namespaceURI, name, value);
      else current.setAttribute(name, value);
    }
  }
}

function patchNode(current: Node, next: Node): void {
  if (current === next) return;
  if (isElement(current) && isElement(next)) {
    const outlet = outlets.get(next);
    if (outlet) {
      // The child frame owns the host ID, attributes and subtree.
      outlets.set(current, outlet);
      return;
    }
    patchAttributes(current, next);
    patchChildren(current, siblings(next.firstChild));
    patchBindings(current, next);
    return;
  }
  const region = getRegion(current);
  const desired = getRegion(next);
  if (region && desired) region.source = desired.source;
  else if (current.nodeValue !== next.nodeValue) {
    current.nodeValue = next.nodeValue;
  }
}

function endOf(node: Node): Node {
  return getRegion(node)?.end ?? node;
}

function siblings(first: Node | null, end?: Node): Node[] {
  const children: Node[] = [];
  for (let node = first; node && node !== end; node = endOf(node).nextSibling) {
    children.push(node);
  }
  return children;
}

function* members(start: Node): IterableIterator<Node> {
  const end = endOf(start);
  let node = start;
  while (node !== end) {
    const next = node.nextSibling ?? end;
    yield node;
    node = next;
  }
  yield end;
}

function patchChildren(parent: Element, desired: readonly Node[], region?: Region): void {
  const first = () => (region ? region.start.nextSibling : parent.firstChild);
  const existing = siblings(first(), region?.end);
  if (existing.length === 0) {
    for (const child of desired) {
      for (const member of members(child)) parent.insertBefore(member, region?.end ?? null);
    }
    return;
  }
  if (existing.length === 1 && desired.length === 1) {
    const current = existing[0];
    const next = desired[0];
    if (current && next && getKey(current) === getKey(next) && canReuse(current, next)) {
      patchNode(current, next);
      return;
    }
  }
  const remaining = new Set<Node>(existing);
  // Reserve nodes explicitly supplied by the caller before matching by position.
  const supplied = new Set(desired);
  const keyed = new Map<Key, Node>();
  const unkeyed: Node[] = [];
  for (const child of existing) {
    const key = getKey(child);
    if (key === undefined) unkeyed.push(child);
    else keyed.set(key, child);
  }

  let index = 0;
  const patches: [Node, Node][] = [];
  for (const next of desired) {
    const key = getKey(next);
    const candidate = remaining.has(next)
      ? next
      : key === undefined
        ? unkeyed[index]
        : keyed.get(key);
    if (key === undefined) index++;
    if (
      candidate &&
      remaining.has(candidate) &&
      (candidate === next || !supplied.has(candidate)) &&
      canReuse(candidate, next)
    ) {
      remaining.delete(candidate);
      patches.push([candidate, next]);
    } else {
      patches.push([next, next]);
    }
  }

  for (const old of remaining) {
    for (const member of members(old)) parent.removeChild(member);
  }
  let cursor = first();
  for (const [current, next] of patches) {
    if (current !== cursor) {
      for (const member of members(current)) {
        if (member.parentNode === parent && member.isConnected && parent.moveBefore) {
          parent.moveBefore(member, cursor);
        } else {
          parent.insertBefore(member, cursor);
        }
      }
    }
    patchNode(current, next);
    cursor = endOf(current).nextSibling;
  }
}

function validateChildren(children: readonly Node[]): void {
  let seen: Set<Key> | undefined;
  for (const child of children) {
    const key = getKey(child);
    if (key !== undefined) {
      seen ??= new Set();
      if (seen.has(key)) throw new Error(`Duplicate JSX key "${key}"`);
      seen.add(key);
    }
    if (isElement(child) && child.firstChild && !outlets.has(child))
      validateChildren(siblings(child.firstChild));
  }
}

type Mounts = Map<Element | Region, Outlet | undefined>;

function collectMounts(children: readonly Node[], mounts: Mounts): void {
  for (const child of children) {
    const region = getRegion(child);
    if (region) {
      mounts.set(region, undefined);
    } else if (isElement(child)) {
      const outlet = outlets.get(child);
      if (outlet || hasBindings(child)) mounts.set(child, outlet);
      if (!outlet && child.firstChild) collectMounts(siblings(child.firstChild), mounts);
    }
  }
}

class RenderScope {
  context: Scope | undefined;
  #mounted: Mounts = new Map();
  readonly #regions = new Map<
    Region,
    {
      scope: RenderScope;
      instance?: ReturnType<typeof createInstance>;
      subscription: SignalSubscription<Child> | undefined;
    }
  >();
  #version = 0;

  constructor(
    private readonly root: Element | Region,
    private readonly scheduler: Scheduler,
  ) {}

  render(content: Child): void {
    const region = "nodeType" in this.root ? undefined : this.root;
    const parent = this.#parent();
    if (!parent) return;
    // The common signal text update needs neither a temporary DOM tree nor reconciliation.
    if (typeof content === "string" || typeof content === "number" || typeof content === "bigint") {
      const text = region ? region.start.nextSibling : parent.firstChild;
      if (
        text &&
        text.nextSibling === (region?.end ?? null) &&
        isJSXText(text) &&
        getKey(text) === undefined
      ) {
        const value = String(content);
        if (text.nodeValue !== value) text.nodeValue = value;
        if (region) syncSelectValue(parent);
        return;
      }
    }
    const desired: Node[] = [];
    let end: Node | undefined;
    for (const node of childNodes(parent.ownerDocument, content)) {
      if (node === end) continue;
      desired.push(namespaceChild(parent, node));
      end = getRegion(node)?.end;
    }
    validateChildren(desired);
    patchChildren(parent, desired, region);
    this.#updateEffects(
      siblings(region ? region.start.nextSibling : parent.firstChild, region?.end),
    );
    if (region) syncSelectValue(parent);
  }

  clear(): void {
    if ("nodeType" in this.root) this.root.replaceChildren();
    this.#updateEffects([]);
  }

  #parent(): Element | null {
    if ("nodeType" in this.root) return this.root;
    const parent = this.root.start.parentElement;
    return this.root.end.parentElement === parent ? parent : null;
  }

  #updateEffects(children: readonly Node[]): void {
    const version = ++this.#version;
    const previous = this.#mounted;
    const current: Mounts = new Map();
    collectMounts(children, current);
    this.#mounted = current;

    const disconnect = function* (scope: RenderScope): IterableIterator<() => void> {
      for (const [target, outlet] of [...previous].reverse()) {
        if (scope.#mounted.has(target)) continue;
        if ("nodeType" in target) {
          if (outlet) yield () => outlet.remove(target);
          yield () => updateElementSignals(target, false);
          yield () => updateRef(target);
        } else {
          yield () => scope.#disconnectRegion(target);
        }
      }
    };

    const connect = function* (scope: RenderScope): IterableIterator<() => void> {
      for (const [target, outlet] of current) {
        if (scope.#version !== version) break;
        if ("nodeType" in target) {
          yield () => updateElementSignals(target, true);
          if (scope.#version !== version) break;
          yield () => updateRef(target, () => scope.#version === version);
          if (outlet && previous.get(target) !== outlet && scope.#version === version) {
            yield () => outlet.update(target);
          }
        } else {
          yield () => scope.#connectRegion(target);
        }
      }
    };

    runAll([() => runAll(disconnect(this)), () => runAll(connect(this))]);
  }

  #connectRegion(region: Region): void {
    let mounted = this.#regions.get(region);
    if (!mounted) {
      mounted = { scope: new RenderScope(region, this.scheduler), subscription: undefined };
      this.#regions.set(region, mounted);
    }
    const { scope } = mounted;
    const source = region.source;
    if ("type" in source) {
      mounted.instance ??= createInstance(
        source,
        this.scheduler,
        region.start.ownerDocument,
        (content, context) => {
          scope.context = context;
          scope.render(content);
        },
        this.context,
      );
      mounted.instance.update(source);
      return;
    }
    scope.context = this.context;
    if (mounted.subscription?.source === source) return;
    mounted.subscription?.stop();
    const subscription = new SignalSubscription(source);
    mounted.subscription = subscription;
    try {
      subscription.start((content) => scope.render(content), region.start.ownerDocument);
    } catch (error) {
      if (mounted.subscription === subscription) mounted.subscription = undefined;
      throw error;
    }
  }

  #disconnectRegion(region: Region): void {
    const mounted = this.#regions.get(region);
    if (!mounted) return;
    this.#regions.delete(region);
    runAll([
      () => mounted.subscription?.stop(),
      () => mounted.scope.#updateEffects([]),
      () => mounted.instance?.dispose(),
    ]);
  }
}

export class Renderer {
  readonly #scope: RenderScope;
  readonly #scheduler: Scheduler;
  #factory: ReturnType<typeof createInstance> | undefined;

  constructor(
    private readonly root: Element,
    frame?: ViewFrame,
  ) {
    this.#scheduler = new Scheduler(frame);
    this.#scope = new RenderScope(root, this.#scheduler);
  }

  render(content: Child | (() => Child)): void {
    this.#scheduler.beginRender();
    this.#factory?.dispose();
    this.#factory = undefined;
    this.#scope.context = undefined;
    if (typeof content !== "function") {
      this.#scope.render(content);
      return;
    }
    const input = { type: content, props: {} };
    this.#factory = createInstance(
      input,
      this.#scheduler,
      this.root.ownerDocument,
      (value, context) => {
        this.#scope.context = context;
        this.#scope.render(value);
      },
      undefined,
      true,
    );
    this.#factory.update(input);
  }

  whenReady(): Promise<void> {
    return this.#scheduler.whenReady();
  }

  clear(): void {
    this.#scheduler.beginRender();
    const factory = this.#factory;
    this.#factory = undefined;
    runAll([() => this.#scope.clear(), () => factory?.dispose()]);
  }
}
