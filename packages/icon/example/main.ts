import "./style.css";
import { createElement, HIcon, HMark, toSvg } from "@yukino.js/icon";
import {
  builtinIcons,
  customIcons,
  customIcon,
  palette,
  sample,
  frameworkIcons,
  githubIcon,
  neutral,
} from "./library";
import { renderers, type Entry, type Framework, type Preview } from "./renderers";
import { componentName, maxBytes } from "./svg";
import { showCode, snippets } from "./code";

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const size = get<HTMLInputElement>("size");
const stage = get("stage");
const frameworks = document.querySelectorAll<HTMLButtonElement>("[data-framework]");
const tabs = document.querySelectorAll<HTMLButtonElement>("[data-tab]");
const tiles = new Map<Entry, HTMLButtonElement>();
const colors = new Map<string, HTMLButtonElement>();
const picker = document.createElement("input");
let selected = githubIcon;
let color = selected.color;
let framework: Framework = "react";
let tab: keyof ReturnType<typeof snippets> = "usage";
let preview: Preview | undefined;
let generation = 0;

function themed(value?: string) {
  return value === neutral && document.documentElement.classList.contains("dark")
    ? "#f0f0fa"
    : value;
}

function example() {
  return snippets(selected, framework, size.valueAsNumber, themed(color));
}

function update() {
  preview?.update(size.valueAsNumber, themed(color));
  get("pixels").textContent = size.value + " px";
  size.style.setProperty(
    "--progress",
    `${((size.valueAsNumber - +size.min) / (+size.max - +size.min)) * 100}%`,
  );
  get("palette").hidden = !color;
  get("fixed").hidden = !!color;
  if (color) {
    picker.value = themed(color)!;
    for (const [key, button] of colors) button.setAttribute("aria-pressed", String(key === color));
    picker.parentElement!.setAttribute("aria-pressed", String(!colors.has(color)));
  }
  for (const button of tabs)
    button.setAttribute("aria-pressed", String(button.dataset.tab === tab));
  void showCode(get("code"), example()[tab], tab, framework).catch(console.error);
}

async function mountPreview() {
  const current = ++generation;
  for (const button of frameworks)
    button.setAttribute("aria-pressed", String(button.dataset.framework === framework));
  preview?.unmount();
  preview = undefined;
  const host = document.createElement("div");
  stage.replaceChildren(host);
  stage.setAttribute("aria-label", `${selected.name} · ${framework}`);
  update();
  try {
    const { mount } = await renderers[framework]();
    if (current !== generation) return;
    preview = mount(host, selected);
    preview.update(size.valueAsNumber, themed(color));
  } catch (error) {
    host.textContent = "Could not render the icon. Refresh and try again.";
    console.error(error);
  }
}

function select(entry: Entry) {
  selected = entry;
  color = entry.color;
  get("name").textContent = entry.name;
  get("kind").textContent = entry.builtin ? "Built-in" : "Custom";
  get("data-tab").hidden = !!entry.builtin;
  if (entry.builtin && tab === "data") tab = "usage";
  for (const [item, button] of tiles) button.setAttribute("aria-pressed", String(item === entry));
  void mountPreview();
}

function addTile(entry: Entry) {
  const button = document.createElement("button");
  const svg = createElement(entry.data, { size: 40 });
  if (entry.color) svg.style.color = themed(entry.color)!;
  const label = document.createElement("span");
  label.textContent = entry.name;
  button.title = entry.name;
  button.append(svg, label);
  button.onclick = () => select(entry);
  const group = entry.builtin ? "builtin" : "custom";
  get(group).append(button);
  get(group + "-count").textContent = String(get(group).childElementCount);
  tiles.set(entry, button);
}

for (const button of frameworks) {
  const key = button.dataset.framework as Framework;
  const entry = frameworkIcons[key];
  const svg = createElement(entry.data, { size: 20 });
  svg.style.color = entry.color!;
  button.prepend(svg);
  button.onclick = () => {
    framework = key;
    void mountPreview();
  };
}
for (const button of tabs) {
  button.onclick = () => {
    tab = button.dataset.tab as typeof tab;
    update();
    get("code").parentElement!.scrollTo(0, 0);
  };
}

for (const value of palette) {
  const swatch = document.createElement("button");
  swatch.style.setProperty("--swatch", value);
  swatch.setAttribute("aria-label", value);
  swatch.onclick = () => {
    color = value;
    update();
  };
  colors.set(value, swatch);
  get("palette").append(swatch);
}
picker.type = "color";
picker.setAttribute("aria-label", "Custom color");
picker.oninput = () => {
  color = picker.value;
  update();
};
const label = document.createElement("label");
label.append(picker);
get("palette").append(label);
size.oninput = update;
get("reset").onclick = () => {
  size.value = size.defaultValue;
  color = selected.color;
  update();
};
function renderBrand(dark: boolean) {
  const brand = dark ? HMark : HIcon;
  get("brand").replaceChildren(createElement(brand, { size: 36 }));
  get<HTMLLinkElement>("favicon").href =
    "data:image/svg+xml," + encodeURIComponent(toSvg(brand, { size: 64 }));
}

get("theme").onclick = () => {
  const dark = document.documentElement.classList.toggle("dark");
  get("theme").setAttribute("aria-pressed", String(dark));
  renderBrand(dark);
  for (const [entry, button] of tiles) {
    if (entry.color) button.querySelector("svg")!.style.color = themed(entry.color)!;
  }
  for (const [value, button] of colors) {
    button.style.setProperty("--swatch", themed(value)!);
    button.setAttribute("aria-label", themed(value)!);
  }
  update();
};
get("dots").onclick = () => {
  get("dots").setAttribute("aria-pressed", String(stage.classList.toggle("dotted")));
};
get("download").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([example().svg], { type: "image/svg+xml" }));
  link.download = selected.data.name + ".svg";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
let copyTimer: number;
get("copy").onclick = async () => {
  const status = get("copy").querySelector("span")!;
  try {
    await navigator.clipboard.writeText(get("code").textContent);
    status.textContent = "Copied";
  } catch {
    window.getSelection()?.selectAllChildren(get("code"));
    status.textContent = "Copy manually";
  }
  clearTimeout(copyTimer);
  copyTimer = window.setTimeout(() => (status.textContent = "Copy"), 1600);
};

const dialog = get<HTMLDialogElement>("dialog");
const form = get<HTMLFormElement>("form");
const name = get<HTMLInputElement>("icon-name");
const source = get<HTMLTextAreaElement>("source");
const file = get<HTMLInputElement>("file");
const error = get("error");

get("register").onclick = () => {
  error.textContent = "";
  dialog.showModal();
};
get("close").onclick = () => dialog.close();
get("sample").onclick = () => {
  name.value ||= "MyGitHub";
  source.value = sample;
  error.textContent = "";
};
get("upload").onclick = () => file.click();
file.onchange = async () => {
  const svg = file.files?.[0];
  if (!svg) return;
  file.value = "";
  error.textContent = "";
  if (svg.size > maxBytes) {
    error.textContent = "SVG files must be 64 KB or smaller.";
    return;
  }
  try {
    source.value = await svg.text();
    name.value ||= svg.name.replace(/\.svg$/i, "").replace(/[ _]+/g, "-");
  } catch {
    error.textContent = "Could not read the SVG file.";
  }
};
form.onsubmit = (event) => {
  event.preventDefault();
  try {
    if (!name.value.trim()) throw new Error("Enter an icon name.");
    if (!source.value.trim()) throw new Error("Paste SVG code or upload a file.");
    const id = componentName(name.value.trim());
    if (Array.from(tiles.keys()).some((entry) => entry.name.toLowerCase() === id.toLowerCase()))
      throw new Error("This name is already registered. Choose another name.");
    const entry = customIcon(id, source.value);
    addTile(entry);
    tab = "usage";
    select(entry);
    form.reset();
    dialog.close();
    get("preview").scrollIntoView({ block: "nearest" });
  } catch (reason) {
    error.textContent = (reason as Error).message;
  }
};

renderBrand(false);
get("repo-icon").append(createElement(githubIcon.data, { size: 20 }));
[...builtinIcons, ...customIcons].forEach(addTile);
select(selected);
