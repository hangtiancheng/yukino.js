import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseSvg } from "@/parse-svg.ts";

function write(file, source) {
  const path = "generated/" + file + ".ts";
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, source + "\n");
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
    const { width, height, attributes, nodes } = parseSvg(raw, {
      requireViewBox: true,
    });
    const data = {
      name,
      width,
      height,
      attributes: { fill: "black", stroke: "none", ...attributes },
      nodes,
    };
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
