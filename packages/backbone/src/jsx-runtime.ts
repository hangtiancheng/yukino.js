import { computed as coreComputed } from "@preact/signals-core";
import type { ReadonlySignal, SignalOptions } from "@preact/signals-core";
import { htmlTagNames } from "html-tag-names";
import { mathmlTagNames } from "mathml-tag-names";
import { find, html as htmlAttributes, svg as svgAttributes } from "property-information";
import { svgTagNames } from "svg-tag-names";
import { webNamespaces } from "web-namespaces";
import type { Child, Component, IntrinsicElements as Tags, Key } from "./jsx-types.js";
import { runAll } from "./lifecycle.js";
import { isSignal, SignalSubscription } from "./reactivity.js";

export namespace JSX {
  export type Element = Node;
  export type ElementType = keyof Tags | Component<never>;
  export type IntrinsicElements = Tags;
  export interface ElementChildrenAttribute {
    children: object;
  }
  export interface IntrinsicAttributes {
    key?: Key;
  }
}

type Listener = (event: Event) => void;
type Ref = (element: Element | null) => void;
type AttributeValue = string | number | boolean;
type AttributeInput = AttributeValue | null | undefined | ReadonlySignal<unknown>;
type AttributeInputs = readonly (readonly [string, AttributeInput])[];

interface EventBinding {
  readonly type: string;
  readonly capture: boolean;
  readonly listener: Listener;
}

interface ElementBindings {
  readonly events: ReadonlyMap<string, EventBinding>;
  readonly attributeInputs?: AttributeInputs;
  readonly properties: ReadonlyMap<string, AttributeValue>;
  readonly signals: ReadonlyMap<string, SignalAttribute>;
  readonly ref?: Ref;
}

interface Attribute {
  readonly name: string | undefined;
  readonly property: string | undefined;
  readonly booleanish: boolean;
}

interface SignalAttribute {
  readonly attribute: Attribute;
  readonly source: ReadonlySignal<unknown>;
}

export interface SignalRegion {
  readonly start: Comment;
  readonly end: Comment;
  source: ReadonlySignal<Child>;
}

const htmlTags = new Set(htmlTagNames);
const svgTags = new Set(
  svgTagNames.filter((tag) => tag === "svg" || tag === "image" || !htmlTags.has(tag)),
);
const mathTags = new Set(mathmlTagNames.filter((tag) => tag === "math" || !htmlTags.has(tag)));
const propertyNames = new Set([
  "value",
  "checked",
  "selected",
  "indeterminate",
  "defaultValue",
  "defaultChecked",
]);
const bindings = new WeakMap<Element, ElementBindings>();
const nodeKeys = new WeakMap<Node, Key>();
const textNodes = new WeakSet<Node>();
const mountedRefs = new WeakMap<Element, Ref>();
const mountedSignals = new WeakMap<Element, Map<string, SignalSubscription<unknown>>>();
const regions = new WeakMap<Node, SignalRegion>();
let renderingDocument: Document | undefined;

export function withDocument<Result>(document: Document, factory: () => Result): Result {
  const previous = renderingDocument;
  renderingDocument = document;
  try {
    return factory();
  } finally {
    renderingDocument = previous;
  }
}

export function computed<Value>(
  read: () => Value,
  options?: SignalOptions<Value>,
): ReadonlySignal<Value> {
  const document = renderingDocument;
  return coreComputed(document ? () => withDocument(document, read) : read, options);
}

function currentDocument(): Document {
  return renderingDocument ?? globalThis.document;
}

function isChildList(child: Child): child is readonly Child[] {
  return Array.isArray(child);
}

export function childNodes(document: Document, content: Child): Node[] {
  const nodes: Node[] = [];
  const append = (child: Child): void => {
    if (isChildList(child)) {
      for (const nested of child) append(nested);
    } else if (isSignal(child)) {
      const start = document.createComment("");
      const end = document.createComment("");
      regions.set(start, { start, end, source: child });
      nodes.push(start, end);
    } else if (typeof child === "object" && child !== null) {
      if (child.nodeType === 11) nodes.push(...child.childNodes);
      else nodes.push(child);
    } else if (child != null && typeof child !== "boolean") {
      const text = document.createTextNode(String(child));
      textNodes.add(text);
      nodes.push(text);
    }
  };
  append(content);
  return nodes;
}

function isListener(value: unknown): value is Listener {
  return typeof value === "function";
}

function isRef(value: unknown): value is Ref {
  return typeof value === "function";
}

function eventBinding(name: string, listener: Listener): EventBinding | undefined {
  if (name.startsWith("on:")) return { type: name.slice(3), capture: false, listener };
  if (!/^on[A-Z]/.test(name)) return undefined;
  const capture =
    name.endsWith("Capture") && name !== "onGotPointerCapture" && name !== "onLostPointerCapture";
  const event = name.slice(2, capture ? -7 : undefined).toLowerCase();
  return { type: event === "doubleclick" ? "dblclick" : event, capture, listener };
}

function resolveAttribute(element: Element, name: string): Attribute {
  const namespace = element.namespaceURI;
  const info = find(namespace === webNamespaces.svg ? svgAttributes : htmlAttributes, name);
  const useMetadata =
    namespace !== webNamespaces.mathml || info?.space !== "html" || info.property === "className";
  const mapped = (useMetadata ? info?.attribute : undefined) ?? name;
  const htmlElement = namespace === webNamespaces.html;
  const property = info?.property ?? name;
  const attribute = htmlElement ? mapped.toLowerCase() : mapped;
  return {
    name: property === "defaultValue" || property === "defaultChecked" ? undefined : attribute,
    property: htmlElement && propertyNames.has(property) ? property : undefined,
    booleanish:
      (useMetadata && info?.booleanish === true) ||
      attribute.startsWith("aria-") ||
      attribute.startsWith("data-"),
  };
}

function attributeNamespace(name: string): string | undefined {
  if (name.startsWith("xlink:")) return webNamespaces.xlink;
  if (name.startsWith("xml:")) return webNamespaces.xml;
  if (name === "xmlns" || name.startsWith("xmlns:")) return webNamespaces.xmlns;
}

function setAttribute(element: Element, name: string, value: string | null): void {
  const namespace = attributeNamespace(name);
  const localName = namespace ? name.slice(name.indexOf(":") + 1) : name;
  const existing = element.getAttributeNodeNS(namespace ?? null, localName);
  if (value === null) {
    if (existing) element.removeAttributeNode(existing);
  } else if (existing?.value !== value || existing.name !== name) {
    if (namespace) element.setAttributeNS(namespace, name, value);
    else element.setAttribute(name, value);
  }
}

function attributeValue(
  element: Element,
  name: string,
  booleanish: boolean,
  value: unknown,
): string | null {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value !== "boolean") return null;
  if (element.namespaceURI === webNamespaces.html && name === "translate")
    return value ? "yes" : "no";
  if (booleanish) return String(value);
  return value ? "" : null;
}

function applyAttribute(element: Element, { name, booleanish }: Attribute, value: unknown): void {
  if (name !== undefined)
    setAttribute(element, name, attributeValue(element, name, booleanish, value));
}

function applySignalAttribute(element: Element, attribute: Attribute, value: unknown): void {
  applyAttribute(element, attribute, value);
  const { property } = attribute;
  if (property !== undefined && property in element) {
    const next =
      property === "value" || property === "defaultValue" ? String(value ?? "") : Boolean(value);
    if (Reflect.get(element, property) !== next) Reflect.set(element, property, next);
  }
}

function applyProperties(element: Element, properties: ElementBindings["properties"]): void {
  if (element.namespaceURI !== webNamespaces.html) return;
  for (const [name, value] of properties) {
    if (name in element) Reflect.set(element, name, value);
  }
}

function bindAttributes(
  element: Element,
  inputs: AttributeInputs,
): Pick<ElementBindings, "properties" | "signals"> {
  const attributes = new Map<
    string,
    { readonly attribute: Attribute; readonly value: AttributeInput }
  >();
  for (const [name, value] of inputs) {
    const attribute = resolveAttribute(element, name);
    attributes.set(attribute.name ?? name, { attribute, value });
  }

  const properties = new Map<string, AttributeValue>();
  const signals = new Map<string, SignalAttribute>();
  for (const [name, { attribute, value }] of attributes) {
    if (isSignal(value)) {
      signals.set(name, { attribute, source: value });
    } else {
      applyAttribute(element, attribute, value);
      if (attribute.property !== undefined && value != null)
        properties.set(attribute.property, value);
    }
  }
  return { properties, signals };
}

export function namespaceChild(parent: Element, child: Node): Node {
  if (child.nodeType !== 1) return child;
  const element = child as Element;
  const namespace = parent.namespaceURI;
  if (
    (namespace !== webNamespaces.svg && namespace !== webNamespaces.mathml) ||
    element.namespaceURI !== webNamespaces.html ||
    parent.localName === "foreignObject" ||
    parent.localName === "annotation-xml"
  )
    return element;

  const adopted = parent.ownerDocument.createElementNS(namespace, element.localName);
  const previous = bindings.get(element);
  const managedAttributes = new Set<string>();
  const inputs = previous?.attributeInputs?.map(
    ([prop, value]): readonly [string, AttributeInput] => {
      const { name, booleanish } = resolveAttribute(element, prop);
      if (name === undefined) return [prop, value];
      managedAttributes.add(name);
      if (isSignal(value)) return [prop, value];
      const actual = element.getAttribute(name);
      return [prop, actual === attributeValue(element, name, booleanish, value) ? value : actual];
    },
  );
  for (const attribute of element.attributes) {
    if (managedAttributes.has(attribute.name)) continue;
    if (attribute.namespaceURI)
      adopted.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value);
    else setAttribute(adopted, attribute.name, attribute.value);
  }
  const key = nodeKeys.get(element);
  if (key !== undefined) nodeKeys.set(adopted, key);
  if (previous) {
    const { events, ref } = previous;
    bindings.set(adopted, {
      ...bindAttributes(adopted, inputs ?? []),
      events,
      ...(ref && { ref }),
    });
    for (const { type, listener, capture } of previous.events.values()) {
      adopted.addEventListener(type, listener, capture);
    }
  }
  const children = Array.from(element.childNodes);
  for (const nested of children) adopted.appendChild(namespaceChild(adopted, nested));
  return adopted;
}

export function Fragment(props: { children?: Child }): DocumentFragment {
  const document = currentDocument();
  const fragment = document.createDocumentFragment();
  fragment.append(...childNodes(document, props.children));
  return fragment;
}

export function jsx<Props extends object>(type: string, props: Props, key?: Key): Element;
export function jsx<Props extends object>(type: Component<Props>, props: Props, key?: Key): Node;
export function jsx<Props extends object>(
  type: string | Component<Props>,
  props: Props,
  key?: Key,
): Node;
export function jsx<Props extends object>(
  type: string | Component<Props>,
  props: Props,
  key?: Key,
): Node {
  const document = currentDocument();
  if (typeof type === "function") {
    const nodes = childNodes(document, type(props));
    const first = nodes[0];
    if (nodes.length === 1 && first) {
      if (key !== undefined) nodeKeys.set(first, key);
      return first;
    }
    if (key !== undefined && first) {
      if (nodes.length !== 2 || getSignalRegion(first)?.end !== nodes[1]) {
        throw new Error("A keyed component must render a single DOM node");
      }
      nodeKeys.set(first, key);
    }
    const fragment = document.createDocumentFragment();
    fragment.append(...nodes);
    return fragment;
  }

  const namespace = svgTags.has(type)
    ? webNamespaces.svg
    : mathTags.has(type)
      ? webNamespaces.mathml
      : undefined;
  const element = namespace
    ? document.createElementNS(namespace, type)
    : document.createElement(type);
  const events = new Map<string, EventBinding>();
  const attributeInputs: [string, AttributeInput][] = [];
  let ref: Ref | undefined;
  let children: Child;
  const attributes: [string, unknown][] = Object.entries(props);
  for (const [name, value] of attributes) {
    if (name === "children") {
      if (isRenderable(value)) children = value;
      continue;
    }
    if (name === "ref") {
      if (isRef(value)) ref = value;
      continue;
    }
    if (name === "key") continue;

    if (name.toLowerCase().startsWith("on")) {
      if (isListener(value)) {
        const event = eventBinding(name, value);
        if (event) events.set(`${event.capture}:${event.type}`, event);
      }
      continue;
    }
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value == null ||
      isSignal(value)
    ) {
      attributeInputs.push([name, value]);
    }
  }
  const resolved = bindAttributes(element, attributeInputs);
  for (const child of childNodes(document, children))
    element.appendChild(namespaceChild(element, child));
  if (key !== undefined) nodeKeys.set(element, key);
  for (const { type, listener, capture } of events.values()) {
    element.addEventListener(type, listener, capture);
  }
  applyProperties(element, resolved.properties);
  bindings.set(element, {
    events,
    ...resolved,
    ...(element.namespaceURI === webNamespaces.html &&
      attributeInputs.length > 0 && { attributeInputs }),
    ...(ref && { ref }),
  });
  return element;
}

function isRenderable(value: unknown): value is Child {
  if (typeof value === "object" && value !== null) {
    return Array.isArray(value)
      ? value.every(isRenderable)
      : isSignal(value) || ("nodeType" in value && "cloneNode" in value);
  }
  return typeof value !== "function" && typeof value !== "symbol";
}

export const jsxs = jsx;
export const jsxDEV = jsx;

export function getKey(node: Node): Key | undefined {
  return nodeKeys.get(node);
}

export function getSignalRegion(node: Node): SignalRegion | undefined {
  return regions.get(node);
}

export function signalAttributes(element: Element): Set<string> | undefined {
  const signals = bindings.get(element)?.signals;
  if (signals?.size) return new Set(signals.keys());
}

export function syncSelectValue(parent: Element): void {
  const select =
    parent.localName === "select"
      ? parent
      : parent.localName === "optgroup"
        ? parent.closest("select")
        : null;
  if (!select) return;
  const props = bindings.get(select);
  const dynamic = props?.signals.get("value");
  if (dynamic) applySignalAttribute(select, dynamic.attribute, dynamic.source.peek());
  else if (props?.properties.has("value")) applyProperties(select, props.properties);
}

export function updateElementSignals(element: Element, mounted: boolean): void {
  const incoming = mounted ? bindings.get(element)?.signals : undefined;
  let active = mountedSignals.get(element);
  if (!active && !incoming?.size) return;
  if (!active) {
    active = new Map();
    mountedSignals.set(element, active);
  }
  const subscriptions = active;
  function* update(): IterableIterator<() => void> {
    for (const [name, subscription] of subscriptions) {
      if (incoming?.get(name)?.source === subscription.source) continue;
      subscriptions.delete(name);
      yield () => subscription.stop();
    }
    if (!incoming?.size) {
      mountedSignals.delete(element);
      return;
    }
    for (const [name, { attribute, source }] of incoming) {
      if (mountedSignals.get(element) !== subscriptions) break;
      if (subscriptions.has(name)) continue;
      const subscription = new SignalSubscription(source);
      subscriptions.set(name, subscription);
      yield () => {
        try {
          subscription.start(
            () => source.value,
            (value) => applySignalAttribute(element, attribute, value),
          );
        } catch (error) {
          if (subscriptions.get(name) === subscription) subscriptions.delete(name);
          throw error;
        }
      };
    }
  }
  runAll(update());
}

export function isJSXElement(element: Element): boolean {
  return bindings.has(element);
}

export function isJSXText(node: Node): boolean {
  return textNodes.has(node);
}

export function patchBindings(current: Element, desired: Element): void {
  const previous = bindings.get(current);
  const incoming = bindings.get(desired);
  if (previous === incoming) return;
  for (const [key, { type, listener, capture }] of previous?.events ?? []) {
    if (incoming?.events.get(key)?.listener !== listener) {
      current.removeEventListener(type, listener, capture);
    }
  }
  for (const [key, { type, listener, capture }] of incoming?.events ?? []) {
    if (previous?.events.get(key)?.listener !== listener) {
      current.addEventListener(type, listener, capture);
    }
  }
  if (incoming) {
    bindings.set(current, incoming);
    applyProperties(current, incoming.properties);
  } else {
    bindings.delete(current);
  }
}

export function updateRef(element: Element, mounted: boolean): void {
  const previous = mountedRefs.get(element);
  const incoming = mounted ? bindings.get(element)?.ref : undefined;
  if (previous === incoming) return;
  mountedRefs.delete(element);
  previous?.(null);
  if (incoming) {
    mountedRefs.set(element, incoming);
    incoming(element);
  }
}
