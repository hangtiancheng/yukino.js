export type SVGProps = Record<string, unknown>;

/**
 * A icon node.
 */
export type IconNode<
  Name extends string = string,
  Props extends SVGProps = SVGProps,
> =
  | [name: Name, attributes: Props]
  | [name: Name, attributes: Props, children: IconNode<Name, Props>[]];

/**
 * A icon object that fully describes an icon to be displayed.
 */

export type IconData<
  Name extends string = string,
  Props extends SVGProps = SVGProps,
> = {
  name?: string | undefined;
  nodes: IconNode<Name, Props>[];
  aliases?: string[] | undefined;
} & (
  | {
      size?: number | undefined;
      width?: never;
      height?: never;
    }
  | {
      size?: never;
      width?: number | undefined;
      height?: number | undefined;
    }
);

/**
 * Build parameters for creating a icon instance for display.
 */
export type BuildParams<Props extends SVGProps = SVGProps> = {
  /**
   * The color of the icon.
   */
  color?: string | undefined;
  /**
   * The stroke width.
   */
  strokeWidth?: string | number | undefined;
  /**
   * Whether to use absolute stroke width.
   * @deprecated Use `nonScalingStroke` instead.
   */
  absoluteStrokeWidth?: boolean;
  /**
   * Adds [`vector-effect="non-scaling-stroke"`](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/vector-effect) to child elements.
   */
  nonScalingStroke?: boolean | undefined;
  /**
   * Extra CSS class names to pass to the SVG element.
   */
  className?: string;
  /**
   * Include default classNames on the SVG element.
   *
   * @default true
   */
  includeDefaultClasses?: boolean;
  /**
   * Whether the rendered icon already has accessibility props.
   * If false, `aria-hidden="true"` is added automatically.
   *
   * @default true
   */
  hasA11yProp?: boolean;
  /**
   * Any extra attributes to pass to the SVG element.
   */
  attributes?: Props;
  /**
   * The attribute names to use for various HTML attributes.
   */
  attributeNames?: Record<string, string>;
} & (
  | {
      size?: string | number | undefined | null;
      width?: never;
      height?: never;
    }
  | {
      size?: never;
      width?: string | number | undefined | null;
      height?: string | number | undefined | null;
    }
);
