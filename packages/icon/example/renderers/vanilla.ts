import $ from "jquery";
import { createElement, icons, HIcon, HMark } from "@yukino.js/icon/vanilla";
import { builtinIcons, githubIcon, frameworkIcons, palette } from "#/library";
import { frameworks, tabs, themed, type Playground, type State } from "#/playground";
import type { Entry } from "./index";
import template from "./vanilla.html?raw";

function graphic(entry: Entry, size: number, color?: string) {
  const data = entry.builtin ? icons[entry.builtin] : entry.data;
  return $(createElement(data, { size })).css("color", color ?? "");
}

export function mount(host: HTMLElement, model: Playground) {
  const page = $("<div>").attr("data-page", "vanilla").html(template).appendTo(host);
  const find = (selector: string) => page.find(selector);
  const form = find("#form")[0] as HTMLFormElement;
  const dialog = find("#dialog")[0] as HTMLDialogElement;

  find("#repo-icon").append(graphic(githubIcon, 20));
  find("#theme").on("click", model.toggleTheme);
  for (const key of frameworks) {
    const entry = frameworkIcons[key];
    find(`[data-framework="${key}"]`)
      .prepend(graphic(entry, 20, entry.color))
      .attr("aria-pressed", String(key === "vanilla"))
      .on("click", () => model.switchPage(key));
  }

  find("#register").on("click", model.open);
  find("#close").on("click", () => dialog.close());
  find("#upload").on("click", () => model.chooseFile(form));
  find("#sample").on("click", () => model.useSample(form));
  find("#file").on("change", (event) => model.upload(event.currentTarget as HTMLInputElement));
  find("#form").on("submit", (event) => {
    event.preventDefault();
    model.register(form);
  });
  find("#size").on("input", (event) =>
    model.resize((event.currentTarget as HTMLInputElement).valueAsNumber),
  );
  const swatches = palette.map((value) =>
    $("<button>")
      .on("click", () => model.recolor(value))
      .appendTo(find("#palette")),
  );
  const picker = $('<input type="color" aria-label="Custom color">').on("input", (event) =>
    model.recolor((event.currentTarget as HTMLInputElement).value),
  );
  const customColor = $("<label>").append(picker).appendTo(find("#palette"));
  find("#dots").on("click", model.toggleGrid);
  find("#download").on("click", model.download);
  find("#copy").on("click", model.copy);
  find("#reset").on("click", model.reset);
  for (const tab of tabs) find(`[data-tab="${tab}"]`).on("click", () => model.setTab(tab));

  const tiles = new Map<Entry, JQuery<HTMLElement>>();
  function gallery(entries: Entry[], group: string, dark: boolean) {
    find(group + "-count").text(entries.length);
    for (const entry of entries) {
      let button = tiles.get(entry);
      if (!button) {
        button = $("<button>")
          .attr("title", entry.name)
          .on("click", () => model.select(entry))
          .append(graphic(entry, 40), $("<span>").text(entry.name))
          .appendTo(find(group));
        tiles.set(entry, button);
      }
      button.find("svg").css("color", themed(entry.color, dark) ?? "");
    }
  }

  let previous: State | undefined;
  function render() {
    const state = model.snapshot();
    const { selected, dark, color, size, tab, tokens } = state;
    if (previous?.dark !== dark) {
      find("#brand")
        .empty()
        .append(createElement(dark ? HMark : HIcon, { size: 36 }));
      find("#theme").attr("aria-pressed", String(dark));
      gallery(builtinIcons, "#builtin", dark);
    }
    if (previous?.custom !== state.custom || previous.dark !== dark)
      gallery(state.custom, "#custom", dark);
    if (previous?.selected !== selected) {
      for (const [entry, button] of tiles) button.attr("aria-pressed", String(entry === selected));
      find("#name").text(selected.name);
      find("#kind").text(selected.builtin ? "Built-in" : "Custom");
      find("#stage")
        .attr("aria-label", selected.name + " · vanilla")
        .empty()
        .append(graphic(selected, size));
      find("#data-tab").prop("hidden", !!selected.builtin);
    }
    find("#dots").attr("aria-pressed", String(state.grid));
    find("#stage")
      .toggleClass("dotted", state.grid)
      .find("svg")
      .attr({ width: size, height: size })
      .css("color", themed(color, dark) ?? "");
    find("#size")
      .val(size)
      .css("--progress", ((size - 16) / 224) * 100 + "%");
    find("#pixels").text(size + " px");
    find("#fixed").prop("hidden", !!color);
    find("#palette").prop("hidden", !color);
    swatches.forEach((button, i) => {
      const value = palette[i]!;
      const hex = themed(value, dark)!;
      button
        .css("--swatch", hex)
        .attr({ "aria-label": hex, "aria-pressed": String(value === color) });
    });
    picker.val(themed(color, dark) ?? "#000000");
    customColor.attr("aria-pressed", String(!palette.includes(color ?? "")));
    find("#copy span").text(state.copyLabel);
    find("#error").text(state.error);
    for (const key of tabs) find(`[data-tab="${key}"]`).attr("aria-pressed", String(tab === key));
    if (previous?.tokens !== tokens) {
      const code = find("#code").empty();
      for (const token of tokens)
        code.append(
          $("<span>")
            .css("color", token.color ?? "")
            .text(token.content),
        );
    }
    previous = state;
  }
  render();
  const unsubscribe = model.subscribe(render);
  return () => {
    unsubscribe();
    page.remove();
  };
}
