import type { Plugin } from "vite";
import {
  extensions,
  instrument,
  runtime,
  runtimeEntries,
  virtualRuntime,
  type Options,
} from "./transform.js";
export type { Options } from "./transform.js";

export default function backbone({
  include = extensions,
  exclude = /node_modules/,
  refresh = true,
  vaporMode = false,
}: Options = {}): Plugin {
  let enabled = false;
  return {
    name: "yukino:backbone",
    enforce: "pre",
    config({ server, optimizeDeps }, { command }) {
      // Keep the renderer and the injected /hmr import in the same ESM graph, even for linked packages.
      const useNativeModules =
        refresh &&
        command === "serve" &&
        server?.hmr !== false &&
        !optimizeDeps?.noDiscovery &&
        !optimizeDeps?.include?.some((id) => id === runtime || id.startsWith(runtime + "/"));
      return {
        oxc: { jsx: { runtime: "automatic", importSource: vaporMode ? virtualRuntime : runtime } },
        resolve: {
          dedupe: [runtime, "@preact/signals-core"],
          ...(vaporMode && { alias: [{ find: runtimeEntries, replacement: virtualRuntime }] }),
        },
        ...(useNativeModules && { optimizeDeps: { exclude: [runtime] } }),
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
      const file = id.split("?", 1)[0]!;
      include.lastIndex = exclude.lastIndex = 0;
      if (
        !enabled ||
        options?.ssr ||
        id.startsWith("\0") ||
        /[?&](?:raw|url|worker|sharedworker)\b/.test(id) ||
        !include.test(file) ||
        exclude.test(file)
      )
        return;
      const result = instrument(code, file, "import.meta.hot");
      return {
        code: result.toString(),
        map: result.generateMap({ hires: true, source: id, includeContent: true }),
      };
    },
  };
}
