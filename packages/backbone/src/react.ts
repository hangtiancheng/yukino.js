import type { Plugin } from "vite";
import { extensions, instrument, runtime, type Options } from "./transform.js";
export type { Options } from "./transform.js";

export default function backbone({
  include = extensions,
  exclude = /node_modules/,
  refresh = true,
}: Options = {}): Plugin {
  let enabled = false;
  return {
    name: "yukino:backbone",
    enforce: "pre",
    config() {
      return {
        oxc: { jsx: { runtime: "automatic", importSource: runtime } },
        resolve: { dedupe: [runtime, "@preact/signals-core"] },
      };
    },
    configResolved(config) {
      enabled =
        refresh &&
        config.command === "serve" &&
        !config.isProduction &&
        config.server.hmr !== false;
    },
    transform(code, id, options) {
      if (!enabled || options?.ssr || id.startsWith("\0") || !include.test(id) || exclude.test(id))
        return;
      const result = instrument(code, id, "import.meta.hot");
      return {
        code: result.toString(),
        map: result.generateMap({ hires: true, source: id, includeContent: true }),
      };
    },
  };
}
