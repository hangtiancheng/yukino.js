import { defineConfig } from "rollup";
import typescript from "@rollup/plugin-typescript";
import resolve from "@rollup/plugin-node-resolve";
import { dts } from "rollup-plugin-dts";
const input = "src/index.ts";
const external = ["react", "react-router", "react-router-v5"];
export default defineConfig([
  {
    input,
    external,
    plugins: [
      resolve(),
      typescript({
        include: ["src/**/*.ts"],
        exclude: ["**/*.test.ts"],
        noEmitOnError: true,
      }),
    ],
    output: [
      { file: "dist/index.mjs", format: "es" },
      { file: "dist/index.cjs", format: "cjs", exports: "named" },
    ],
  },
  {
    input,
    external,
    plugins: [dts()],
    output: [{ file: "dist/index.d.ts" }, { file: "dist/index.d.cts" }],
  },
]);
