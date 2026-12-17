// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { componentName, builtinIcons, customIcon, customIcons, sample } from "./library";
import { renderers } from "./renderers";
import { snippets, highlightCode } from "./code";
import { createPlayground } from "./playground";

test("normalizes component names for generated snippets", () => {
  expect(componentName("my-gitHub")).toBe("MyGitHub");
  expect(() => componentName("42.svg")).toThrow();
});

test.each(Object.entries(renderers))(
  "%s owns and unmounts the header, gallery, preview, code and registration form",
  async (framework, load) => {
    const host = document.createElement("div");
    const { mount } = await load();
    const switchPage = vi.fn();
    const model = createPlayground(switchPage);
    model.setFramework(framework as keyof typeof renderers);
    const unmount = mount(host, model);
    try {
      await vi.waitFor(() => expect(host.querySelector("#stage svg")).toBeTruthy());
      expect(host.querySelector("[data-page]")?.getAttribute("data-page")).toBe(framework);
      expect(host.querySelectorAll("header svg")).toHaveLength(3);
      expect(host.querySelectorAll("#custom button svg")).toHaveLength(6);
      expect(host.querySelectorAll("#builtin button svg")).toHaveLength(builtinIcons.length);
      expect(host.querySelector("#dialog form")).toBeTruthy();
      expect(host.querySelector("#code")?.textContent).toContain("github.svg?raw");
      const click = (selector: string) => host.querySelector<HTMLButtonElement>(selector)!.click();
      click("[data-framework=vue]");
      expect(switchPage).toHaveBeenCalledWith("vue");
      click("#builtin button");
      await vi.waitFor(() => expect(host.querySelector("#name")?.textContent).toBe("HIcon"));
      expect(host.querySelector("#code")?.textContent).not.toContain("?raw");
      click("#sample");
      const form = host.querySelector("form")!;
      Object.defineProperty(form.closest("dialog"), "close", { value: vi.fn() });
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await vi.waitFor(() => expect(host.querySelector("#name")?.textContent).toBe("MyGitHub"));
      expect(host.querySelectorAll("#custom button")).toHaveLength(7);
      const size = host.querySelector<HTMLInputElement>("#size")!;
      size.value = "72";
      size.dispatchEvent(new Event("input", { bubbles: true }));
      await vi.waitFor(() =>
        expect(host.querySelector("#stage svg")?.getAttribute("width")).toBe("72"),
      );
      click("#palette button");
      await vi.waitFor(() =>
        expect(host.querySelector<SVGElement>("#stage svg")?.style.color).toBe("rgb(116, 84, 237)"),
      );
    } finally {
      unmount();
    }
    expect(host.querySelector("header, main, dialog, svg")).toBeNull();
  },
);

test("exports currentColor and registration data with each example", () => {
  const entry = customIcon("GitHubIcon", sample);
  const react = snippets(entry, "react", 80, "#123456");
  for (const framework of Object.keys(renderers) as (keyof typeof renderers)[]) {
    const { usage } = snippets(entry, framework, 80);
    expect(usage).toContain('import source from "./github.svg?raw"');
    expect(usage).toContain('const GitHubIcon = createIcon("GitHubIcon", source)');
    expect(snippets(builtinIcons[0]!, framework, 80).usage).not.toContain("?raw");
  }
  expect(react.svg).toContain('color="#123456"');
  expect(react.data).toContain('"nodes"');
  const vue = snippets(entry, "vue", 80, "#123456");
  expect(vue.usage).toContain('<script setup lang="ts">');
  expect(vue.usage).toContain('<GitHubIcon :size="80" style="color: #123456" />');
  expect(snippets(builtinIcons[0]!, "vue", 48).usage).toContain('<HIcon :size="48" />');
  expect(snippets(entry, "vanilla", 80).usage).toContain('import $ from "jquery"');
});

test("ships six custom SVG examples", () => {
  expect(customIcons.map(({ name }) => name)).toEqual([
    "GitHubIcon",
    "ReactIcon",
    "PreactIcon",
    "VueIcon",
    "LitIcon",
    "VanillaIcon",
  ]);
});

test("Shiki keeps source text intact across tabs and color themes", async () => {
  const entry = customIcon("GitHubIcon", sample);
  for (const framework of ["react", "vue", "vanilla"] as const) {
    const example = snippets(entry, framework, 48);
    for (const tab of ["usage", "data", "svg"] as const) {
      const tokens = await highlightCode(example[tab], tab, framework, false);
      expect(tokens.map((t) => t.content).join("")).toBe(example[tab]);
      expect(tokens.filter((token) => token.color).length).toBeGreaterThan(1);
    }
    const dark = await highlightCode(example.svg, "svg", framework, true);
    const light = await highlightCode(example.svg, "svg", framework, false);
    expect(dark[0]?.color).not.toBe(light[0]?.color);
  }
});
