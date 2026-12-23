let counter = 0;

export function uniqueId(prefix = "backbone-"): string {
  return `${prefix}${counter++}`;
}

export function resolveElement<T extends Element>(target: T): T;
export function resolveElement(target: string, document?: Document): HTMLElement | null;
export function resolveElement(
  target: string | Element,
  document = globalThis.document,
): Element | null {
  return typeof target === "string" ? (document?.getElementById(target) ?? null) : target;
}

export function ensureElementId(element: Element): string {
  if (!element.id) {
    let id = uniqueId();
    while (element.ownerDocument.getElementById(id)) id = uniqueId();
    element.id = id;
  }
  return element.id;
}

export function isWithin(target: string | Element, container: string | Element): boolean {
  const child =
    typeof target === "string"
      ? resolveElement(target, typeof container === "string" ? undefined : container.ownerDocument)
      : target;
  const parent =
    typeof container === "string" ? resolveElement(container, child?.ownerDocument) : container;
  return parent?.contains(child) ?? false;
}

export function dispatchCustomEvent<Detail>(
  target: Element,
  type: string,
  detail: Detail,
): boolean {
  const EventType = target.ownerDocument.defaultView?.CustomEvent ?? CustomEvent;
  return target.dispatchEvent(new EventType(type, { detail, bubbles: true, cancelable: true }));
}

export function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
