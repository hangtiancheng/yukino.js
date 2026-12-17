import { parseSvg } from "./parse-svg.js";
import type { IconData } from "./types.js";

/** Parse an SVG once into framework-independent icon data. */
export function defineIcon(name: string, svg: string): IconData;
export function defineIcon(icon: IconData): IconData;
export function defineIcon(name: string | IconData, svg?: string): IconData {
  if (typeof name !== "string") return name;
  if (!/^[a-z][a-z0-9_-]*$/i.test(name)) throw new Error("Invalid icon name.");
  const { attributes, ...geometry } = parseSvg(svg!);
  return {
    name: name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase(),
    ...geometry,
    attributes: {
      fill: "currentColor",
      stroke: "none",
      "stroke-width": "1",
      "stroke-linecap": "butt",
      "stroke-linejoin": "miter",
      ...attributes,
    },
  };
}

// Generated icons call the data-only factory directly, keeping XML parsing out of their bundles.
export function withSvg<T>(fromData: (icon: IconData, displayName?: string) => T) {
  function createIcon(name: string, svg: string): T;
  function createIcon(icon: IconData, displayName?: string): T;
  function createIcon(icon: string | IconData, value?: string): T {
    return typeof icon === "string"
      ? fromData(defineIcon(icon, value!), icon)
      : fromData(icon, value);
  }
  return createIcon;
}
