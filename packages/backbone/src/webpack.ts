import { fileURLToPath } from "node:url";
import type { Compiler } from "webpack";
import { extensions, type Options } from "./transform.js";
export type { Options } from "./transform.js";

export default class BackbonePlugin {
  constructor(private readonly options: Options = {}) {}
  apply(compiler: Compiler) {
    const { include = extensions, exclude = /node_modules/, refresh = true } = this.options;
    compiler.options.resolve.extensions = [
      ...new Set([".tsx", ".ts", ".jsx", ...(compiler.options.resolve.extensions ?? ["..."])]),
    ];
    compiler.options.module.rules.push({
      test: include,
      exclude,
      loader: fileURLToPath(new URL("./webpack-loader.js", import.meta.url)),
      options: { refresh: refresh && compiler.options.mode === "development" },
    });
  }
}
export { BackbonePlugin };
