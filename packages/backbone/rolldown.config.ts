import { cpSync, rmSync } from "node:fs";
import { defineConfig } from "rolldown";

const skillSource = new URL("../../.agents/skills/yukino-backbone", import.meta.url);
const skillOutput = new URL("./skills/yukino-backbone", import.meta.url);

export default defineConfig({
  input: {
    react: "src/react.ts",
    webpack: "src/webpack.ts",
    hmr: "src/hmr.ts",
    router: "src/router.tsx",
    service: "src/service.ts",
    swr: "src/swr.ts",
    store: "src/store.ts",
    "webpack-loader": "src/webpack-loader.ts",
    index: "src/index.ts",
    vdom: "src/vdom.ts",
    "jsx-runtime": "src/jsx-runtime.ts",
  },
  external: [
    /^node:/,
    /^zustand\//,
    "@tanstack/query-core",
    "@remix-run/router",
    "@babel/types",
    "@babel/parser",
    "magic-string",
    "esbuild",
    "@preact/signals-core",
    "preact",
    // Keep router JSX selectable by the consuming application's plugin.
    "@yukino.js/backbone/jsx-runtime",
    "html-tag-names",
    "lru-cache",
    "mathml-tag-names",
    "p-queue",
    "property-information",
    "safe-stable-stringify",
    "svg-tag-names",
    "web-namespaces",
  ],
  plugins: [
    {
      name: "copy-skill",
      writeBundle() {
        rmSync(skillOutput, { recursive: true, force: true });
        cpSync(skillSource, skillOutput, { recursive: true });
      },
    },
  ],
  tsconfig: "tsconfig.json",
  output: { dir: "dist", format: "esm", sourcemap: true, cleanDir: true },
});
