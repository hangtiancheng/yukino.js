import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { type TestContext } from "node:test";
import { JSDOM } from "jsdom";

const source = readFileSync(
  new URL("../public/theme-icon.js", import.meta.url),
  "utf8",
);

function setup(t: TestContext, ...icons: string[]) {
  const { window } = new JSDOM(
    icons.map((name) => `<link rel="icon" href="${name}.svg">`).join(""),
    { runScripts: "outside-only" },
  );
  t.after(() => window.close());
  Object.defineProperty(window, "matchMedia", {
    value: () => ({ matches: true, addEventListener() {} }),
  });
  window.eval(source);
  return window.document;
}

test("a single favicon stays available in either theme", (t) => {
  const document = setup(t, "h-mark");
  assert.equal(document.querySelector("link")?.media, "");
});

test("a user-selected theme overrides the system preference", async (t) => {
  const document = setup(t, "h-mark", "h-icon");
  const media = () =>
    Array.from(document.querySelectorAll("link"), (link) => link.media);
  assert.deepEqual(media(), ["not all", "all"]);
  document.documentElement.dataset.theme = "light";
  await Promise.resolve();
  assert.deepEqual(media(), ["all", "not all"]);
});
