import type { FunctionalComponent, JSX, Ref } from "preact";
import type { IconOptions, IconSource } from "../shared/types.js";

export type { IconData, IconNode } from "../shared/types.js";
export type SVGAttributes = JSX.IntrinsicElements["svg"];
export type IconProps = Omit<SVGAttributes, keyof IconOptions | "title" | "ref"> &
  IconOptions & { title?: string };
export type IconComponentProps = IconProps & IconSource;
export type IconType = FunctionalComponent<IconProps & { ref?: Ref<SVGSVGElement> }>;
