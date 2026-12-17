import { icons } from "@yukino.js/icon";
import github from "./icons/github.svg?raw";
import react from "./icons/react.svg?raw";
import preact from "./icons/preact.svg?raw";
import vue from "./icons/vue.svg?raw";
import lit from "./icons/lit.svg?raw";
import vanilla from "./icons/vanilla.svg?raw";
import type { Entry, Framework } from "./renderers";
import { parseSvg } from "./svg";

export const neutral = "#242838";
export const palette = ["#7454ed", "#3086f5", "#12b893", "#ff9940", "#f35d89", neutral];

export const builtinIcons = (Object.keys(icons) as (keyof typeof icons)[]).map(
  (builtin): Entry => ({ name: builtin, builtin, data: icons[builtin] }),
);

export function customIcon(name: string, svg: string, color = palette[0]): Entry {
  const data = parseSvg(name, svg);
  return { name, data, color: /currentColor/i.test(JSON.stringify(data)) ? color : undefined };
}

export const frameworkIcons = {
  react: customIcon("ReactIcon", react, "#02afda"),
  preact: customIcon("PreactIcon", preact, "#7043bf"),
  vue: customIcon("VueIcon", vue, "#41b883"),
  lit: customIcon("LitIcon", lit, "#00c9ff"),
  vanilla: customIcon("VanillaIcon", vanilla, "#f6d932"),
} satisfies Record<Framework, Entry>;

export const githubIcon = customIcon("GitHubIcon", github, neutral);
export const customIcons = [githubIcon, ...Object.values(frameworkIcons)];
export const sample = github;
