import buildIconNode from "../shared/build-icon-node.js";
import { defaultAttributes, entities } from "../shared/consts.js";
import type { BuildParams, IconData, IconNode, SVGProps } from "../shared/types.js";
import { mergeClasses } from "../shared/utils.js";

export { buildIconNode };
export { defineIcon, defineIcon as createIcon } from "../shared/define-icon.js";
export { getBrandName, setBrandName, defaultAttributes } from "../shared/consts.js";
export type * from "../shared/types.js";

export interface RenderOptions extends BuildParams {
  title?: string;
}

function buildSvg(icon: IconData, options: RenderOptions) {
  return buildIconNode(icon, options.title ? { ...options, hasA11yProp: true } : options);
}

function createNode([tag, attributes, children]: IconNode, doc: Document) {
  const el = doc.createElementNS(defaultAttributes.xmlns, tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name !== "key" && value != null) el.setAttribute(name, String(value));
  }
  for (const child of children ?? []) el.appendChild(createNode(child, doc));
  return el;
}

export function createElement(icon: IconData, options: RenderOptions = {}, doc = document) {
  const svg = createNode(buildSvg(icon, options), doc) as SVGSVGElement;
  if (options.title) {
    const title = doc.createElementNS(defaultAttributes.xmlns, "title");
    title.textContent = options.title;
    svg.prepend(title);
  }
  return svg;
}

function xmlName(name: string) {
  if (!/^[a-zA-Z_][\w.:-]*$/.test(name)) throw new Error("Invalid XML name: " + name);
  return name;
}

function escapeXml(value: unknown) {
  return String(value).replace(/[&<>"']/g, (c) => entities[c as keyof typeof entities]);
}

function serialize([tag, attrs, children]: IconNode, title?: string): string {
  let markup = "<" + xmlName(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (name === "key" || value == null) continue;
    markup += ` ${xmlName(name)}="${escapeXml(value)}"`;
  }
  markup += ">";
  if (title) markup += `<title>${escapeXml(title)}</title>`;
  for (const child of children ?? []) markup += serialize(child);
  return markup + "</" + tag + ">";
}

export function toSvg(icon: IconData, options: RenderOptions = {}) {
  return serialize(buildSvg(icon, options), options.title);
}

export interface CreateIconsOptions extends RenderOptions {
  icons: Record<string, IconData>;
  root?: ParentNode;
  nameAttr?: string;
}

export function createIcons({
  icons,
  root = document,
  nameAttr = "data-yukino",
  ...options
}: CreateIconsOptions) {
  const lookup = new Map<string, IconData>();
  for (const [key, icon] of Object.entries(icons)) {
    for (const name of [key, icon.name, ...(icon.aliases ?? [])]) if (name) lookup.set(name, icon);
  }
  const result: SVGSVGElement[] = [];
  const selector = xmlName(nameAttr).replace(/[.:]/g, "\\$&");
  for (const el of root.querySelectorAll("[" + selector + "]")) {
    const icon = lookup.get(el.getAttribute(nameAttr)!);
    if (!icon) continue;
    const attrs: SVGProps = Object.fromEntries([...el.attributes].map((a) => [a.name, a.value]));
    delete attrs[nameAttr];
    if (attrs.class) attrs.class = mergeClasses(options.attributes?.class, attrs.class);
    const svg = createElement(
      icon,
      { ...options, attributes: { ...options.attributes, ...attrs } },
      el.ownerDocument,
    );
    el.replaceWith(svg);
    result.push(svg);
  }
  return result;
}
