import { XMLParser } from "fast-xml-parser";
import type { IconNode } from "./types.js";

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
  "color",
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

const maxBytes = 64 * 1024;
const paint = /^(?:[a-z]+|#[\da-f]{3,8}|(?:rgba?|hsla?)\([\d.,%+\s/-]+\))$/i;

function props(attrs: Record<string, string>, root: boolean) {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(attrs)) {
    if (ignored.has(key) || (root && ["width", "height", "viewBox"].includes(key))) continue;
    if (!attributes.has(key))
      throw new Error(`Unsupported attribute "${key}". Use basic geometry and paint attributes.`);
    if ((key === "fill" || key === "stroke" || key === "color") && !paint.test(value.trim()))
      throw new Error("Use a solid color, none or currentColor.");
    // XML normalizes literal line breaks and tabs in attribute values to spaces.
    result[key] = value.replace(/[\n\r\t]/g, " ");
  }
  return result;
}

function dimensions(attrs: Record<string, string>) {
  const dimension = (key: string) => attrs[key]?.replace(/px$/, "") ?? "24";
  const box = attrs.viewBox ?? `0 0 ${dimension("width")} ${dimension("height")}`;
  const parts = box
    .trim()
    .replace(/\s+/g, " ")
    .split(/ ?, ?| /);
  const values = parts.map(Number);
  const [, , width = 0, height = 0] = values;
  if (
    parts.length !== 4 ||
    !parts.every((part) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(part)) ||
    !values.every(Number.isFinite) ||
    width <= 0 ||
    height <= 0
  )
    throw new Error("The viewBox must contain four numbers with positive width and height.");
  return { width, height, viewBox: values.join(" ") };
}

// With preserveOrder, each element has a tag key for children and an optional attribute map.
interface XmlNode {
  [key: string]: unknown;
  ":@"?: Record<string, string>;
}

export function parseSvg(source: string, { requireViewBox = false } = {}) {
  if (typeof source !== "string") throw new TypeError("Expected an SVG string.");
  if (source.length > maxBytes || new TextEncoder().encode(source).length > maxBytes)
    throw new Error("SVG files must be 64 KB or smaller.");
  const xml = source.trim();
  if (/<!DOCTYPE|<!ENTITY|<\?|<!\[CDATA\[/i.test(xml.replace(/^<\?xml\s[^?]*\?>/, "")))
    throw new Error("Remove XML processing instructions, document types, entities and CDATA.");

  const parser = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: false,
    attributeNamePrefix: "",
    ignoreDeclaration: true,
    parseTagValue: false,
    trimValues: false,
    processEntities: false,
    maxNestedTags: 17,
  });
  const document: XmlNode[] = parser.parse(xml, true);
  const root = document[0];
  if (document.length !== 1 || !root || !Array.isArray(root.svg))
    throw new Error("Enter a complete, valid <svg> element.");

  // Reconstruct only supported geometry, never insert source markup into the DOM.
  let count = 0;
  let hasShape = false;
  function children(elements: XmlNode[], depth = 0): IconNode[] {
    if (depth > 16) throw new Error("Use no more than 16 levels of nesting.");
    const nodes: IconNode[] = [];
    for (const element of elements) {
      const tag = Object.keys(element).find((key) => key !== ":@")!;
      if (tag === "title" || tag === "desc" || (tag === "#text" && !String(element[tag]).trim()))
        continue;
      const content = element[tag];
      if (!tags.has(tag) || !Array.isArray(content))
        throw new Error(`Unsupported element <${tag}>. Use paths, groups or basic shapes.`);
      if (++count > 512) throw new Error("Use at most 512 SVG elements.");
      if (tag !== "g") hasShape = true;
      const attrs = props(element[":@"] ?? {}, false);
      const nested = children(content, depth + 1);
      nodes.push(nested.length ? [tag, attrs, nested] : [tag, attrs]);
    }
    return nodes;
  }

  const nodes = children(root.svg);
  if (!hasShape) throw new Error("Include at least one SVG shape.");
  const attrs = root[":@"] ?? {};
  if (requireViewBox && !attrs.viewBox) throw new Error("Missing SVG viewBox.");
  const { width, height, viewBox } = dimensions(attrs);
  return {
    width,
    height,
    // Use the same fill and stroke defaults for generated and runtime SVG imports.
    attributes: {
      fill: "currentColor",
      stroke: "none",
      "stroke-width": "1",
      "stroke-linecap": "butt",
      "stroke-linejoin": "miter",
      viewBox,
      ...props(attrs, true),
    },
    nodes,
  };
}
