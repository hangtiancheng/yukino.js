import { defaultAttributes, getBrandName, getClassNamePrefix } from "./consts.js";
import type { BuildParams, IconData, IconNode, SVGProps } from "./types.js";
import { hasA11yProp, mergeClasses } from "./utils.js";

export default function buildIconNode(icon: IconData, params: BuildParams = {}): IconNode {
  const {
    attributes = {},
    attributeNames,
    nonScalingStroke,
    includeDefaultClasses = true,
  } = params;
  const viewWidth = icon.width ?? icon.size ?? defaultAttributes.width;
  const viewHeight = icon.height ?? icon.size ?? defaultAttributes.height;
  const width = params.width ?? params.size ?? defaultAttributes.width;
  const height = params.height ?? params.size ?? defaultAttributes.height;
  const classes = includeDefaultClasses
    ? [
        getBrandName(),
        ...[icon.name, ...(icon.aliases ?? [])]
          .filter(Boolean)
          .map((name) => getClassNamePrefix() + name),
      ]
    : [];
  const { class: cls, className, ...rest } = attributes;
  const merged = mergeClasses(
    ...classes,
    params.className,
    typeof cls === "string" ? cls : undefined,
    typeof className === "string" ? className : undefined,
  );

  const root: SVGProps = {
    ...defaultAttributes,
    viewBox: `0 0 ${viewWidth} ${viewHeight}`,
    ...icon.attributes,
    width,
    height,
  };
  if (params.color != null) root.stroke = params.color;
  let strokeWidth = params.strokeWidth ?? root["stroke-width"];
  if (params.absoluteStrokeWidth && !nonScalingStroke) {
    const scaled = (Number(strokeWidth) * viewWidth) / Number(width);
    if (Number.isFinite(scaled)) strokeWidth = scaled;
  }
  root["stroke-width"] = strokeWidth;
  if (merged) root.class = merged;
  if (!(params.hasA11yProp ?? hasA11yProp(attributes))) root["aria-hidden"] = "true";

  function mapAttrs(attrs: SVGProps) {
    if (!attributeNames) return attrs;
    return Object.fromEntries(
      Object.entries(attrs).map(([key, value]) => [attributeNames[key] ?? key, value]),
    );
  }
  function child([tag, attrs, children]: IconNode): IconNode {
    const props = mapAttrs(
      nonScalingStroke ? { "vector-effect": "non-scaling-stroke", ...attrs } : attrs,
    );
    return children ? [tag, props, children.map(child)] : [tag, props];
  }
  return [
    "svg",
    mapAttrs({ ...root, ...rest }),
    nonScalingStroke || attributeNames ? icon.nodes.map(child) : icon.nodes,
  ];
}
