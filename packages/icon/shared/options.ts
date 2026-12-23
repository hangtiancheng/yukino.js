import type { BuildParams, IconOptions, SVGProps } from "./types.js";
import { mergeClasses } from "./utils.js";

function hasContent(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasContent);
  return value != null && typeof value !== "boolean" && value !== "";
}

export function iconOptions(
  props: IconOptions & SVGProps,
  children: unknown,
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
    hasA11yProp: hasContent(children) || undefined,
  };
}
