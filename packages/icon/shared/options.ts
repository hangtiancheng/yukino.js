import type { BuildParams, IconOptions, SVGProps } from "./types.js";
import { hasA11yProp, mergeClasses } from "./utils.js";

export function iconOptions(
  props: IconOptions & SVGProps,
  hasChildren: boolean,
  defaults: IconOptions = {},
): BuildParams {
  const {
    color,
    size,
    width,
    height,
    strokeWidth,
    absoluteStrokeWidth,
    nonScalingStroke,
    className,
    includeDefaultClasses,
    ...attributes
  } = props;
  return {
    color: color ?? defaults.color,
    size: size ?? defaults.size,
    width,
    height,
    strokeWidth: strokeWidth ?? defaults.strokeWidth,
    absoluteStrokeWidth: absoluteStrokeWidth ?? defaults.absoluteStrokeWidth,
    nonScalingStroke: nonScalingStroke ?? defaults.nonScalingStroke,
    className: mergeClasses(defaults.className, className),
    includeDefaultClasses,
    attributes,
    hasA11yProp: hasChildren || hasA11yProp(attributes),
  };
}
