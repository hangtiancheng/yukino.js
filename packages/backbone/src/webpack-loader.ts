import type { LoaderContext } from "webpack";
import { transformSync } from "esbuild";
import { instrument, runtime } from "./transform.js";

export default function loader(this: LoaderContext<{ refresh: boolean }>, code: string) {
  const id = this.resourcePath;
  const refresh = this.getOptions().refresh && this.hot;
  const source = refresh ? instrument(code, id, "import.meta.webpackHot").toString() : code;
  const result = transformSync(source, {
    loader: /\.[cm]?tsx?$/.test(id) ? (id.endsWith("x") ? "tsx" : "ts") : "jsx",
    jsx: "automatic",
    jsxImportSource: runtime,
    jsxDev: !!refresh,
    sourcefile: id,
    sourcemap: !!this.sourceMap,
    format: "esm",
  });
  this.callback(null, result.code, result.map || undefined);
}
