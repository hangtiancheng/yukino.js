import { computed, type ReadonlySignal } from "@preact/signals-core";
import { find, html as htmlAttributes, svg as svgAttributes } from "property-information";
import { webNamespaces } from "web-namespaces";
import { childNodes, createText, getKey, setKey } from "./dom-nodes.js";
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
  readonly events: readonly EventBinding[];
  readonly content?: ReadonlySignal<Child>;
  readonly attributeInputs?: AttributeInputs;
  readonly properties: ReadonlyMap<string, AttributeValue>;
  readonly signals: readonly SignalAttribute[];
  readonly ref?: Ref;
}

interface Attribute {
  readonly name: string | undefined;
  readonly property: string | undefined;
  readonly booleanish: boolean;
}

interface SignalAttribute {
  readonly name: string;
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
// Keep metadata on its owner. Static JSX elements share one immutable descriptor.
const binding = Symbol("bindings");
const subscriptions = Symbol("subscriptions");
interface BoundElement extends Element {
  [binding]?: ElementBindings;
  [subscriptions]?: AttributeSubscription[] | undefined;
}
class AttributeSubscription extends SignalSubscription<unknown> {
  constructor(readonly input: SignalAttribute) {
    super(input.source);
  }
}
const mountedRefs = new WeakMap<Element, { ref: Ref; detach: () => void }>();

function isListener(value: unknown): value is Listener {
  return typeof value === "function";
}

export function isRef(value: unknown): value is Ref {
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

const classAttribute: Attribute = { name: "class", property: undefined, booleanish: false };

function resolveAttribute(element: Element, name: string): Attribute {
  if (name === "class" || name === "className") return classAttribute;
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
  if (!namespace) {
    if (value === null) element.removeAttribute(name);
    else if (element.getAttribute(name) !== value) element.setAttribute(name, value);
    return;
  }
  const localName = name.slice(name.indexOf(":") + 1);
  const existing = element.getAttributeNodeNS(namespace, localName);
  if (value === null) {
    if (existing) element.removeAttributeNode(existing);
  } else if (existing?.value !== value || existing.name !== name) {
    element.setAttributeNS(namespace, name, value);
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
export function resolveStyle(value: unknown) {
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

export function setReactiveProperty(element: Element, name: string, value: unknown) {
  applySignalAttribute(element, resolveAttribute(element, name), value);
}

function applyProperties(element: Element, properties: ElementBindings["properties"]): void {
  if (element.namespaceURI !== webNamespaces.html) return;
  for (const [name, value] of properties) {
    if (name in element && Reflect.get(element, name) !== value) Reflect.set(element, name, value);
  }
}

const noAttributes: Pick<ElementBindings, "properties" | "signals"> = {
  properties: new Map(),
  signals: [],
};
const staticBindings: ElementBindings = { ...noAttributes, events: [] };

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
  let signals: SignalAttribute[] | undefined;
  for (const [name, { attribute, value }] of attributes) {
    if (isSignal(value)) {
      (signals ??= []).push({ name, attribute, source: value });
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
  const previous = getBindings(element);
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
    const { events, ref, content } = previous;
    const classSignal = previous.signals.find((input) => input.attribute === classAttribute);
    const resolved = bindAttributes(adopted, inputs ?? []);
    (adopted as BoundElement)[binding] = {
      ...resolved,
      signals: classSignal ? [...resolved.signals, classSignal] : resolved.signals,
      events,
      ...(ref && { ref }),
      ...(content && { content }),
    };
    for (const { type, listener, capture } of events) {
      adopted.addEventListener(type, listener, capture);
    }
  }
  const children = Array.from(element.childNodes);
  for (const nested of children) adopted.appendChild(namespaceChild(adopted, nested));
  return adopted;
}

function getBindings(element: BoundElement) {
  return element[binding];
}

export function bindElement(element: BoundElement, props: object): void {
  let handlers: EventBinding[] | undefined;
  let inputs: [string, AttributeInput][] | undefined;
  let ref: Ref | undefined;
  let children: Child;
  let classValue: AttributeInput;
  for (const name in props) {
    if (!Object.hasOwn(props, name)) continue;
    const value: unknown = (props as Record<string, unknown>)[name];
    if (name === "children") {
      if (isRenderable(value)) children = value;
    } else if (name === "ref") {
      if (isRef(value)) ref = value;
    } else if (name === "key") continue;
    else if (name.toLowerCase().startsWith("on")) {
      if (!isListener(value)) continue;
      const event = eventBinding(name, value);
      if (!event) continue;
      if (!handlers) handlers = [event];
      else {
        const index = handlers.findIndex((e) => sameEvent(e, event));
        if (index < 0) handlers.push(event);
        else handlers[index] = event;
      }
    } else if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value == null ||
      isSignal(value) ||
      (name === "style" && typeof value === "object")
    ) {
      if (name === "class" || name === "className") {
        classValue = value;
        continue;
      }
      (inputs ??= []).push([
        name,
        name === "style" && value && typeof value === "object" ? bindStyle(value) : value,
      ]);
    }
  }

  // These literal names retain their spelling and value in every namespace.
  // Resolve multiple inputs together so aliased names follow source order.
  if (inputs?.length === 1) {
    const [name, value] = inputs[0]!;
    if (
      typeof value === "string" &&
      (name === "id" ||
        name === "title" ||
        name === "role" ||
        ((name.startsWith("aria-") || name.startsWith("data-")) && name === name.toLowerCase()))
    ) {
      element.setAttribute(name, value);
      inputs = undefined;
    }
  }
  // Class has the same spelling and semantics in HTML, SVG and MathML.
  if (typeof classValue === "string") element.setAttribute("class", classValue);
  else if (classValue !== undefined && !isSignal(classValue))
    applyAttribute(element, classAttribute, classValue);
  const resolved = inputs ? bindAttributes(element, inputs) : noAttributes;
  let signals = resolved.signals;
  if (isSignal(classValue))
    signals = [...signals, { name: "class", attribute: classAttribute, source: classValue }];
  const content = isSignal(children) ? children : undefined;
  if (!content && children != null && typeof children !== "boolean") {
    if (typeof children !== "object")
      element.appendChild(createText(element.ownerDocument, children));
    else if (!Array.isArray(children) && "nodeType" in children && children.nodeType === 1)
      element.appendChild(namespaceChild(element, children));
    else
      for (const child of childNodes(element.ownerDocument, children))
        element.appendChild(namespaceChild(element, child));
  }
  if (handlers) {
    for (const { type, listener, capture } of handlers)
      element.addEventListener(type, listener, capture);
  }
  if (resolved.properties.size) applyProperties(element, resolved.properties);
  if (!handlers && !signals.length && !ref && !inputs && !content) {
    element[binding] = staticBindings;
    return;
  }
  element[binding] = {
    events: handlers ?? staticBindings.events,
    properties: resolved.properties,
    signals,
    ...(inputs && element.namespaceURI === webNamespaces.html && { attributeInputs: inputs }),
    ...(ref && { ref }),
    ...(content && { content }),
  };
}

function isRenderable(value: unknown): value is Child {
  if (typeof value === "object" && value !== null) {
    return Array.isArray(value)
      ? value.every(isRenderable)
      : isSignal(value) ||
          ("nodeType" in value && "cloneNode" in value) ||
          ("type" in value && "props" in value && "key" in value);
  }
  return typeof value !== "function" && typeof value !== "symbol";
}

export function signalAttributes(element: Element) {
  return getBindings(element)?.signals;
}

export function signalContent(element: Element) {
  return getBindings(element)?.content;
}

export function hasBindings(element: Element): boolean {
  const props = getBindings(element);
  return !!(props?.ref || props?.signals.length || props?.content);
}

export function syncSelectValue(parent: Element): void {
  const select =
    parent.localName === "select"
      ? parent
      : parent.localName === "optgroup"
        ? parent.closest("select")
        : null;
  if (!select) return;
  const props = getBindings(select);
  const dynamic = props?.signals.find((input) => input.name === "value");
  if (dynamic) applySignalAttribute(select, dynamic.attribute, dynamic.source.peek());
  else if (props?.properties.has("value")) applyProperties(select, props.properties);
}

function connectAttribute(
  element: BoundElement,
  active: AttributeSubscription[],
  input: SignalAttribute,
) {
  const subscription = new AttributeSubscription(input);
  active.push(subscription);
  try {
    subscription.start(
      (value) => applySignalAttribute(element, input.attribute, value),
      element.ownerDocument,
    );
  } catch (error) {
    active.splice(active.indexOf(subscription), 1);
    throw error;
  }
}

export function updateElementSignals(element: BoundElement, mounted: boolean): void {
  const incoming = mounted ? element[binding]?.signals : undefined;
  const active = element[subscriptions];
  if (!incoming?.length) {
    if (!active) return;
    element[subscriptions] = undefined;
    if (active.length === 1) active[0]!.stop();
    else runAll(active.map((subscription) => () => subscription.stop()));
    return;
  }
  if (!active && incoming.length === 1) {
    connectAttribute(element, (element[subscriptions] = []), incoming[0]!);
    return;
  }
  if (active?.length === 1 && incoming.length === 1 && active[0]!.input === incoming[0]) {
    const { attribute, source } = incoming[0]!;
    if (attribute.property) applySignalAttribute(element, attribute, source.peek());
    return;
  }
  const current = active ?? (element[subscriptions] = []);
  const changes: (() => void)[] = [];
  for (let i = current.length - 1; i >= 0; i--) {
    const subscription = current[i]!;
    if (
      !incoming.some(
        (input) => input.name === subscription.input.name && input.source === subscription.source,
      )
    ) {
      current.splice(i, 1);
      changes.push(() => subscription.stop());
    }
  }
  for (const input of incoming) {
    if (current.some((sub) => sub.input.name === input.name)) {
      if (input.attribute.property)
        changes.push(() => applySignalAttribute(element, input.attribute, input.source.peek()));
    } else
      changes.push(() => {
        if (element[subscriptions] === current) connectAttribute(element, current, input);
      });
  }
  if (changes.length) runAll(changes);
}

export function isJSXElement(element: BoundElement): boolean {
  return element[binding] !== undefined;
}

function sameEvent(left: EventBinding, right: EventBinding) {
  return left.type === right.type && left.capture === right.capture;
}

export function patchBindings(current: BoundElement, desired: BoundElement): void {
  const previous = current[binding];
  const incoming = desired[binding];
  if (!incoming || previous === incoming) return;
  for (const event of previous?.events ?? []) {
    if (!incoming.events.some((e) => sameEvent(e, event) && e.listener === event.listener))
      current.removeEventListener(event.type, event.listener, event.capture);
  }
  for (const event of incoming.events) {
    if (!previous?.events.some((e) => sameEvent(e, event) && e.listener === event.listener))
      current.addEventListener(event.type, event.listener, event.capture);
  }
  if (
    current.localName === "input" &&
    (previous?.properties.has("indeterminate") ||
      previous?.signals.some((input) => input.name === "indeterminate")) &&
    !incoming.properties.has("indeterminate") &&
    !incoming.signals.some((input) => input.name === "indeterminate")
  )
    (current as HTMLInputElement).indeterminate = false;
  current[binding] = incoming;
  if (incoming.properties.size) applyProperties(current, incoming.properties);
}

export function updateRef(
  element: Element,
  isCurrent?: () => boolean,
  incoming = isCurrent ? getBindings(element)?.ref : undefined,
): void {
  const previous = mountedRefs.get(element);
  if (previous?.ref === incoming) return;
  mountedRefs.delete(element);
  previous?.detach();
  if (!incoming || !isCurrent?.()) return;
  if (typeof incoming === "object") {
    mountedRefs.set(element, {
      ref: incoming,
      detach: () => {
        if (incoming.current === element) incoming.current = null;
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
