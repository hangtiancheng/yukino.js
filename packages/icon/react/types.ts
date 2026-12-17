import type { SVGProps, ForwardRefExoticComponent, RefAttributes } from "react";
import type {
  IconData as SharedIconData,
  IconNode as SharedIconNode,
} from "../shared/types";

export type SVGAttributes = Partial<SVGProps<SVGSVGElement>>;

type ElementAttributes = RefAttributes<SVGAttributes> & SVGAttributes;

export type IconData = SharedIconData<string, SVGAttributes>;

export type IconNode = SharedIconNode<string, SVGAttributes>;

export interface IconProps extends ElementAttributes {
  size?: string | number | undefined;
  absoluteStrokeWidth?: boolean | undefined;
  nonScalingStroke?: boolean | undefined;
}

export type IconType = ForwardRefExoticComponent<
  Omit<IconProps, "ref"> & RefAttributes<SVGAttributes>
>;
