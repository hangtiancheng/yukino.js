// @vitest-environment jsdom
import { act, createRef, memo } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { test, expect, vi, afterEach } from "vitest";
import { Icon, IconProvider, RIcon, HMark, createIcon } from "@yukino.js/icon/react";
import {
  DynamicIcon,
  loadIcon,
  iconNames,
  dynamicIconImports,
  type IconName,
} from "@yukino.js/icon/react/dynamic";
import { RIcon as data } from "@yukino.js/icon";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
const host = document.createElement("div");
let root = createRoot(host);
afterEach(() => {
  act(() => root.unmount());
  root = createRoot(host);
});

test("SSR retains nested paths, named classes and accessible children", () => {
  host.innerHTML = renderToStaticMarkup(
    <IconProvider size={42} className="global" nonScalingStroke>
      <IconProvider strokeWidth={4}>
        <RIcon width={32} className="local global" data-test="label">
          <title>Rico</title>
        </RIcon>
      </IconProvider>
    </IconProvider>,
  );
  const svg = host.querySelector("svg")!;
  expect(svg.outerHTML).toContain('viewBox="0 0 256 256"');
  expect(svg.getAttribute("width")).toBe("32");
  expect(svg.getAttribute("height")).toBe("42");
  expect(svg.getAttribute("class")).toBe("yukino yukino-r-icon global local");
  expect(svg.hasAttribute("aria-hidden")).toBe(false);
  expect(svg.dataset.test).toBe("label");
  expect(svg.querySelectorAll('g path[vector-effect="non-scaling-stroke"]')).toHaveLength(4);
  expect(svg.textContent).toBe("Rico");
  host.replaceChildren();
});
test("forwards events, refs and changed context, with local overrides", () => {
  const ref = createRef<SVGSVGElement>();
  const click = vi.fn();
  const render = (strokeWidth: number) =>
    act(() =>
      root.render(
        <IconProvider color="green" strokeWidth={strokeWidth}>
          <Icon icon={data} onClick={click} ref={ref} color="red" />
        </IconProvider>,
      ),
    );
  render(2);
  render(3);
  expect(ref.current).toBe(host.firstChild);
  expect(ref.current?.getAttribute("stroke")).toBe("red");
  expect(ref.current?.getAttribute("stroke-width")).toBe("3");
  expect(ref.current?.getAttribute("aria-hidden")).toBe("true");
  ref.current?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(click).toHaveBeenCalledOnce();
});
test("custom nodes support both APIs", () => {
  const nodes = [["path", { d: "M1 1", "fill-rule": "evenodd" }]] as const;
  const Custom = createIcon({ nodes });
  expect(renderToStaticMarkup(<Custom />)).toBe(renderToStaticMarkup(<Icon iconNodes={nodes} />));
  expect(renderToStaticMarkup(<Custom />)).toBe(renderToStaticMarkup(<Icon iconNode={nodes} />));
  expect(renderToStaticMarkup(<HMark aria-label="H" />)).not.toContain("aria-hidden");
});
test("title is accessible and escaped", () => {
  const markup = renderToStaticMarkup(<HMark title="H & R" />);
  expect(markup).toContain("<title>H &amp; R</title>");
  expect(markup).not.toContain("aria-hidden");
});
test("dynamic module registry and SSR fallback", async () => {
  expect(renderToStaticMarkup(<DynamicIcon name="r-icon" fallback={() => <i />} />)).toBe(
    "<i></i>",
  );
  for (const name of iconNames) expect((await loadIcon(name)).__iconData.name).toBe(name);
  await expect(loadIcon("constructor" as IconName)).rejects.toThrow("Unknown icon");
});
test("late loads cannot replace the latest icon", async () => {
  const slow = Promise.withResolvers<Awaited<ReturnType<(typeof dynamicIconImports)["h-mark"]>>>();
  const original = dynamicIconImports["h-mark"];
  const spy = vi.spyOn(dynamicIconImports, "h-mark").mockReturnValue(slow.promise);
  const ref = createRef<SVGSVGElement>();
  try {
    act(() => root.render(<DynamicIcon name="h-mark" fallback={<i />} />));
    expect(host.firstElementChild?.tagName).toBe("I");
    await act(async () => {
      root.render(<DynamicIcon name="r-icon" ref={ref} size={17} />);
    });
    await act(async () => {
      slow.resolve(await original());
      await slow.promise;
    });
    expect(ref.current?.classList.contains("yukino-r-icon")).toBe(true);
    expect(ref.current?.getAttribute("width")).toBe("17");
  } finally {
    spy.mockRestore();
  }
});
test("errors keep fallback and notify caller", async () => {
  const error = vi.fn();
  await act(async () => {
    root.render(<DynamicIcon name={"missing" as IconName} fallback="?" onLoadError={error} />);
  });
  expect(host.textContent).toBe("?");
  expect(error).toHaveBeenCalledOnce();
});

test("React hides decorative icons with conditional children and absent ARIA values", () => {
  const markup = renderToStaticMarkup(<HMark aria-hidden={undefined}>{[false, null]}</HMark>);
  expect(markup).toContain('aria-hidden="true"');
  expect(renderToStaticMarkup(<HMark aria-hidden={false} />)).toContain('aria-hidden="false"');
});

test("dynamic fallback accepts a forwarded icon, a memo component or an existing element", () => {
  for (const fallback of [HMark, memo(HMark), <HMark />]) {
    expect(renderToStaticMarkup(<DynamicIcon name="r-mark" fallback={fallback} />)).toBe(
      renderToStaticMarkup(<HMark />),
    );
  }
});
