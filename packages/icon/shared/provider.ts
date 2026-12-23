import type { IconOptions } from "./types.js";
import { mergeClasses } from "./utils.js";

export type IconConfig = Omit<IconOptions, "width" | "height" | "includeDefaultClasses">;

export function mergeConfig(parent: IconConfig, props: IconConfig): IconConfig {
  return {
    size: props.size ?? parent.size,
    color: props.color ?? parent.color,
    strokeWidth: props.strokeWidth ?? parent.strokeWidth,
    absoluteStrokeWidth: props.absoluteStrokeWidth ?? parent.absoluteStrokeWidth,
    nonScalingStroke: props.nonScalingStroke ?? parent.nonScalingStroke,
    className: mergeClasses(parent.className, props.className),
  };
}
