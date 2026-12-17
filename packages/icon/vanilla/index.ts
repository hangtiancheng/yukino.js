import buildIconNode from "@/shared/build-icon-node.js";
import { defaultAttributes, entities } from "@/shared/consts.js";
import type { BuildParams, IconData, IconNode, SVGProps } from "@/shared/types.js";

export { buildIconNode };
export { defineIcon, defineIcon as createIcon } from "@/shared/define-icon.js";
export { getBrandName, setBrandName, defaultAttributes } from "@/shared/consts.js";
export type * from "@/shared/types.js";

function createNode([tag, attributes, children]: IconNode, doc: Document) {
  const el = doc.createElementNS(defaultAttributes.xmlns, tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value != null) el.setAttribute(name, String(value));
  }
  for (const child of children ?? []) el.appendChild(createNode(child, doc));
  return el;
}

export function createElement(icon: IconData, options?: BuildParams, doc = document) {
  return createNode(buildIconNode(icon, options), doc) as SVGSVGElement;
}

function xmlName(name: string) {
  if (!/^[a-zA-Z_][\w.:-]*$/.test(name)) throw new Error("Invalid XML name: " + name);
  return name;
}

function serialize([tag, attrs, children]: IconNode): string {
  let markup = "<" + xmlName(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value == null) continue;
    const escaped = String(value).replace(/[&<>"']/g, (c) => entities[c as keyof typeof entities]);
    markup += ` ${xmlName(name)}="${escaped}"`;
  }
  return markup + ">" + (children?.map(serialize).join("") ?? "") + "</" + tag + ">";
}

export function toSvg(icon: IconData, options?: BuildParams) {
  return serialize(buildIconNode(icon, options));
}

export interface CreateIconsOptions extends BuildParams {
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
  for (const el of root.querySelectorAll("[" + xmlName(nameAttr) + "]")) {
    const icon = lookup.get(el.getAttribute(nameAttr)!);
    if (!icon) continue;
    const attrs: SVGProps = Object.fromEntries([...el.attributes].map((a) => [a.name, a.value]));
    delete attrs[nameAttr];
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
