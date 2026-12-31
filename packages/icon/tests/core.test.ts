import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
import { renderToString } from "vue/server-renderer";
import { h } from "vue";
import { icons, buildIconNode, defineIcon, toSvg, type IconData } from "@yukino.js/icon";
import { icons as raw } from "@yukino.js/icon/static";
import HIcon from "@yukino.js/icon/vue/icons/h-icon";
import { iconNames } from "@yukino.js/icon/react/dynamicIconImports";

const symbol: IconData = {
  name: "test",
  aliases: ["alias"],
  nodes: [["g", {}, [["path", { d: "M0 0" }]]]],
};
const require = createRequire(import.meta.url);
test("escaped strings and recursive, immutable SVG options", () => {
  const svg = toSvg(symbol, {
    className: "a a",
    nonScalingStroke: true,
    attributes: { "aria-label": 'a"<&>', id: "ok" },
  });
  expect(svg).toContain('aria-label="a&quot;&lt;&amp;&gt;"');
  expect(svg).not.toContain("aria-hidden");
  expect(svg).toContain('class="yukino yukino-test yukino-alias a"');
  expect(svg).toContain('<path vector-effect="non-scaling-stroke" d="M0 0">');
  expect(toSvg(symbol)).not.toContain("vector-effect");
  expect(() => toSvg(symbol, { attributes: { "bad name": "value" } })).toThrow("Invalid XML name");
});
test("numeric and CSS lengths", () => {
  const width = (size: number | string) =>
    buildIconNode(symbol, { absoluteStrokeWidth: true, size })[1]["stroke-width"];
  expect(width(48)).toBe(1);
  expect(width("1em")).toBe(2);
  expect(width(0)).toBe(2);
});
test("all static strings match source files and CJS resolves per-icon exports", async () => {
  expect(Object.keys(raw)).toEqual(Object.keys(icons));
  for (const [key, data] of Object.entries(icons)) {
    const file = require.resolve("@yukino.js/icon/icons/" + data.name + ".svg");
    const svg = readFileSync(file, "utf8");
    expect(raw[key as keyof typeof raw]).toBe(svg);
    expect(defineIcon(data.name!, svg)).toEqual(data);
    expect(require("@yukino.js/icon/icons/" + data.name).default).toEqual(data);
  }
  const dynamic = require("@yukino.js/icon/react/dynamic");
  expect(dynamic.iconNames).toEqual(iconNames);
  expect((await dynamic.loadIcon("h-icon")).default).toBe(require("@yukino.js/icon/react").HIcon);
});
test("Vue also renders without a DOM", async () => {
  expect(await renderToString(h(HIcon, { title: "H" }))).toContain("<title>H</title>");
  const markup = await renderToString(
    h(HIcon, { size: 40, "non-scaling-stroke": "", "aria-label": "H" }),
  );
  expect(markup).toContain('width="40"');
  expect(markup).toContain('vector-effect="non-scaling-stroke"');
  expect(markup).not.toContain("aria-hidden");
});

test("data-level classes and accessibility attributes survive caller overrides", () => {
  const icon = { ...symbol, attributes: { class: "source", "aria-label": "My icon" } };
  const [, attrs] = buildIconNode(icon, {
    className: "source local",
    attributes: { class: "extra" },
    includeDefaultClasses: false,
  });
  expect(attrs.class).toBe("source local extra");
  expect(attrs["aria-hidden"]).toBeUndefined();
  expect(toSvg(symbol, { attributes: { "aria-hidden": false } })).toContain('aria-hidden="false"');
});

test("stroke scaling follows the final viewBox and width and skips relative CSS lengths", () => {
  const attrs = { viewBox: "-2,-2,32,32", width: "64px", "stroke-width": 6 };
  const stroke = (width: string) =>
    buildIconNode(symbol, { absoluteStrokeWidth: true, attributes: { ...attrs, width } })[1][
      "stroke-width"
    ];
  expect(stroke("64px")).toBe(3);
  expect(stroke("100%")).toBe(6);
});

test("vanilla serialization escapes the accessible title and omits reconciliation keys", () => {
  const icon: IconData = { nodes: [["circle", { key: "dot", r: 1 }]] };
  const svg = toSvg(icon, { title: "A & <B>" });
  expect(svg).toContain('<title>A &amp; &lt;B&gt;</title><circle r="1">');
  expect(svg).not.toContain("aria-hidden");
  expect(svg).not.toContain("key=");
});

test("Vue handles kebab-case controls and omits absent labels when rendering on the server", async () => {
  const markup = await renderToString(
    h(HIcon, {
      "aria-hidden": undefined,
      "include-default-classes": false,
      "absolute-stroke-width": "",
      "stroke-width": 3,
      class: ["demo", { active: true }],
      size: 128,
    }),
  );
  expect(markup).toContain('stroke-width="6"');
  expect(markup).toContain('aria-hidden="true"');
  expect(markup).toContain('class="demo active"');
});
