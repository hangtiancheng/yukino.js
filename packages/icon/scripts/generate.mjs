import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { JSDOM } from "jsdom";

function write(file, source) {
  const path = "generated/" + file + ".ts";
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, source + "\n");
}
function attributes(element) {
  return Object.fromEntries([...element.attributes].map(({ name, value }) => [name, value]));
}
function readChildren(element) {
  const nodes = [];
  for (const child of element.childNodes) {
    if (child.nodeType === 8 || (child.nodeType === 3 && !child.textContent.trim())) continue;
    if (child.nodeType !== 1) throw new Error("Unsupported SVG text in " + element.tagName);
    if (["title", "desc"].includes(child.tagName)) continue;
    const children = readChildren(child);
    const node = [child.tagName, attributes(child)];
    if (children.length) node.push(children);
    nodes.push(node);
  }
  return nodes;
}

const icons = readdirSync("icons")
  .filter((file) => file.endsWith(".svg"))
  .sort()
  .map((file) => {
    const name = file.slice(0, -4);
    if (name === "index" || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name))
      throw new Error("Invalid icon filename: " + file);
    const id = name
      .split("-")
      .map((s) => s[0].toUpperCase() + s.slice(1))
      .join("");
    const raw = readFileSync("icons/" + file, "utf8");
    const { window } = new JSDOM(raw, { contentType: "image/svg+xml" });
    const svg = window.document.documentElement;
    const attrs = attributes(svg);
    const box = attrs.viewBox
      ?.trim()
      .split(/[\s,]+/)
      .map(Number);
    if (
      svg.tagName !== "svg" ||
      box?.length !== 4 ||
      !box.every(Number.isFinite) ||
      box[2] <= 0 ||
      box[3] <= 0
    )
      throw new Error("Invalid SVG or viewBox: " + file);
    // The component owns dimensions and accessibility. Keep standalone metadata in the raw SVG.
    for (const key of [
      "xmlns",
      "width",
      "height",
      "role",
      "aria-label",
      "aria-labelledby",
      "aria-hidden",
      "id",
    ])
      delete attrs[key];
    const data = {
      name,
      width: box[2],
      height: box[3],
      attributes: { fill: "black", stroke: "none", ...attrs },
      nodes: readChildren(svg),
    };
    window.close();
    return { name, id, data, raw };
  });
if (!icons.length || new Set(icons.map((i) => i.id)).size !== icons.length)
  throw new Error("Missing or duplicate icons");

rmSync("generated", { recursive: true, force: true });
for (const target of ["vanilla", "react", "preact", "vue", "lit", "static"]) {
  for (const { name, id, data, raw } of icons) {
    let source;
    if (target === "vanilla") {
      source = `import type { IconData } from "../../../shared/types.js";
export const ${id}: IconData = ${JSON.stringify(data)};`;
    } else if (target === "static") {
      source = `export const ${id}: string = ${JSON.stringify(raw)};`;
    } else {
      source = `import { createIcon } from "../../../${target}/icon.js";
import __iconData from "../../vanilla/icons/${name}.js";
export { __iconData };
export const ${id} = /* @__PURE__ */ createIcon(__iconData, "${id}");`;
    }
    write(target + "/icons/" + name, source + "\nexport default " + id + ";");
  }
  write(
    target + "/icons/index",
    icons.map(({ name, id }) => `export { ${id} } from "./${name}.js";`).join("\n"),
  );
  const api = target === "static" ? "" : `export * from "../../${target}/index.js";`;
  write(
    target + "/index",
    `${api}
export * from "./icons/index.js";
export * as icons from "./icons/index.js";
export { iconNames, type IconName } from "../names.js";`,
  );
}
write(
  "names",
  `export const iconNames = ${JSON.stringify(icons.map((i) => i.name))} as const;
export type IconName = typeof iconNames[number];`,
);
for (const target of ["react", "preact"]) {
  write(
    target + "/imports",
    `export default {
${icons.map(({ name }) => `  "${name}": () => import("./icons/${name}.js"),`).join("\n")}
};`,
  );
}
