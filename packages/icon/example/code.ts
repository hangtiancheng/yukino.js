import { toSvg } from "@yukino.js/icon";
import type { Entry, Framework } from "./renderers";

export function snippets(entry: Entry, framework: Framework, size: number, color?: string) {
  const { name, builtin, data } = entry;
  const source = builtin ? "" : `import source from "./${entry.filename}?raw";\n`;
  const registration = builtin ? "" : `const ${name} = createIcon("${name}", source);\n`;
  let usage: string;
  if (framework === "vanilla") {
    usage = `import { createElement, ${builtin ?? "createIcon"} } from "@yukino.js/icon/vanilla";
${source}
${registration}const svg = createElement(${name}, { size: ${size} });
${color ? `svg.style.color = "${color}";\n` : ""}document.getElementById("app").replaceChildren(svg);`;
  } else if (framework === "vue") {
    const style = color ? ` style="color: ${color}"` : "";
    usage = `<script setup lang="ts">
import { ${builtin ?? "createIcon"} } from "@yukino.js/icon/vue";
${source}${registration ? "\n" + registration : ""}</script>

<template>
  <${name} :size="${size}"${style} />
</template>`;
  } else {
    const runtime = framework === "lit" ? "@yukino.js/lit-jsx" : framework;
    const pragma = framework === "react" ? "" : `/** @jsxImportSource ${runtime} */\n`;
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

export type CodeTab = keyof ReturnType<typeof snippets>;
export interface Token {
  content: string;
  color?: string;
}

const usageLanguages = {
  react: "tsx",
  preact: "tsx",
  vue: "vue",
  lit: "tsx",
  vanilla: "javascript",
} as const;

export async function highlightCode(
  text: string,
  tab: CodeTab,
  framework: Framework,
  dark: boolean,
): Promise<Token[]> {
  const lang = tab === "data" ? "typescript" : tab === "svg" ? "xml" : usageLanguages[framework];
  const { highlight } = await import("./highlight");
  return highlight(text, lang, dark);
}
