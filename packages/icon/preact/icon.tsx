/** @jsxImportSource preact */
import type { JSX, FunctionalComponent, Ref } from "preact";
import { forwardRef } from "preact/compat";
import buildIconNode from "../shared/build-icon-node.js";
import { iconOptions } from "../shared/options.js";
import { useIconContext } from "./context.js";
import type { IconComponentProps, IconData, IconNode, IconProps, IconType } from "./types.js";

function renderNode([tag, attrs, children]: IconNode, index: number): JSX.Element {
  const Tag = tag as keyof SVGElementTagNameMap & keyof JSX.IntrinsicElements;
  const { key, ...props } = attrs;
  return (
    <Tag key={typeof key === "string" || typeof key === "number" ? key : index} {...props}>
      {children?.map(renderNode)}
    </Tag>
  );
}

// compat.forwardRef uses Omit, which would collapse the mutually exclusive IconSource variants.
export const Icon = forwardRef<SVGSVGElement, IconComponentProps>(
  ({ icon, iconNodes, iconNode, title, children, ...props }, ref) => {
    const options = iconOptions(props, !!title || children != null, useIconContext());
    const [, attrs, nodes] = buildIconNode(icon ?? { nodes: iconNodes ?? iconNode ?? [] }, options);
    return (
      <svg {...attrs} ref={ref}>
        {title ? <title>{title}</title> : null}
        {nodes?.map(renderNode)}
        {children}
      </svg>
    );
  },
) as FunctionalComponent<IconComponentProps & { ref?: Ref<SVGSVGElement> }>;
Icon.displayName = "Icon";

export function createIcon(icon: IconData, displayName = icon.name ?? "Icon"): IconType {
  const Component = forwardRef<SVGSVGElement, IconProps>((props, ref) => (
    <Icon {...props} icon={icon} ref={ref} />
  ));
  Component.displayName = displayName;
  return Component;
}

export default Icon;
