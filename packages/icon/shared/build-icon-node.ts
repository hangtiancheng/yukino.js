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
  const { class: baseClass, className: baseClassName, ...base } = icon.attributes ?? {};
  const { class: cls, className, ...rest } = attributes;
  const merged = mergeClasses(
    ...classes,
    baseClass,
    baseClassName,
    params.className,
    cls,
    className,
  );

  const root: SVGProps = {
    ...defaultAttributes,
    viewBox: `0 0 ${viewWidth} ${viewHeight}`,
    ...base,
    width,
    height,
    stroke: params.color ?? base.stroke ?? defaultAttributes.stroke,
    "stroke-width": params.strokeWidth ?? base["stroke-width"] ?? defaultAttributes["stroke-width"],
    ...rest,
  };
  if (params.absoluteStrokeWidth && !nonScalingStroke) {
    // Use the final dimensions, including viewBox and placeholder overrides.
    const boxWidth = Number(
      String(root.viewBox)
        .trim()
        .split(/[\s,]+/)[2],
    );
    const renderedWidth = Number(String(root.width).replace(/px$/, ""));
    const scaled = (Number(root["stroke-width"]) * boxWidth) / renderedWidth;
    if (boxWidth > 0 && renderedWidth > 0 && Number.isFinite(scaled)) root["stroke-width"] = scaled;
  }
  if (merged) root.class = merged;
  if (!(params.hasA11yProp ?? hasA11yProp(root)) && root["aria-hidden"] == null)
    root["aria-hidden"] = "true";

  function mapAttrs(attrs: SVGProps) {
    if (!attributeNames) return attrs;
    return Object.fromEntries(
      Object.entries(attrs).map(([key, value]) => [
        Object.hasOwn(attributeNames, key) ? (attributeNames[key] ?? key) : key,
        value,
      ]),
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
    mapAttrs(root),
    nonScalingStroke || attributeNames ? icon.nodes.map(child) : icon.nodes,
  ];
}
