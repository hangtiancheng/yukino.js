"use client";

import { hasA11yProp, mergeClasses } from "../shared/utils";
import { useIconContext } from "./context";
import { IconData, IconNode, IconProps } from "./types";
import { forwardRef, type Ref, createElement } from "react";
import buildIconForReact from "../shared/build-icon-for-react";

type IconComponentProps = IconProps &
  (
    | {
        iconNodes: IconNode[];
        icon?: never;
      }
    | {
        iconNodes?: never;
        icon: IconData;
      }
  );

function getDefaultIconData(iconNodes: IconNode[] = []): IconData {
  return {
    nodes: iconNodes,
    aliases: [],
    size: 24,
  };
}

/**
 * Icon component
 *
 * @component Icon
 * @param {object} props
 * @param {string} props.color - The color of the icon
 * @param {number} props.size - The size of the icon
 * @param {number} props.strokeWidth - The stroke width of the icon
 * @param {boolean} props.absoluteStrokeWidth - Whether to use absolute stroke width
 * @param {boolean} props.nonScalingStroke - Whether to use non scaling strokes
 * @param {string} props.className - The class name of the icon
 * @param {LucideIconNode[]} props.children - The children of the icon
 * @param {LucideIconNode[]} props.iconNode - The icon node of the icon
 *
 * @returns {ForwardRefExoticComponent} LucideIcon
 */

const Icon = forwardRef<SVGSVGElement, IconComponentProps>(
  (props: IconComponentProps, ref: Ref<SVGSVGElement>) => {
    const {
      color,
      size,
      width,
      height,
      strokeWidth,
      absoluteStrokeWidth,
      nonScalingStroke,
      className = "",
      children,
      iconNodes = [],
      icon = getDefaultIconData(iconNodes),
      ...rest
    } = props;

    const {
      size: contextSize = 24,
      strokeWidth: contextStrokeWidth = 2,
      absoluteStrokeWidth: contextAbsoluteStrokeWidth = false,
      nonScalingStroke: contextNonScalingStroke = false,
      color: contextColor = "currentColor",
      className: contextClass = "",
    } = useIconContext();

    const hasAccessibleProp = hasA11yProp(rest);

    const [name, svgAttributes, builtIconNodes = [] satisfies IconNode[]] =
      buildIconForReact(icon, {
        color: color ?? contextColor,
        width: width ?? size ?? contextSize,
        height: height ?? size ?? contextSize,
        strokeWidth: strokeWidth ?? contextStrokeWidth,
        absoluteStrokeWidth: absoluteStrokeWidth ?? contextAbsoluteStrokeWidth,
        nonScalingStroke: nonScalingStroke ?? contextNonScalingStroke,
        className: mergeClasses(contextClass, className),
        hasA11yProp: hasAccessibleProp,
        attributes: rest,
      });

    return createElement(
      name, // type: string, actually "svg"
      {
        ref,
        ...svgAttributes,
      }, // props?: (ClassAttributes<SVGSVGElement> & DOMAttributes<SVGSVGElement>) | null | undefined
      [
        // TODO: _children is unused
        ...builtIconNodes.map(([tag, attrs, _children]) =>
          createElement(tag, attrs),
        ),
        ...(Array.isArray(children) ? children : [children]),
      ],
    );
  },
);

export default Icon;
