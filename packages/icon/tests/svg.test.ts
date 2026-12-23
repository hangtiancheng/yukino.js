import { createRequire } from "node:module";
import { createElement as hReact } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { h } from "vue";
import { renderToString } from "vue/server-renderer";
import { expect, test, vi } from "vitest";
import { XMLParser } from "fast-xml-parser";
import { defineIcon, toSvg } from "@yukino.js/icon";
import { createIcon } from "@yukino.js/icon/vanilla";
import { createIcon as reactIcon } from "@yukino.js/icon/react";
import { createIcon as vueIcon } from "@yukino.js/icon/vue";

const source = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8, -4, 16, 8" aria-labelledby="label">
  <title id="label">Discard this</title>
  <desc>Geometry</desc>
  <g fill="none" stroke="currentColor">
    <path d="M0 0h1"/><circle r="2"/><path d="M0 1h1"/>
  </g>
</svg>`;

test("parses ordered SVG data in Node without DOM globals", () => {
  const icon = defineIcon("MyGitHub", source);
  expect(icon).toMatchObject({
    name: "my-git-hub",
    width: 16,
    height: 8,
    attributes: { viewBox: "-8 -4 16 8" },
    nodes: [
      [
        "g",
        { fill: "none", stroke: "currentColor" },
        [
          ["path", { d: "M0 0h1" }],
          ["circle", { r: "2" }],
          ["path", { d: "M0 1h1" }],
        ],
      ],
    ],
  });
  expect(toSvg(icon)).not.toMatch(/label|title|desc/);
  expect(toSvg(icon, { size: 32, absoluteStrokeWidth: true })).toContain('stroke-width="0.5"');
  expect(createIcon("MyGitHub", source)).toEqual(icon);
  expect(createIcon(icon)).toBe(icon);
  const require = createRequire(import.meta.url);
  expect(require("@yukino.js/icon").defineIcon("MyGitHub", source)).toEqual(icon);
});

test("parses only at definition and preserves the existing data overload", async () => {
  const parse = vi.spyOn(XMLParser.prototype, "parse");
  try {
    const Logo = reactIcon("Logo", source);
    const VueLogo = vueIcon("Logo", source);
    expect(Logo.displayName).toBe("Logo");
    expect(VueLogo.displayName).toBe("Logo");
    expect(parse).toHaveBeenCalledTimes(2);
    for (const size of [10, 24]) {
      for (const html of [
        renderToStaticMarkup(hReact(Logo, { size })),
        await renderToString(h(VueLogo, { size })),
      ]) {
        expect(html).toContain(`width="${size}"`);
        expect(html).toContain('viewBox="-8 -4 16 8"');
        expect(html).toContain('<circle r="2"');
      }
    }
    const copy = reactIcon(createIcon("Another", source), "Alias");
    expect(copy.displayName).toBe("Alias");
    expect(parse).toHaveBeenCalledTimes(3);
  } finally {
    parse.mockRestore();
  }
});

test("falls back to SVG dimensions or 24 units and supports round trips", () => {
  const icon = defineIcon("test", '<svg width="40px" height="20"><path d="M1 2"/></svg>');
  expect(icon.attributes?.viewBox).toBe("0 0 40 20");
  expect(defineIcon("test", toSvg(icon))).toEqual(icon);
  expect(defineIcon("test", "<svg><path/></svg>").attributes?.viewBox).toBe("0 0 24 24");
});

test.each([
  "<svg/>",
  "<svg><g/></svg>",
  "<svg><g></svg>",
  "<svg><g/></svg><svg/>",
  "<svg><script>alert(1)</script></svg>",
  '<svg onload="alert(1)"><path/></svg>',
  '<svg><g><path onclick="alert(1)"/></g></svg>',
  '<svg><path fill="url(https://example.com)"/></svg>',
  '<svg><use href="#other"/></svg>',
  '<svg><path style="fill:red"/></svg>',
  '<svg viewBox="0 0 0 1"><path/></svg>',
  '<svg viewBox="0 0 1e999 1"><path/></svg>',
  "<!DOCTYPE svg><svg><path/></svg>",
  '<?xml-stylesheet href="example.css"?><svg><path/></svg>',
  '<svg><path d="M0 1" d="M0 2"/></svg>',
])("rejects malformed or unsupported SVG %s", (source) => {
  expect(() => defineIcon("Invalid", source)).toThrow();
});

test("bounds file size, node count and depth", () => {
  expect(() => defineIcon("Test", "猫".repeat(22000))).toThrow("64 KB");
  expect(() => defineIcon("Test", "<svg>" + "<path/>".repeat(513) + "</svg>")).toThrow("512");
  expect(() =>
    defineIcon("Test", "<svg>" + "<g>".repeat(16) + "<path/>" + "</g>".repeat(16) + "</svg>"),
  ).toThrow();
});
