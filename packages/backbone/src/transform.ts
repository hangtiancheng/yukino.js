import { parse } from "@babel/parser";
import { traverseFast, getOuterBindingIdentifiers, isFunction, type Node } from "@babel/types";
import MagicString from "magic-string";
import { createHash } from "node:crypto";

export const runtime = "@yukino.js/backbone";
// Match exact runtime entries, including JSX emitted by precompiled packages.
export const runtimeEntries = /^@yukino\.js\/backbone(?=\/(?:jsx|jsx-dev)-runtime$|$)/;
export const virtualRuntime = runtime + "/vdom";
export const extensions = /\.m?[jt]sx?$/;

export interface Options {
  include?: RegExp;
  exclude?: RegExp;
  refresh?: boolean;
  /** Opt in to Preact virtual DOM reconciliation. Defaults to direct DOM JSX. */
  vaporMode?: boolean;
}
const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);

function unwrap(node: Node): Node {
  while (
    node.type === "TSAsExpression" ||
    node.type === "TSSatisfiesExpression" ||
    node.type === "TSNonNullExpression"
  )
    node = node.expression;
  return node;
}

function signature(fn: Node) {
  const hooks: string[] = [];
  const names = new Map<Node, string>();
  traverseFast(fn, (node) => {
    if (node.type === "VariableDeclarator" && node.init && node.id.type === "Identifier") {
      names.set(node.init, node.id.name);
    }
    if (node.type !== "CallExpression") return;
    const callee = node.callee.type === "MemberExpression" ? node.callee.property : node.callee;
    if (callee.type === "Identifier" && /^use[A-Z0-9]/.test(callee.name))
      hooks.push(callee.name + ":" + (names.get(node) ?? ""));
  });
  return hooks.join(",");
}

// Only modules exporting functions exclusively are safe to accept in isolation.
// A change to shared module code refreshes all local components.
export function instrument(
  code: string,
  id: string,
  hot: "import.meta.hot" | "import.meta.webpackHot",
) {
  const { program } = parse(code, {
    sourceType: "module",
    plugins: [
      "decorators-legacy",
      ...(/\.[cm]?tsx?$/.test(id) ? ["typescript" as const] : []),
      ...(!id.endsWith("ts") ? ["jsx" as const] : []),
    ],
  });
  const output = new MagicString(code);
  const shared = new MagicString(code);
  const components = new Map<string, Node>();
  const exports: string[] = [];
  let safe = true;
  let prefix = "__backbone";
  while (code.includes(prefix)) prefix += "_";
  const register = (name: string, fn: Node) => {
    if (!isFunction(fn) || !/^[A-Z]/.test(name)) return;
    components.set(name, fn);
    shared.overwrite(fn.start!, fn.end!, name);
  };
  for (const statement of program.body) {
    if (statement.type === "ExportDefaultDeclaration") {
      const value = unwrap(statement.declaration);
      if (value.type === "Identifier") exports.push(value.name + ":default");
      else if (isFunction(value)) {
        const name =
          value.type === "FunctionDeclaration" && value.id ? value.id.name : "Default" + prefix;
        if (name === "Default" + prefix) {
          output.overwrite(statement.start!, value.start!, "const " + name + " = ");
          output.remove(value.end!, statement.end!);
          output.appendLeft(statement.end!, ";export default " + name + ";");
        }
        register(name, value);
        exports.push(name + ":default");
      } else safe = false;
      continue;
    }
    if (statement.type === "ExportAllDeclaration" && statement.exportKind !== "type") safe = false;
    const named = statement.type === "ExportNamedDeclaration";
    if (named && statement.exportKind === "type") continue;
    const node = named ? statement.declaration : statement;
    if (node?.type === "FunctionDeclaration" && node.id) register(node.id.name, node);
    if (node?.type === "VariableDeclaration") {
      for (const { id, init } of node.declarations)
        if (id.type === "Identifier" && init) register(id.name, unwrap(init));
    }
    if (!named) continue;
    if (node?.type === "TSEnumDeclaration" || node?.type === "TSModuleDeclaration") safe = false;
    if (node && !node.type.startsWith("TS"))
      exports.push(...Object.keys(getOuterBindingIdentifiers(node)));
    for (const spec of statement.specifiers) {
      if (spec.type !== "ExportSpecifier" || statement.source) safe = false;
      else if (spec.exportKind !== "type")
        exports.push(
          spec.local.name +
            ":" +
            (spec.exported.type === "Identifier" ? spec.exported.name : spec.exported.value),
        );
    }
  }

  if (!safe || !exports.length || exports.some((name) => !components.has(name.split(":")[0]!))) {
    output.append("\n;if (" + hot + "?.data?.backbone) " + hot + ".invalidate();");
  } else {
    const entries = Array.from(
      components,
      ([name, fn]) =>
        `["${name}",${name},"${hash(code.slice(fn.start!, fn.end!))}","${signature(fn)}"]`,
    );
    output.append(`
import {refresh as ${prefix}} from "${runtime}/hmr";
if (${hot}) {
  ${prefix}(${hot}, ${JSON.stringify(exports.sort().join("|"))}, "${hash(shared.toString())}", [${entries.join(",")}]);
  ${hot}.accept();
}`);
  }
  return output;
}
