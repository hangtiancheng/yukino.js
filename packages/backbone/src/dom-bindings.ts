import { computed, type ReadonlySignal } from "@preact/signals-core";
import { find, html as htmlAttributes, svg as svgAttributes } from "property-information";
import { webNamespaces } from "web-namespaces";
import { childNodes, getKey, setKey } from "./dom-nodes.js";
import type { Child } from "./jsx-types.js";
import { runAll } from "./lifecycle.js";
import { isSignal, SignalSubscription } from "./reactivity.js";

type Listener = (event: Event) => void;
type Ref = { current: Element | null } | ((element: Element | null) => unknown);
type AttributeValue = string | number | boolean;
type AttributeInput = AttributeValue | object | null | undefined;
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

const propertyNames = new Set([
  "value",
  "checked",
  "selected",
  "indeterminate",
  "defaultValue",
  "defaultChecked",
]);
const bindings = new WeakMap<Element, ElementBindings>();
const mountedRefs = new WeakMap<Element, { ref: Ref; detach: () => void }>();
const mountedSignals = new WeakMap<Element, Map<string, SignalSubscription<unknown>>>();

function isListener(value: unknown): value is Listener {
  return typeof value === "function";
}

function isRef(value: unknown): value is Ref {
  return (
    typeof value === "function" ||
    (value !== null && typeof value === "object" && "current" in value)
  );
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

// Resolve reactive CSS entries in the binding scope, never in the parent render.
function resolveStyle(value: unknown) {
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, isSignal(entry) ? entry.value : entry]),
  );
}

function bindStyle(value: object) {
  if (isSignal(value)) return computed(() => resolveStyle(value.value), { name: "style" });
  if (!Object.values(value).some(isSignal)) return value;
  return computed(() => resolveStyle(value), { name: "style" });
}

const styles = new WeakMap<Document, CSSStyleDeclaration>();
function applyAttribute(element: Element, { name, booleanish }: Attribute, value: unknown): void {
  if (name === "style" && value && typeof value === "object") {
    const document = element.ownerDocument;
    let style = styles.get(document);
    if (!style) {
      style = document.createElement("div").style;
      styles.set(document, style);
    } else style.cssText = "";
    for (const [key, entry] of Object.entries(value)) {
      if (entry == null) continue;
      const cssName = key.startsWith("--")
        ? key
        : key.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase()).replace(/^ms-/, "-ms-");
      style.setProperty(cssName, String(entry));
    }
    setAttribute(element, name, style.cssText || null);
    return;
  }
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
    if (name in element && Reflect.get(element, name) !== value) Reflect.set(element, name, value);
  }
}

const noAttributes: Pick<ElementBindings, "properties" | "signals"> = {
  properties: new Map(),
  signals: new Map(),
};
const noEvents: ReadonlyMap<string, EventBinding> = new Map();

function bindAttributes(
  element: Element,
  inputs: AttributeInputs,
): Pick<ElementBindings, "properties" | "signals"> {
  if (!inputs.length) return noAttributes;
  const attributes = new Map<
    string,
    { readonly attribute: Attribute; readonly value: AttributeInput }
  >();
  for (const [name, value] of inputs) {
    const attribute = resolveAttribute(element, name);
    attributes.set(attribute.name ?? name, { attribute, value });
  }

  let properties: Map<string, AttributeValue> | undefined;
  let signals: Map<string, SignalAttribute> | undefined;
  for (const [name, { attribute, value }] of attributes) {
    if (isSignal(value)) {
      (signals ??= new Map()).set(name, { attribute, source: value });
    } else {
      applyAttribute(element, attribute, value);
      if (attribute.property !== undefined && value != null && typeof value !== "object")
        (properties ??= new Map()).set(attribute.property, value);
    }
  }
  return {
    properties: properties ?? noAttributes.properties,
    signals: signals ?? noAttributes.signals,
  };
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
  const key = getKey(element);
  if (key !== undefined) setKey(adopted, key);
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

export function bindElement(element: Element, props: object): void {
  let handlers: Map<string, EventBinding> | undefined;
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
        if (event) (handlers ??= new Map()).set(`${event.capture}:${event.type}`, event);
      }
      continue;
    }
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value == null ||
      isSignal(value) ||
      (name === "style" && typeof value === "object")
    ) {
      attributeInputs.push([
        name,
        name === "style" && value && typeof value === "object" ? bindStyle(value) : value,
      ]);
    }
  }
  const events = handlers ?? noEvents;
  const resolved = bindAttributes(element, attributeInputs);
  for (const child of childNodes(element.ownerDocument, children))
    element.appendChild(namespaceChild(element, child));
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
}

function isRenderable(value: unknown): value is Child {
  if (typeof value === "object" && value !== null) {
    return Array.isArray(value)
      ? value.every(isRenderable)
      : isSignal(value) || ("nodeType" in value && "cloneNode" in value);
  }
  return typeof value !== "function" && typeof value !== "symbol";
}

export function signalAttributes(element: Element) {
  return bindings.get(element)?.signals;
}

export function hasBindings(element: Element): boolean {
  const binding = bindings.get(element);
  return !!(binding?.ref || binding?.signals.size);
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
      if (subscriptions.has(name)) {
        // Children and user edits can change live form values even if the source is unchanged.
        if (attribute.property) yield () => applySignalAttribute(element, attribute, source.peek());
        continue;
      }
      const subscription = new SignalSubscription(source);
      subscriptions.set(name, subscription);
      yield () => {
        try {
          subscription.start(
            (value) => applySignalAttribute(element, attribute, value),
            element.ownerDocument,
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

export function patchBindings(current: Element, desired: Element): void {
  const previous = bindings.get(current);
  const incoming = bindings.get(desired);
  if (!incoming || previous === incoming) return;
  for (const [key, { type, listener, capture }] of previous?.events ?? []) {
    if (incoming.events.get(key)?.listener !== listener) {
      current.removeEventListener(type, listener, capture);
    }
  }
  for (const [key, { type, listener, capture }] of incoming.events) {
    if (previous?.events.get(key)?.listener !== listener) {
      current.addEventListener(type, listener, capture);
    }
  }
  bindings.set(current, incoming);
  applyProperties(current, incoming.properties);
}

export function updateRef(element: Element, isCurrent?: () => boolean): void {
  const previous = mountedRefs.get(element);
  const incoming = isCurrent ? bindings.get(element)?.ref : undefined;
  if (previous?.ref === incoming) return;
  mountedRefs.delete(element);
  previous?.detach();
  if (!incoming || !isCurrent?.()) return;
  if (typeof incoming === "object") {
    mountedRefs.set(element, {
      ref: incoming,
      detach: () => {
        incoming.current = null;
      },
    });
    incoming.current = element;
    return;
  }
  const mounted = {
    ref: incoming,
    detach: () => {
      incoming(null);
    },
  };
  mountedRefs.set(element, mounted);
  const cleanup = incoming(element);
  if (typeof cleanup === "function") {
    if (mountedRefs.get(element) === mounted) mounted.detach = () => cleanup();
    else cleanup();
  }
}
