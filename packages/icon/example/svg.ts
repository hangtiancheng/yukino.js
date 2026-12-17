import type { IconData, IconNode } from "@yukino.js/icon";

const tags = new Set(["g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon"]);
const attributes = new Set([
  "d",
  "points",
  "transform",
  "x",
  "y",
  "width",
  "height",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x1",
  "y1",
  "x2",
  "y2",
  "fill",
  "fill-opacity",
  "fill-rule",
  "opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-dasharray",
  "stroke-dashoffset",
  "vector-effect",
  "clip-rule",
]);
const ignored = new Set([
  "xmlns",
  "xmlns:xlink",
  "id",
  "class",
  "role",
  "aria-label",
  "aria-hidden",
  "aria-labelledby",
  "version",
]);

export function componentName(value: string) {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/i.test(value) || value.length > 40)
    throw new Error("Start with a letter and use up to 40 letters, numbers or hyphens.");
  return value
    .split("-")
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join("");
}

export const maxBytes = 64 * 1024;

// Only reconstruct geometric primitives. Never insert pasted markup into the page.
export function parseSvg(name: string, source: string): IconData {
  if (new Blob([source]).size > maxBytes) throw new Error("SVG files must be 64 KB or smaller.");
  if (/<!DOCTYPE|<!ENTITY|<\?/i.test(source.replace(/^\s*<\?xml\s[^?]*\?>/i, "")))
    throw new Error("Remove XML processing instructions, document types and entities.");
  const svg = new DOMParser().parseFromString(source.trim(), "image/svg+xml").documentElement;
  if (svg.tagName !== "svg" || svg.querySelector("parsererror"))
    throw new Error("Enter a complete, valid <svg> element.");

  function props(el: Element) {
    const result: Record<string, string> = {};
    for (const { name: key, value } of el.attributes) {
      if (ignored.has(key) || (el === svg && ["width", "height", "viewBox"].includes(key)))
        continue;
      if (!attributes.has(key))
        throw new Error(`Unsupported attribute "${key}". Use basic geometry and paint attributes.`);
      if (key === "fill" || key === "stroke") {
        if (!/^(?:[a-z]+|#[\da-f]{3,8}|(?:rgba?|hsla?)\([\d.,%+\s/-]+\))$/i.test(value.trim()))
          throw new Error("Use a solid color, none or currentColor.");
      }
      result[key] = value;
    }
    return result;
  }

  let count = 0;
  function children(el: Element, depth = 0): IconNode[] {
    if (depth > 16) throw new Error("Use no more than 16 levels of nesting.");
    const nodes: IconNode[] = [];
    for (const child of el.children) {
      const tag = child.tagName;
      if (tag === "title" || tag === "desc") continue;
      if (!tags.has(tag))
        throw new Error(`Unsupported element <${tag}>. Use paths, groups or basic shapes.`);
      if (++count > 512) throw new Error("Use at most 512 SVG elements.");
      const nested = children(child, depth + 1);
      nodes.push(nested.length ? [tag, props(child), nested] : [tag, props(child)]);
    }
    return nodes;
  }
  const dimension = (key: string) => svg.getAttribute(key)?.replace(/px$/, "") ?? "24";
  const box = svg.getAttribute("viewBox") ?? `0 0 ${dimension("width")} ${dimension("height")}`;
  const values = box
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (values.length !== 4 || !values.every(Number.isFinite) || values[2]! <= 0 || values[3]! <= 0)
    throw new Error("The viewBox must contain four numbers with positive width and height.");
  const nodes = children(svg);
  if (!nodes.length) throw new Error("Include at least one SVG shape.");
  return {
    name: name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase(),
    attributes: {
      fill: "currentColor",
      stroke: "none",
      "stroke-width": "1",
      "stroke-linecap": "butt",
      "stroke-linejoin": "miter",
      viewBox: values.join(" "),
      ...props(svg),
    },
    nodes,
  };
}
