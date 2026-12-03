import { cpSync, rmSync } from "node:fs";
import { defineConfig } from "rolldown";

const skillSource = new URL("../../.agents/skills/yukino-backbone", import.meta.url);
const skillOutput = new URL("./skills/yukino-backbone", import.meta.url);

export default defineConfig({
  input: { index: "src/index.ts", "jsx-runtime": "src/jsx-runtime.ts" },
  external: [
    "@preact/signals-core",
    "html-tag-names",
    "lru-cache",
    "mathml-tag-names",
    "mitt",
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
