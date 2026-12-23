/** @jsxImportSource preact */
// @vitest-environment jsdom
import { createRef, render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, test, vi } from "vitest";
import { Icon, IconProvider, RIcon, createIcon } from "@yukino.js/icon/preact";
import HMark from "@yukino.js/icon/preact/icons/h-mark";
import { DynamicIcon, loadIcon, isIconName, type IconName } from "@yukino.js/icon/preact/dynamic";
import imports from "@yukino.js/icon/preact/dynamicIconImports";

const host = document.createElement("div");
afterEach(() => {
  render(null, host);
});

test("Preact forwards SVG refs and events and merges nested provider values", () => {
  const ref = createRef<SVGSVGElement>();
  const click = vi.fn();
  render(
    <IconProvider size={40} className="brand" nonScalingStroke>
      <IconProvider strokeWidth={3}>
        <RIcon ref={ref} class="local" title="Rico" onClick={click} height={24} />
      </IconProvider>
    </IconProvider>,
    host,
  );
  const svg = ref.current!;
  expect(svg).toBe(host.firstElementChild);
  expect(svg.getAttribute("width")).toBe("40");
  expect(svg.getAttribute("height")).toBe("24");
  expect(svg.getAttribute("stroke-width")).toBe("3");
  expect(svg.getAttribute("class")).toBe("yukino yukino-r-icon brand local");
  expect(svg.getAttribute("aria-hidden")).toBeNull();
  expect(svg.querySelector("title")?.textContent).toBe("Rico");
  expect(svg.querySelectorAll('g path[vector-effect="non-scaling-stroke"]')).toHaveLength(4);
  svg.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(click).toHaveBeenCalledOnce();
  render(null, host);
  expect(ref.current).toBeNull();
});

test("Preact supports custom nodes and component children", () => {
  const nodes = [["path", { d: "M1 1L4 4" }]] as const;
  const Custom = createIcon({ nodes });
  render(
    <>
      <Icon iconNodes={nodes}>
        <title>Check</title>
      </Icon>
      <Custom />
    </>,
    host,
  );
  expect(host.querySelectorAll("svg path")).toHaveLength(2);
  expect(host.querySelector("title")?.textContent).toBe("Check");
  expect(host.lastElementChild?.getAttribute("aria-hidden")).toBe("true");
});

test("Preact dynamic icons resolve the correct module and ignore stale results", async () => {
  expect(isIconName("h-mark")).toBe(true);
  expect(isIconName("constructor")).toBe(false);
  const hMark = await loadIcon("h-mark");
  expect(hMark.default).toBe(HMark);
  const pending = Promise.withResolvers<Awaited<ReturnType<(typeof imports)["r-icon"]>>>();
  const deferred = await imports["r-icon"]();
  const spy = vi.spyOn(imports, "r-icon").mockReturnValue(pending.promise);
  const ref = createRef<SVGSVGElement>();
  try {
    await act(() => render(<DynamicIcon name="r-icon" fallback={() => <i />} />, host));
    expect(host.querySelector("i")).toBeTruthy();
    await act(async () => {
      render(<DynamicIcon name="h-mark" ref={ref} size={28} />, host);
    });
    await act(async () => {
      pending.resolve(deferred);
      await pending.promise;
    });
    await vi.waitFor(() => expect(ref.current?.getAttribute("width")).toBe("28"));
    expect(ref.current?.classList.contains("yukino-h-mark")).toBe(true);
  } finally {
    spy.mockRestore();
  }
});

test("Preact reports load failures while retaining the fallback", async () => {
  const error = vi.fn();
  await act(() =>
    render(
      <DynamicIcon name={"missing" as IconName} onLoadError={error} fallback={<span>?</span>} />,
      host,
    ),
  );
  await vi.waitFor(() => expect(error).toHaveBeenCalledOnce());
  expect(host.textContent).toBe("?");
});

test("Preact creates an icon directly from SVG", () => {
  const Logo = createIcon("Logo", '<svg><g><circle r="5"/></g></svg>');
  render(<Logo size={32} title="Logo" />, host);
  expect(host.querySelector("svg")?.getAttribute("width")).toBe("32");
  expect(host.querySelector("g > circle")?.getAttribute("r")).toBe("5");
});

test("Preact restores decorative defaults when the label and children are removed", () => {
  render(<HMark aria-label="H" />, host);
  expect(host.firstElementChild?.hasAttribute("aria-hidden")).toBe(false);
  render(<HMark aria-hidden={undefined}>{false}</HMark>, host);
  expect(host.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
});
