/** @jsxImportSource vue */
import { normalizeClass, type FunctionalComponent, type SVGAttributes, type VNode } from "vue";
import buildIconNode from "../shared/build-icon-node.js";
import { iconOptions } from "../shared/options.js";
import type { IconData, IconNode, IconOptions, IconSource } from "../shared/types.js";

export type IconProps = Omit<SVGAttributes, keyof IconOptions | "children"> &
  IconOptions & { title?: string };
export type IconComponentProps = IconProps & IconSource;

function renderNode([Tag, attrs, children]: IconNode): VNode {
  return <Tag {...attrs}>{children?.map(renderNode)}</Tag>;
}

export const Icon: FunctionalComponent<IconComponentProps> = (
  { icon, iconNodes, iconNode, title, ...props },
  { slots, attrs },
) => {
  const extra = slots.default?.() ?? [];
  const options = iconOptions(
    { ...attrs, ...props, class: normalizeClass(attrs.class) },
    !!title || extra.length > 0,
  );
  const [, svgAttrs, nodes] = buildIconNode(
    icon ?? { nodes: iconNodes ?? iconNode ?? [] },
    options,
  );
  return (
    <svg {...svgAttrs}>
      {title ? <title>{title}</title> : null}
      {nodes?.map(renderNode)}
      {extra}
    </svg>
  );
};
Icon.inheritAttrs = false;
Icon.props = {
  title: String,
  icon: null,
  iconNodes: null,
  iconNode: null,
  size: [Number, String],
  strokeWidth: [Number, String],
  nonScalingStroke: Boolean,
  absoluteStrokeWidth: Boolean,
  includeDefaultClasses: { type: Boolean, default: true },
  className: String,
};

export function createIcon(
  icon: IconData,
  displayName = icon.name ?? "Icon",
): FunctionalComponent<IconProps> {
  const Component: FunctionalComponent<IconProps> = (props, { slots }) => (
    <Icon {...props} icon={icon}>
      {slots}
    </Icon>
  );
  Component.inheritAttrs = false;
  Component.displayName = displayName;
  return Component;
}
