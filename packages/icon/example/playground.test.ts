// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { componentName, parseSvg } from "./svg";
import { builtinIcons, customIcon, customIcons, sample } from "./library";
import { renderers } from "./renderers";
import { snippets, showCode } from "./code";

test("normalizes a name and preserves nested geometry", () => {
  expect(componentName("my-gitHub")).toBe("MyGitHub");
  expect(() => componentName("42.svg")).toThrow();
  const icon = parseSvg(
    "Nested",
    '<svg viewBox="-8 -8 16 16"><g fill="none"><circle r="7"/></g></svg>',
  );
  expect(icon.attributes?.viewBox).toBe("-8 -8 16 16");
  expect(icon.nodes).toEqual([["g", { fill: "none" }, [["circle", { r: "7" }]]]]);
});

test.each([
  "<svg/>",
  "<svg><g></svg>",
  "<svg><script>alert(1)</script></svg>",
  '<svg><path onload="alert(1)"/></svg>',
  '<svg><path fill="url(https://example.com)"/></svg>',
  '<svg viewBox="0 0 0 1"><path/></svg>',
  "<!DOCTYPE svg><svg><path/></svg>",
])("rejects invalid or unsupported input %s", (source) => {
  expect(() => parseSvg("Invalid", source)).toThrow();
});

test.each(Object.entries(renderers))(
  "%s mounts built-ins, all six examples and a registered SVG",
  async (_, load) => {
    const host = document.createElement("div");
    const { mount } = await load();
    for (const entry of [...builtinIcons, ...customIcons, customIcon("MyGitHub", sample)]) {
      const preview = mount(host, entry);
      try {
        preview.update(48, entry.color);
        await vi.waitFor(() => expect(host.querySelector("svg > *")).toBeTruthy());
        const svg = host.querySelector("svg")!;
        expect(svg.getAttribute("width")).toBe("48");
        expect(svg.getAttribute("viewBox")).toBe(entry.data.attributes?.viewBox);
        preview.update(72, "#123456");
        await vi.waitFor(() => expect(svg.getAttribute("width")).toBe("72"));
        expect(svg.style.color).toBe("rgb(18, 52, 86)");
      } finally {
        preview.unmount();
      }
      expect(host.querySelector("svg")).toBeNull();
    }
  },
);

test("exports currentColor and registration data with each example", () => {
  const entry = customIcon("GitHubIcon", sample);
  const react = snippets(entry, "react", 80, "#123456");
  expect(react.usage).toContain("const GitHubIcon = createIcon(data)");
  expect(react.svg).toContain('color="#123456"');
  expect(react.data).toContain('"nodes"');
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
  const code = document.createElement("code");
  const entry = customIcon("GitHubIcon", sample);
  for (const framework of ["react", "vanilla"] as const) {
    const example = snippets(entry, framework, 48);
    for (const tab of ["usage", "data", "svg"] as const) {
      await showCode(code, example[tab], tab, framework);
      expect(code.textContent).toBe(example[tab]);
      expect(code.querySelectorAll("span[style]").length).toBeGreaterThan(1);
      expect(code.querySelector("svg")).toBeNull();
    }
  }
  const color = code.querySelector("span")!.style.color;
  document.documentElement.classList.add("dark");
  try {
    await showCode(code, code.textContent, "svg", "vanilla");
    expect(code.querySelector("span")!.style.color).not.toBe(color);
  } finally {
    document.documentElement.classList.remove("dark");
  }
});
