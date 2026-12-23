export type QueryParams = Readonly<Record<string, string | undefined>>;
export type QueryInput = Readonly<Record<string, string | number | boolean | null | undefined>>;

export interface ParsedUrl {
  readonly path: string;
  readonly params: QueryParams;
}

export function parseUrl(value: string): ParsedUrl {
  const [url = ""] = value.split("#", 1);
  const separator = url.indexOf("?");
  const path = separator === -1 ? url : url.slice(0, separator);
  const query = separator === -1 ? "" : url.slice(separator + 1);
  const params = Object.fromEntries(new URLSearchParams(query));
  Object.setPrototypeOf(params, null);
  return Object.freeze({ path, params: Object.freeze(params) });
}

export function appendQuery(path: string, params: QueryInput = {}): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value != null) query.set(key, String(value));
  }

  const serialized = query.toString();
  if (!serialized) return path;
  if (!path) return `?${serialized}`;

  const hashIndex = path.indexOf("#");
  const base = hashIndex === -1 ? path : path.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : path.slice(hashIndex);
  const separator = base.endsWith("?") || base.endsWith("&") ? "" : base.includes("?") ? "&" : "?";
  return `${base}${separator}${serialized}${hash}`;
}

export function joinPath(...segments: readonly string[]): string {
  const joined = segments.filter(Boolean).join("/");
  const prefix = joined.match(/^(?:[A-Za-z][A-Za-z\d+.-]*:)?\/\/[^/]+/)?.[0] ?? "";
  const path = joined.slice(prefix.length);
  const absolute = path.startsWith("/");
  const resolved: string[] = [];
  for (const segment of path.split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === ".." && resolved.length && resolved.at(-1) !== "..") resolved.pop();
    else if (segment !== ".." || !absolute) resolved.push(segment);
  }
  const trailing = resolved.length > 0 && path.endsWith("/") ? "/" : "";
  return `${prefix}${absolute ? "/" : ""}${resolved.join("/")}${trailing}`;
}
