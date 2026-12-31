import buildIconNode from "./build-icon-node.js";
import type { BuildParams, IconData } from "./types.js";

const attributeNames = {
  class: "className",
  "stroke-width": "strokeWidth",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-dasharray": "strokeDasharray",
  "stroke-dashoffset": "strokeDashoffset",
  "stroke-opacity": "strokeOpacity",
  "stroke-miterlimit": "strokeMiterlimit",
  "fill-opacity": "fillOpacity",
  "fill-rule": "fillRule",
  "clip-rule": "clipRule",
  "clip-path": "clipPath",
  "vector-effect": "vectorEffect",
  "xlink:href": "xlinkHref",
};

export default function buildIconForReact(icon: IconData, params: BuildParams) {
  return buildIconNode(icon, { ...params, attributeNames });
}
