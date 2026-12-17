import buildIconNode from "./build-icon-node";
import { BuildParams, IconData, IconNode } from "./types";

function buildIconForReact(
  icon: IconData,
params: BuildParams,

): IconNode {

  return buildIconNode(icon, {
    ...params,
    attributeNames: {
      ...params.attributeNames,
      class: "className",
      "stroke-width": "strokeWidth",
      "stroke-linecap": "strokeLinecap",
      "stroke-linejoin": "strokeLinejoin",
      "vector-effect": "vectorEffect",
    },
  });
}

export default buildIconForReact;
