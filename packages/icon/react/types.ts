import type { ComponentPropsWithoutRef, ForwardRefExoticComponent, RefAttributes } from "react";
import type { IconOptions, IconSource } from "../shared/types.js";

export type { IconData, IconNode } from "../shared/types.js";
export type SVGAttributes = ComponentPropsWithoutRef<"svg">;
export type IconProps = Omit<SVGAttributes, keyof IconOptions> & IconOptions & { title?: string };
export type IconComponentProps = IconProps & IconSource;
export type IconType = ForwardRefExoticComponent<IconProps & RefAttributes<SVGSVGElement>>;
