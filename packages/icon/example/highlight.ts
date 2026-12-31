import type { Token } from "./code";
import { createHighlighterCoreSync } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import latte from "shiki/themes/catppuccin-latte.mjs";
import mocha from "shiki/themes/catppuccin-mocha.mjs";

const highlighter = createHighlighterCoreSync({
  themes: [latte, mocha],
  langs: [],
  engine: createJavaScriptRegexEngine(),
});

const grammars = {
  javascript: () => import("shiki/langs/javascript.mjs"),
  typescript: () => import("shiki/langs/typescript.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  vue: () => import("shiki/langs/vue.mjs"),
  xml: () => import("shiki/langs/xml.mjs"),
};

export async function highlight(value: string, lang: keyof typeof grammars, dark: boolean) {
  if (!highlighter.getLoadedLanguages().includes(lang)) {
    await highlighter.loadLanguage(grammars[lang]());
  }
  const theme = dark ? "catppuccin-mocha" : "catppuccin-latte";
  const { tokens } = highlighter.codeToTokens(value, { lang, theme });
  const result: Token[] = [];
  for (const [index, line] of tokens.entries()) {
    if (index) result.push({ content: "\n" });
    for (const { content, color } of line) result.push({ content, color });
  }
  return result;
}
