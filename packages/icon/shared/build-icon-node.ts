import { getClassNamePrefix, defaultAttributes, getBrandName } from "./consts";
import { BuildParams, IconData, IconNode, SVGProps } from "./types";
import { isDefined, mergeClasses } from "./utils";

function buildIconNode(icon: IconData, params: BuildParams = {}): IconNode {
  const { size, width, height, aliases, nodes } = icon;

  const {
    attributeNames = {} satisfies Record<string, string>,
    color,
    size: sizeParam,
    width: widthParam,
    height: heightParam,
    strokeWidth: strokeWidthParam,
    className: classNameParam,
    hasA11yProp = true,
    nonScalingStroke,
    absoluteStrokeWidth,
    includeDefaultClasses = true,
  } = params;

  const getAttributeName = (attributeName: string) =>
    attributeNames[attributeName] ?? attributeName;

  const viewBoxWidth = size ?? width ?? defaultAttributes.width;
  const viewBoxWidthParam = sizeParam ?? widthParam ?? defaultAttributes.width;

  const viewBoxHeight = size ?? height ?? defaultAttributes.height;
  // const viewBoxHeightParam = sizeParam ?? heightParam ?? defaultAttributes.height;

  const aliasClassNames =
    aliases
      ?.filter(
        (alias: string): alias is string =>
          typeof alias === "string" && alias.trim() !== "",
      )
      .map((alias: string) => `${getClassNamePrefix()}${alias}`) ?? [];

  const iconClassNames = [
    ...(icon.name ? [`${getClassNamePrefix()}${icon.name}`] : []),
    ...aliasClassNames,
  ];

  const classNamesFromParam = classNameParam?.split(" ").filter(Boolean) ?? [];

  const className = includeDefaultClasses
    ? mergeClasses(getBrandName(), ...iconClassNames, ...classNamesFromParam)
    : mergeClasses(...classNamesFromParam);

  let calculatedStrokeWidth =
    strokeWidthParam ?? defaultAttributes["stroke-width"];

  if (absoluteStrokeWidth) {
    const scaled =
      (Number(calculatedStrokeWidth) * Number(viewBoxWidth)) /
      Number(viewBoxWidthParam);

    // Only numeric lengths can be scaled; a CSS unit such as `1em`, or a size of `0`, makes the
    // conversion non-finite, so the unscaled width stands rather than emitting `NaN`.
    if (Number.isFinite(scaled)) calculatedStrokeWidth = scaled;
  }

  const attributes = {
    ...Object.entries(defaultAttributes).reduce((attrs, [attrName, value]) => {
      attrs[getAttributeName(attrName)] = value;
      return attrs;
    }, {} as SVGProps),

    ...(color && {
      [getAttributeName("stroke")]: color,
    }),

    ...(isDefined(sizeParam) && {
      [getAttributeName("width")]: sizeParam,
      [getAttributeName("height")]: sizeParam,
    }),

    ...(isDefined(widthParam) && {
      [getAttributeName("width")]: widthParam,
    }),

    ...(isDefined(heightParam) && {
      [getAttributeName("height")]: heightParam,
    }),

    [getAttributeName("stroke-width")]: calculatedStrokeWidth,

    ...(className && {
      [getAttributeName("class")]: className,
    }),
    [getAttributeName("viewBox")]: `0 0 ${viewBoxWidth} ${viewBoxHeight}`,

    ...(hasA11yProp
      ? {}
      : {
          [getAttributeName("aria-hidden")]: 'true',
        }),
  };

  return [
    "svg",
    attributes,
    nodes.map((child: IconNode) => {
      const [name, attrs, children] = child;
      const nextAttrs = nonScalingStroke
        ? {
            [getAttributeName("vector-effect")]: "non-scaling-stroke",
            ...attrs,
          }
        : attrs;
      return children ? [name, nextAttrs, children] : [name, nextAttrs];
    }),
  ];
}

export default buildIconNode;
