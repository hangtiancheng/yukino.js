// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { componentName, builtinIcons, customIcon, customIcons, sample } from "./library";
import { renderers } from "./renderers";
import { snippets, highlightCode } from "./code";
import { createPlayground } from "./playground";
import { mount } from "./app";

const waitForRenderer = (check: () => void) => vi.waitFor(check, { timeout: 10_000 });

test("normalizes component names for generated snippets", () => {
  expect(componentName("my-gitHub")).toBe("MyGitHub");
  expect(() => componentName("42.svg")).toThrow();
});

test(
  "one Lit page keeps its controls and custom icons across all five runtimes",
  { timeout: 60_000 },
  async () => {
    const host = document.createElement("div");
    const unmount = mount(host);
    const click = (selector: string) => host.querySelector<HTMLButtonElement>(selector)!.click();
    const stage = () => host.querySelector<SVGElement>("#stage svg");
    const header = host.querySelector("header");
    const form = host.querySelector("form")!;
    try {
      await waitForRenderer(() => expect(stage()).toBeTruthy());
      expect(host.querySelectorAll("header svg")).toHaveLength(3);
      expect(host.querySelectorAll("#custom button svg")).toHaveLength(6);
      expect(host.querySelectorAll("#builtin button svg")).toHaveLength(builtinIcons.length);
      expect(host.querySelector("#code")?.textContent).toContain("github.svg?raw");
      click("#builtin button");
      expect(host.querySelector("#name")?.textContent).toBe("HIcon");
      expect(host.querySelector("#code")?.textContent).not.toContain("?raw");
      click("#sample");
      Object.defineProperty(form.closest("dialog"), "close", { value: vi.fn() });
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      expect(host.querySelector("#name")?.textContent).toBe("MyGitHub");
      expect(host.querySelectorAll("#custom button")).toHaveLength(7);
      const size = host.querySelector<HTMLInputElement>("#size")!;
      size.value = "72";
      size.dispatchEvent(new Event("input", { bubbles: true }));
      click("#palette button");
      click("#dots");
      let previous: Element | null = null;
      for (const framework of ["react", "preact", "vue", "lit", "vanilla", "react"]) {
        click("[data-framework=" + framework + "]");
        await waitForRenderer(() => {
          expect(host.querySelector("#stage [data-renderer=" + framework + "] svg")).toBeTruthy();
          expect(stage()?.getAttribute("width")).toBe("72");
          expect(stage()?.style.color).toBe("rgb(116, 84, 237)");
        });
        expect(previous?.querySelector("svg")).toBeFalsy();
        previous = stage()!.parentElement;
        expect(stage()?.namespaceURI).toBe("http://www.w3.org/2000/svg");
        expect(host.querySelector("header")).toBe(header);
        expect(host.querySelector("form")).toBe(form);
        expect(host.querySelector("#stage")?.classList.contains("dotted")).toBe(false);
        expect(host.querySelector("#code")?.textContent).toContain("@yukino.js/icon/" + framework);
        expect(host.querySelector("#code")?.textContent).toContain("MyGitHub");
        click("#builtin button");
        await waitForRenderer(() =>
          expect(stage()?.classList.contains("yukino-h-icon")).toBe(true),
        );
        click("#custom button:last-child");
        await waitForRenderer(() =>
          expect(stage()?.classList.contains("yukino-my-git-hub")).toBe(true),
        );
      }
    } finally {
      unmount();
    }
    expect(host.querySelector("header, main, dialog, svg")).toBeNull();
  },
);

test(
  "late framework imports cannot mount after another choice or unmount",
  { timeout: 15_000 },
  async () => {
    const host = document.createElement("div");
    const pending = Promise.withResolvers<Awaited<ReturnType<typeof renderers.react>>>();
    const late = vi.fn();
    const unmount = mount(host, { ...renderers, react: () => pending.promise });
    host.querySelector<HTMLButtonElement>("[data-framework=vue]")!.click();
    await waitForRenderer(() => expect(host.querySelector("[data-renderer=vue] svg")).toBeTruthy());
    pending.resolve({ mount: late });
    await pending.promise;
    expect(late).not.toHaveBeenCalled();
    host.querySelector<HTMLButtonElement>("[data-framework=react]")!.click();
    unmount();
    await pending.promise;
    expect(late).not.toHaveBeenCalled();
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
  expect(snippets(entry, "vanilla", 80).usage).toContain("replaceChildren(svg)");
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

test("a failed import keeps the active preview and can be retried", async () => {
  const host = document.createElement("div");
  const failure = new Error("offline");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const vue = vi.fn(renderers.vue).mockRejectedValueOnce(failure);
  const unmount = mount(host, { ...renderers, vue });
  try {
    await waitForRenderer(() =>
      expect(host.querySelector("[data-renderer=react] svg")).toBeTruthy(),
    );
    const current = host.querySelector("#stage svg");
    const button = host.querySelector<HTMLButtonElement>("[data-framework=vue]")!;
    button.click();
    await waitForRenderer(() => expect(log).toHaveBeenCalledWith(failure));
    expect(host.querySelector("#stage svg")).toBe(current);
    expect(host.querySelector("#preview [role=alert]")?.textContent).toContain("Vue");
    button.click();
    await waitForRenderer(() => expect(host.querySelector("[data-renderer=vue] svg")).toBeTruthy());
    expect(host.querySelector("#preview [role=alert]")).toBeNull();
  } finally {
    unmount();
    log.mockRestore();
  }
});

test("a late SVG upload cannot replace the selected example", async () => {
  const model = createPlayground(document.createElement("div"), () => {});
  const form = document.createElement("form");
  form.innerHTML =
    '<input id="icon-name"><textarea id="source"></textarea><input type="file" id="file">';
  const input = form.querySelector<HTMLInputElement>("#file")!;
  const pending = Promise.withResolvers<string>();
  Object.defineProperty(input, "files", {
    value: [{ name: "late.svg", size: 10, text: () => pending.promise }],
  });
  const upload = model.upload(input);
  model.useSample(form);
  pending.resolve("<svg/>");
  await upload;
  expect(form.querySelector("textarea")!.value).toBe(sample);
  model.dispose();
});
