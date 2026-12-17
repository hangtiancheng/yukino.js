import { toSvg } from "@yukino.js/icon";
import type { Entry, Framework } from "./renderers";

export function snippets(entry: Entry, framework: Framework, size: number, color?: string) {
  const { name, builtin, data } = entry;
  const source = builtin ? "" : 'import data from "./icon-data";\n';
  let usage: string;
  if (framework === "vanilla") {
    usage = `import $ from "jquery";
import { createElement${builtin ? ", " + name : ""} } from "@yukino.js/icon/vanilla";
${source}
const svg = createElement(${builtin ?? "data"}, { size: ${size} });
$("#app").empty().append($(svg)${color ? `.css("color", "${color}")` : ""});`;
  } else {
    const runtime = framework === "lit" ? "@yukino.js/lit-jsx" : framework;
    const pragma = framework === "react" ? "" : `/** @jsxImportSource ${runtime} */\n`;
    const registration = builtin ? "" : `const ${name} = createIcon(data);\n`;
    const style = color ? ` style={{ color: "${color}" }}` : "";
    usage = `${pragma}import { ${builtin ?? "createIcon"} } from "@yukino.js/icon/${framework}";
${source}
${registration}export default () => <${name} size={${size}}${style} />;`;
  }
  return {
    usage,
    get data() {
      return `export default ${JSON.stringify(data, null, 2)} as const;`;
    },
    get svg() {
      return toSvg(data, { size, attributes: { color } });
    },
  };
}

export async function showCode(
  host: HTMLElement,
  text: string,
  tab: keyof ReturnType<typeof snippets>,
  framework: Framework,
) {
  const lang =
    tab === "data"
      ? "typescript"
      : tab === "svg"
        ? "xml"
        : framework === "vanilla"
          ? "javascript"
          : "tsx";
  const dark = document.documentElement.classList.contains("dark");
  // Keep the snippet copyable during loading and ignore stale results after a switch.
  const plain = document.createTextNode(text);
  host.replaceChildren(plain);
  const { highlight } = await import("./highlight");
  if (plain.parentNode === host) plain.replaceWith(await highlight(text, lang, dark));
}
