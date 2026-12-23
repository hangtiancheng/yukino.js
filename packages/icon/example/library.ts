import { defineIcon, icons } from "@yukino.js/icon";
import github from "./icons/github.svg?raw";
import react from "./icons/react.svg?raw";
import preact from "./icons/preact.svg?raw";
import vue from "./icons/vue.svg?raw";
import lit from "./icons/lit.svg?raw";
import vanilla from "./icons/vanilla.svg?raw";
import type { Entry, Framework } from "./renderers";

export const neutral = "#242838";
export const palette = ["#7454ed", "#3086f5", "#12b893", "#ff9940", "#f35d89", neutral];

export const builtinIcons = (Object.keys(icons) as (keyof typeof icons)[]).map(
  (builtin): Entry => ({
    name: builtin,
    filename: icons[builtin].name + ".svg",
    builtin,
    data: icons[builtin],
  }),
);

export function customIcon(name: string, svg: string, color = palette[0]): Entry {
  const data = defineIcon(name, svg);
  const filename = name.replace(/Icon$/, "").toLowerCase() || "icon";
  return {
    name,
    filename: filename + ".svg",
    data,
    color: /currentColor/i.test(JSON.stringify(data)) ? color : undefined,
  };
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

export function componentName(value: string) {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/i.test(value) || value.length > 40)
    throw new Error("Start with a letter and use up to 40 letters, numbers or hyphens.");
  return value
    .split("-")
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join("");
}

// Preserve component identity while the user drags sliders or changes the theme.
export function iconLookup<T>(
  builtins: Record<keyof typeof icons, T>,
  create: (data: Entry["data"], name: string) => T,
) {
  const cache = new WeakMap<Entry, T>();
  return (entry: Entry): T => {
    if (entry.builtin) return builtins[entry.builtin];
    let icon = cache.get(entry);
    if (!icon) {
      icon = create(entry.data, entry.name);
      cache.set(entry, icon);
    }
    return icon;
  };
}
