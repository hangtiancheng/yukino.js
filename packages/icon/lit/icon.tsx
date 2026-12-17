/** @jsxImportSource @yukino.js/lit-jsx */
import type { JSX } from "@yukino.js/lit-jsx/jsx-runtime";
import buildIconNode from "../shared/build-icon-node.js";
import { iconOptions } from "../shared/options.js";
import type { IconData, IconNode, IconOptions, IconSource } from "../shared/types.js";

export type IconProps = JSX.IntrinsicElements["svg"] & IconOptions & { title?: string };
export type IconComponentProps = IconProps & IconSource;

function renderNode([Tag, attrs, children]: IconNode): JSX.Element {
  return <Tag {...attrs}>{children?.map(renderNode)}</Tag>;
}

export function Icon({
  icon,
  iconNodes,
  iconNode,
  title,
  children,
  ...props
}: IconComponentProps): JSX.Element {
  const [, attrs, nodes] = buildIconNode(
    icon ?? { nodes: iconNodes ?? iconNode ?? [] },
    iconOptions(props, !!title || children != null),
  );
  return (
    <svg {...attrs}>
      {title ? <title>{title}</title> : null}
      {nodes?.map(renderNode)}
      {children}
    </svg>
  );
}

export function createIcon(icon: IconData, displayName = icon.name ?? "Icon") {
  const Component = (props: IconProps = {}) => <Icon {...props} icon={icon} />;
  Component.displayName = displayName;
  return Component;
}
