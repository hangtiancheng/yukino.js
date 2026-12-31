/** @jsxImportSource @yukino.js/lit-jsx */
// @vitest-environment jsdom
import { createRoot } from "@yukino.js/lit-jsx";
import { h, createApp } from "vue";
import { test, expect, vi } from "vitest";
import { RIcon, createIcon, createIcons, createElement } from "@yukino.js/icon";
import { RIcon as VueR } from "@yukino.js/icon/vue";
import { RIcon as LitR, createIcon as createLitIcon } from "@yukino.js/icon/lit";

function check(host: HTMLElement, click: ReturnType<typeof vi.fn>) {
  const svg = host.querySelector("svg")!;
  expect(svg.getAttribute("class")).toBe("yukino yukino-r-icon sample");
  expect(svg.getAttribute("width")).toBe("34");
  expect(svg.getAttribute("viewBox")).toBe("0 0 256 256");
  expect(svg.hasAttribute("aria-hidden")).toBe(false);
  expect(svg.querySelectorAll("g path")).toHaveLength(4);
  expect(svg.querySelector("path")?.namespaceURI).toBe("http://www.w3.org/2000/svg");
  svg.dispatchEvent(new MouseEvent("click"));
  expect(click).toHaveBeenCalledOnce();
}

test("Lit JSX renders SVG and applies listeners", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const click = vi.fn();
  root.render(<LitR size={34} className="sample" title="Rico" onClick={click} />);
  check(host, click);
  expect(host.querySelector("svg > title")?.textContent).toBe("Rico");
  root.unmount();
});
test("Vue supports slots, classes and listeners", () => {
  const host = document.createElement("div");
  const click = vi.fn();
  const app = createApp(() =>
    h(VueR, { size: 34, class: { sample: true }, onClick: click }, () => h("title", "Rico")),
  );
  app.mount(host);
  check(host, click);
  expect(host.textContent).toBe("Rico");
  app.unmount();
});
test("vanilla placeholders are scoped, idempotent and preserve attributes", () => {
  const host = document.createElement("div");
  host.innerHTML =
    '<i data-yukino="r-icon" class="sample" aria-label="r"></i><i data-yukino="missing"></i>';
  const options = { root: host, icons: { RIcon }, size: 34 };
  const [el] = createIcons(options);
  const click = vi.fn();
  el!.addEventListener("click", click);
  check(host, click);
  expect(createIcons(options)).toHaveLength(0);
  expect(host.querySelectorAll("i")).toHaveLength(1);
  expect(createElement(RIcon).getAttribute("stroke")).toBe("none");
});

test("Lit JSX and vanilla render raw SVG definitions", () => {
  const svg = '<svg viewBox="0 0 20 24"><g><path d="M1 1h3"/></g></svg>';
  const Mark = createLitIcon("CustomMark", svg);
  const host = document.createElement("div");
  const root = createRoot(host);
  root.render(<Mark size={40} />);
  const vanilla = createElement(createIcon("CustomMark", svg), { size: 40 });
  for (const el of [host.firstElementChild!, vanilla]) {
    expect(el.getAttribute("width")).toBe("40");
    expect(el.getAttribute("viewBox")).toBe("0 0 20 24");
    expect(el.querySelector("g > path")?.getAttribute("d")).toBe("M1 1h3");
  }
  root.unmount();
});

test("vanilla placeholders combine classes and use the final width for stroke scaling", () => {
  const host = document.createElement("div");
  host.innerHTML = '<i icon:name="dot" class="small" width="48"></i>';
  const [svg] = createIcons({
    root: host,
    nameAttr: "icon:name",
    icons: { dot: { nodes: [["circle", { r: 1, key: "first" }]] } },
    attributes: { class: "all" },
    absoluteStrokeWidth: true,
    title: "Dot & <text>",
  });
  expect(svg?.getAttribute("class")).toBe("yukino all small");
  expect(svg?.getAttribute("stroke-width")).toBe("1");
  expect(svg?.hasAttribute("aria-hidden")).toBe(false);
  expect(svg?.querySelector("title")?.textContent).toBe("Dot & <text>");
  expect(svg?.querySelector("circle")?.hasAttribute("key")).toBe(false);
});

test("Lit updates the same SVG and removes stale listeners and accessible content", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const click = vi.fn();
  root.render(<LitR title="Before" onClick={click} />);
  const svg = host.querySelector("svg")!;
  root.render(
    <LitR aria-hidden={undefined} size={32}>
      {false}
    </LitR>,
  );
  expect(host.querySelector("svg")).toBe(svg);
  expect(svg.querySelector("title")).toBeNull();
  expect(svg.getAttribute("aria-hidden")).toBe("true");
  expect(svg.getAttribute("width")).toBe("32");
  svg.dispatchEvent(new MouseEvent("click"));
  expect(click).not.toHaveBeenCalled();
  root.unmount();
});
