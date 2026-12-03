let counter = 0;

export function guid(prefix = "backbone-"): string {
  return `${prefix}${counter++}`;
}

export function node<T extends Element>(target: T): T;
export function node(target: string, document?: Document): HTMLElement | null;
export function node(target: string | Element, document = globalThis.document): Element | null {
  return typeof target === "string" ? (document?.getElementById(target) ?? null) : target;
}

export function nodeId(element: Element): string {
  if (!element.id) {
    let id = guid();
    while (element.ownerDocument.getElementById(id)) id = guid();
    element.id = id;
  }
  return element.id;
}

export function inside(target: string | Element, container: string | Element): boolean {
  const child =
    typeof target === "string"
      ? node(target, typeof container === "string" ? undefined : container.ownerDocument)
      : target;
  const parent = typeof container === "string" ? node(container, child?.ownerDocument) : container;
  return parent?.contains(child) ?? false;
}

export function dispatch<Detail>(target: Element, type: string, detail: Detail): boolean {
  const EventType = target.ownerDocument.defaultView?.CustomEvent ?? CustomEvent;
  return target.dispatchEvent(new EventType(type, { detail, bubbles: true, cancelable: true }));
}

export function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
