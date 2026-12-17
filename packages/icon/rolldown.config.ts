import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "rolldown";

const src = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const input: Record<string, string> = {};
for (const target of ["react", "preact"]) {
  input[target + "/dynamic"] = target + "/dynamic-icon.tsx";
  input[target + "/dynamicIconImports"] = target + "/dynamic-icon-imports.ts";
}

for (const file of readdirSync("generated", {
  recursive: true,
  encoding: "utf8",
})) {
  if (!file.endsWith("imports.ts") && /[\\/]/.test(file) && file.endsWith(".ts"))
    input[file.slice(0, -3)] = "generated/" + file;
}

export default defineConfig({
  input,
  external: ["fast-xml-parser", /^(react|preact|vue|@yukino\.js\/lit-jsx)(\/|$)/],
  resolve: {
    alias: {
      "@": src("./src"),
      "#": src("./src/example"),
    },
  },
  output: (["esm", "cjs"] as const).map((format) => {
    const ext = format === "esm" ? "js" : "cjs";
    return {
      dir: "dist",
      format,
      cleanDir: format === "esm",
      exports: "named",
      entryFileNames: "[name]." + ext,
      chunkFileNames: "chunks/[name]-[hash]." + ext,
      banner: (chunk) =>
        chunk.fileName.startsWith("react/") ||
        chunk.moduleIds.some((id) => /[\\/]react[\\/]/.test(id))
          ? '"use client";'
          : "",
    };
  }),
});
