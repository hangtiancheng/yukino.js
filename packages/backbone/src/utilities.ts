export function dispatchCustomEvent<Detail>(
  target: Element,
  type: string,
  detail: Detail,
): boolean {
  const EventType = target.ownerDocument.defaultView?.CustomEvent ?? CustomEvent;
  return target.dispatchEvent(new EventType(type, { detail, bubbles: true, cancelable: true }));
}
