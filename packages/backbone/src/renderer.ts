import type { ReadonlySignal } from "@preact/signals-core";
import { createInstance } from "./component.js";
import { sameComponent } from "./hmr.js";
import { Scheduler } from "./scheduler.js";
import type { Scope } from "./hooks.js";
import {
  childNodes,
  createRegion,
  getKey,
  getRegion,
  isJSXText,
  type Region,
} from "./dom-nodes.js";
import {
  hasBindings,
  isJSXElement,
  namespaceChild,
  patchBindings,
  signalAttributes,
  signalContent,
  syncSelectValue,
  updateElementSignals,
  updateRef,
} from "./dom-bindings.js";
import type { Child, Key } from "./jsx-types.js";
import { runAll, runSafely } from "./lifecycle.js";
import { SignalSubscription } from "./reactivity.js";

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
      current.getAttribute("is") === next.getAttribute("is")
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
    if (reactive?.some((input) => input.name === attribute)) continue;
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
    patchAttributes(current, next);
    const before = signalContent(current);
    const after = signalContent(next);
    if (before && !after) {
      // Only allocate anchors when a sole signal gains siblings. Keep its
      // existing subscription, nested scopes and DOM inside the new range.
      const first = next.firstChild && getRegion(next.firstChild);
      if (first && first.source === before) {
        const range = createRegion(current.ownerDocument, before);
        current.insertBefore(range.start, current.firstChild);
        current.appendChild(range.end);
        moveContent(current, range);
      } else current.replaceChildren();
    } else if (!before && after) {
      const first = current.firstChild && getRegion(current.firstChild);
      if (first && first.source === after) {
        patchChildren(current, [first.start]);
        first.start.remove();
        first.end.remove();
        moveContent(first, current);
      } else current.replaceChildren();
    }
    if (!after) patchChildren(current, siblings(next.firstChild));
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

// A component may span several siblings. Save nextSibling before detaching
// each member, and use the detached end marker for a newly created range.
function place(parent: Element, start: Node, before: Node | null): void {
  const end = endOf(start);
  let node = start;
  while (true) {
    const next = node.nextSibling ?? end;
    if (node.parentNode === parent && node.isConnected && parent.moveBefore)
      parent.moveBefore(node, before);
    else parent.insertBefore(node, before);
    if (node === end) return;
    node = next;
  }
}

function remove(parent: Element, start: Node): void {
  const end = endOf(start);
  let node = start;
  while (node !== end) {
    const next = node.nextSibling!;
    parent.removeChild(node);
    node = next;
  }
  parent.removeChild(end);
}

function patchChildren(parent: Element, desired: readonly Node[], region?: Region): void {
  const first = () => (region ? region.start.nextSibling : parent.firstChild);
  const end = region?.end ?? null;
  if (!desired.length && !region) {
    if (parent.firstChild) parent.replaceChildren();
    return;
  }
  if (first() === end) {
    for (const child of desired) {
      if (getRegion(child)) place(parent, child, end);
      else parent.insertBefore(child, end);
    }
    return;
  }

  const existing = siblings(first(), region?.end);
  if (
    existing.length === desired.length &&
    desired.every((next, i) => {
      const current = existing[i]!;
      return (
        current === next ||
        (next.parentNode !== parent && getKey(current) === getKey(next) && canReuse(current, next))
      );
    })
  ) {
    for (let i = 0; i < desired.length; i++) patchNode(existing[i]!, desired[i]!);
    return;
  }

  const keyed = new Map<Key, Node>();
  const unkeyed: Node[] = [];
  for (const child of existing) {
    const key = getKey(child);
    if (key === undefined) unkeyed.push(child);
    else keyed.set(key, child);
  }
  // Only positional matching can steal an explicitly supplied sibling.
  const remaining = new Set(unkeyed);
  const supplied = unkeyed.length ? new Set(desired) : undefined;
  let index = 0;
  const order: Node[] = [];
  for (const next of desired) {
    const key = getKey(next);
    let candidate: Node | undefined;
    if (key !== undefined) {
      candidate = keyed.get(key);
      if (candidate && canReuse(candidate, next)) keyed.delete(key);
      else candidate = undefined;
    } else {
      candidate = remaining.has(next) ? next : unkeyed[index];
      index++;
      if (
        candidate &&
        remaining.has(candidate) &&
        (candidate === next || !supplied!.has(candidate)) &&
        canReuse(candidate, next)
      )
        remaining.delete(candidate);
      else candidate = undefined;
    }
    order.push(candidate ?? next);
  }

  if (!region && remaining.size + keyed.size === existing.length) parent.replaceChildren();
  else {
    for (const old of keyed.values()) remove(parent, old);
    for (const old of remaining) remove(parent, old);
  }

  // Consume both ends. A rotation or distant swap must not move all the
  // untouched siblings between the two changed positions.
  let cursor = first();
  let before: Node | null = end;
  let right = order.length - 1;
  for (let left = 0; left <= right;) {
    const head = order[left]!;
    if (head !== cursor) {
      const tail = order[right]!;
      if (tail.parentNode === parent && endOf(tail).nextSibling === before) {
        before = tail;
        right--;
        continue;
      }
      if (tail === cursor) {
        cursor = endOf(tail).nextSibling;
        place(parent, tail, before);
        before = tail;
        right--;
        continue;
      }
      place(parent, head, cursor);
    }
    cursor = endOf(head).nextSibling;
    left++;
  }
  for (let i = 0; i < order.length; i++) patchNode(order[i]!, desired[i]!);
}

function checkKey(seen: Set<Key> | undefined, key: Key): Set<Key> {
  seen ??= new Set();
  if (seen.has(key)) throw new Error(`Duplicate JSX key "${key}"`);
  seen.add(key);
  return seen;
}

function validateDescendants(parent: Node): void {
  let seen: Set<Key> | undefined;
  for (let child = parent.firstChild; child; child = endOf(child).nextSibling) {
    const key = getKey(child);
    if (key !== undefined) seen = checkKey(seen, key);
    if (isElement(child) && child.firstChild && !signalContent(child)) validateDescendants(child);
  }
}

function desiredChildren(parent: Element, content: Child): readonly Node[] {
  const nodes: Node[] = [];
  let seen: Set<Key> | undefined;
  let end: Node | undefined;
  for (const node of childNodes(parent.ownerDocument, content)) {
    if (node === end) continue;
    const child = namespaceChild(parent, node);
    const key = getKey(child);
    if (key !== undefined) seen = checkKey(seen, key);
    if (isElement(child) && child.firstChild && !signalContent(child)) validateDescendants(child);
    nodes.push(child);
    end = getRegion(node)?.end;
  }
  return nodes;
}

type Mounts = Set<Element | Region>;
// Shared until the scope has something to attach.
const emptyMounts: ReadonlySet<Element | Region> = new Set();

function collectMounts(first: Node | null, mounts: Mounts, end?: Node): void {
  for (let child = first; child && child !== end; child = endOf(child).nextSibling) {
    const region = getRegion(child);
    if (region) {
      mounts.add(region);
    } else if (isElement(child)) {
      if (hasBindings(child)) mounts.add(child);
      if (child.firstChild && !signalContent(child)) collectMounts(child.firstChild, mounts);
    }
  }
}

const contentBinding = Symbol("content");
type ContentTarget = (Element | Region) & { [contentBinding]?: ContentSubscription | undefined };

class ContentSubscription extends SignalSubscription<Child> {
  scope?: RenderScope;
  constructor(
    source: ReadonlySignal<Child>,
    public target: ContentTarget,
  ) {
    super(source);
  }
}

function moveContent(from: ContentTarget, to: ContentTarget) {
  const subscription = from[contentBinding];
  if (!subscription) return;
  from[contentBinding] = undefined;
  to[contentBinding] = subscription;
  subscription.target = to;
  if (subscription.scope) subscription.scope.root = to;
}

class RenderScope {
  context: Scope | undefined;
  #mounted = emptyMounts;
  #regions?: Map<Region, { scope: RenderScope; instance: ReturnType<typeof createInstance> }>;
  #version = 0;

  constructor(
    public root: Element | Region,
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
    const desired = desiredChildren(parent, content);
    patchChildren(parent, desired, region);
    this.#updateEffects(region ? region.start.nextSibling : parent.firstChild, region?.end);
    if (region) syncSelectValue(parent);
  }

  clear(): void {
    if ("nodeType" in this.root) this.root.replaceChildren();
    this.#updateEffects(null);
  }

  #parent(): Element | null {
    if ("nodeType" in this.root) return this.root;
    const parent = this.root.start.parentElement;
    return this.root.end.parentElement === parent ? parent : null;
  }

  #updateEffects(first: Node | null, end?: Node): void {
    const version = ++this.#version;
    const previous = this.#mounted;
    if (
      !previous.size &&
      (!first || first === end || (first.nodeType === 3 && first.nextSibling === (end ?? null)))
    )
      return;
    const current: Mounts = new Set();
    collectMounts(first, current, end);
    if (!current.size && !previous.size) return;
    this.#mounted = current.size ? current : emptyMounts;

    // Reuse one error collector for the commit. A broken ref or subscription
    // must not prevent the remaining bindings from connecting or detaching.
    const isCurrent = () => this.#version === version;
    runSafely((attempt) => {
      for (const target of [...previous].reverse()) {
        if (this.#mounted.has(target)) continue;
        if ("nodeType" in target) {
          attempt(() => this.#bindContent(target));
          attempt(() => updateElementSignals(target, false));
          attempt(() => updateRef(target));
        } else attempt(() => this.#disconnectRegion(target));
      }
      for (const target of current) {
        if (!isCurrent()) break;
        if ("nodeType" in target) {
          attempt(() => updateElementSignals(target, true));
          if (!isCurrent()) break;
          attempt(() => updateRef(target, isCurrent));
          if (!isCurrent()) break;
          attempt(() => this.#bindContent(target, signalContent(target)));
        } else attempt(() => this.#connectRegion(target));
      }
    });
  }

  #bindContent(element: ContentTarget, source?: ReadonlySignal<Child>): void {
    const previous = element[contentBinding];
    if (previous?.source === source) return;
    const version = this.#version;
    if (previous) {
      element[contentBinding] = undefined;
      if (previous.scope) {
        let transfer = false;
        runAll([
          () => {
            previous.stop();
            transfer = !!source && version === this.#version;
          },
          () => {
            if (!transfer) previous.scope!.#updateEffects(null);
          },
        ]);
      } else previous.stop();
    }
    if (!source || version !== this.#version) return;
    const subscription = new ContentSubscription(source, element);
    element[contentBinding] = subscription;
    if (previous?.scope) subscription.scope = previous.scope;
    try {
      subscription.start(
        (value) => {
          const element = subscription.target;
          if (
            "nodeType" in element &&
            !subscription.scope &&
            (typeof value === "string" || typeof value === "number" || typeof value === "bigint")
          ) {
            const text = element.firstChild;
            const next = String(value);
            if (text?.nodeType === 3 && !text.nextSibling) {
              if (text.nodeValue !== next) text.nodeValue = next;
            } else if (next) element.textContent = next;
            else element.replaceChildren(element.ownerDocument.createTextNode(""));
          } else {
            const scope = (subscription.scope ??= new RenderScope(element, this.scheduler));
            scope.context = this.context;
            scope.render(value);
          }
          if ("nodeType" in element) syncSelectValue(element);
        },
        ("nodeType" in element ? element : element.start).ownerDocument,
      );
    } catch (error) {
      if (subscription.target[contentBinding] === subscription) {
        subscription.target[contentBinding] = undefined;
        if (subscription.scope) subscription.scope.#updateEffects(null);
      }
      throw error;
    }
  }

  #connectRegion(region: Region): void {
    const source = region.source;
    if (!("type" in source)) return this.#bindContent(region, source);
    let mounted = this.#regions?.get(region);
    if (!mounted) {
      const scope = new RenderScope(region, this.scheduler);
      const instance = createInstance(
        source,
        this.scheduler,
        region.start.ownerDocument,
        (content, context) => {
          scope.context = context;
          scope.render(content);
        },
        this.context,
      );
      mounted = { scope, instance };
      (this.#regions ??= new Map()).set(region, mounted);
    }
    mounted.instance.update(source);
  }

  #disconnectRegion(region: Region): void {
    if (!("type" in region.source)) return this.#bindContent(region);
    const mounted = this.#regions?.get(region);
    if (!mounted) return;
    this.#regions!.delete(region);
    runAll([() => mounted.scope.#updateEffects(null), () => mounted.instance.dispose()]);
  }
}

export class Renderer {
  readonly #scope: RenderScope;
  readonly #scheduler: Scheduler;
  #factory: ReturnType<typeof createInstance> | undefined;

  constructor(
    private readonly root: Element,
    { onError }: { onError?: (error: unknown) => void } = {},
  ) {
    this.#scheduler = new Scheduler(onError);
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
      "factory",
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
