export type SVGProps = Record<string, unknown>;

export type IconNode<Name extends string = string, Props extends SVGProps = SVGProps> = readonly [
  tag: Name,
  attributes: Props,
  children?: readonly IconNode<Name, Props>[],
];

export interface IconData<Name extends string = string, Props extends SVGProps = SVGProps> {
  name?: string;
  nodes: readonly IconNode<Name, Props>[];
  aliases?: readonly string[];
  size?: number;
  width?: number;
  height?: number;
  attributes?: SVGProps;
}

export interface IconOptions {
  color?: string;
  size?: string | number;
  width?: string | number;
  height?: string | number;
  strokeWidth?: string | number;
  absoluteStrokeWidth?: boolean;
  nonScalingStroke?: boolean;
  className?: string;
  includeDefaultClasses?: boolean;
}

export interface BuildParams extends IconOptions {
  hasA11yProp?: boolean;
  attributes?: SVGProps;
  attributeNames?: Record<string, string>;
}

export type IconSource =
  | { icon: IconData; iconNodes?: never; iconNode?: never }
  | { iconNodes: readonly IconNode[]; icon?: never; iconNode?: never }
  | { iconNode: readonly IconNode[]; icon?: never; iconNodes?: never };
