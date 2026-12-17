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
  xml: () => import("shiki/langs/xml.mjs"),
};

export async function highlight(value: string, lang: keyof typeof grammars, dark: boolean) {
  if (!highlighter.getLoadedLanguages().includes(lang)) {
    await highlighter.loadLanguage(grammars[lang]());
  }
  const theme = dark ? "catppuccin-mocha" : "catppuccin-latte";
  const { tokens } = highlighter.codeToTokens(value, { lang, theme });
  const fragment = document.createDocumentFragment();
  for (const [index, line] of tokens.entries()) {
    if (index) fragment.append("\n");
    for (const { content, color } of line) {
      const span = document.createElement("span");
      span.textContent = content;
      if (color) span.style.color = color;
      fragment.append(span);
    }
  }
  return fragment;
}
