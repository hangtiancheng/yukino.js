export function getNativeEventName(reactEventName: string): string | undefined {
  if (reactEventName === "onDoubleClick") return "dblclick";
  return /^on[A-Z]/.test(reactEventName)
    ? reactEventName.slice(2).toLowerCase()
    : undefined;
}
