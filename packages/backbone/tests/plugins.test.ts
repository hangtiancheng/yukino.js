// @vitest-environment node
import { test, expect, vi } from "vitest";
import webpack from "webpack";
import { transformSync } from "esbuild";
import type { ResolvedConfig, UserConfig } from "vite";
import backbone from "@yukino.js/backbone/react";
import BackbonePlugin from "@yukino.js/backbone/webpack";
import loader from "../src/webpack-loader.js";
import { instrument } from "../src/transform.js";

test.each([
  "export const App = (() => <p />) satisfies Component",
  "export const App = (() => <p />) as Component",
  "export default (() => <p />) satisfies Component",
  "export default function App(){return null}",
  "export default function(){return null}",
  "export default (() => <p/>)",
  "const App=()=>null;export default App",
  "const App=()=>null;export {App as Alias}",
  "const __backbone=1;export type Props = {};export interface Data{};export function App({n}: {n:number}){const x=hooks.useSignal(n);return <p>{x}</p>}",
  "const helper=()=>null; export const App=()=>{useEffect(()=>{},[]);return helper()}",
])("registers component-only modules: %s", (code) => {
  const result = instrument(code, "file.tsx", "import.meta.hot").toString();
  expect(result).toContain("import.meta.hot.accept()");
  expect(() => transformSync(result, { loader: "tsx" })).not.toThrow();
});

test.each([
  "export const value=1",
  "export * from './other'",
  "export {A} from './other'",
  "export default 42",
  "export function App(){};export function helper(){}",
  "const App = 1",
  "export default class Old{}",
])("propagates unsafe changes: %s", (code) => {
  const next = instrument(code, "file.js", "import.meta.webpackHot").toString();
  expect(next).not.toContain(".accept()");
  expect(next).toContain(".invalidate()");
});

test("configures Vite automatic JSX and limits refresh to dev clients", () => {
  const plugin = backbone();
  const config = plugin.config as (options: UserConfig, env: { command: string }) => UserConfig;
  const resolved = plugin.configResolved as (config: ResolvedConfig) => void;
  const transform = plugin.transform as (
    code: string,
    id: string,
    options?: { ssr: boolean },
  ) => { code: string } | undefined;
  const dev = { command: "serve" };
  expect(config({}, dev)).toMatchObject({
    oxc: { jsx: { runtime: "automatic", importSource: "@yukino.js/backbone" } },
    optimizeDeps: { exclude: ["@yukino.js/backbone"] },
  });
  expect(config({}, { command: "build" }).optimizeDeps).toBeUndefined();
  expect(config({ server: { hmr: false } }, dev).optimizeDeps).toBeUndefined();
  expect(config({ optimizeDeps: { noDiscovery: true } }, dev).optimizeDeps).toBeUndefined();
  for (const id of ["@yukino.js/backbone", "@yukino.js/backbone/router"]) {
    expect(config({ optimizeDeps: { include: [id] } }, dev).optimizeDeps).toBeUndefined();
  }
  const disabled = backbone({ refresh: false }).config as typeof config;
  expect(disabled({}, dev).optimizeDeps).toBeUndefined();
  const run = (id: string, ssr = false) => transform("export const X=()=>null", id, { ssr });
  expect(run("a.tsx")).toBeUndefined();
  resolved({ command: "serve", server: {} } as ResolvedConfig);
  expect(run("a.tsx")?.code).toContain("import.meta.hot.accept()");
  for (const id of ["node_modules/a.jsx", "a.css", "\0virtual.ts"]) expect(run(id)).toBeUndefined();
  expect(run("a.tsx?t=23")?.code).toContain("import.meta.hot.accept()");
  expect(run("a.tsx?raw")).toBeUndefined();
  expect(run("a.jsx", true)).toBeUndefined();
  resolved({ command: "build" } as ResolvedConfig);
  expect(run("a.tsx")).toBeUndefined();
});

test("installs webpack rules and compiles TypeScript and JSX with production refresh stripped", () => {
  const compiler = webpack({ mode: "development", plugins: [new BackbonePlugin()] })!;
  expect(compiler.options.module.rules).toContainEqual(
    expect.objectContaining({ options: { refresh: true } }),
  );
  compiler.close(() => {});
  const callback = vi.fn();
  const run = (resourcePath: string, hot: boolean) =>
    loader.call(
      {
        resourcePath,
        hot,
        callback,
        sourceMap: hot,
        getOptions: () => ({ refresh: true }),
      } as unknown as ThisParameterType<typeof loader>,
      resourcePath.endsWith(".ts") ? "export const App=()=>null" : "export const App=()=><p/>",
    );
  run("file.tsx", true);
  expect(callback).toHaveBeenLastCalledWith(
    null,
    expect.stringContaining("import.meta.webpackHot.accept()"),
    expect.any(String),
  );
  run("file.ts", true);
  run("file.jsx", false);
  const output = callback.mock.lastCall![1];
  expect(output).toContain("@yukino.js/backbone/jsx-runtime");
  expect(output).not.toContain("webpackHot");
});

test("propagates TypeScript runtime declarations alongside components", () => {
  const code = "export enum Mode { A, B }; export function Page() {return null}";
  expect(instrument(code, "page.ts", "import.meta.hot").toString()).not.toContain(".accept()");
});
