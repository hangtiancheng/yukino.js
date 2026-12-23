import { test, expect, vi } from "vitest";
import { Renderer, useSignal, useRef, useEffect, signal } from "@yukino.js/backbone";
import { refresh } from "@yukino.js/backbone/hmr";

test("refreshes only changed families, retaining compatible state and resetting mismatched hooks", async () => {
  const render = vi.fn();
  const cleanup = vi.fn();
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const invalidate = vi.fn();
  const data = {};
  const hot = { data, invalidate, dispose: (save: (obj: object) => void) => save(data) };
  const counter = (label: string) =>
    function Counter() {
      const value = useSignal(0);
      useEffect(() => cleanup, []);
      return (
        <button onClick={() => value.value++}>
          {label}
          {value}
        </button>
      );
    };
  const Original = counter("old");
  const Updated = counter("new");
  const Static = () => {
    render();
    return <span>static</span>;
  };
  const input = signal(0);
  refresh(hot, "Counter|Static", "1", [
    ["Counter", Original, "original", "A"],
    ["Static", Static, "same", ""],
  ]);
  renderer.render(() => [<Original />, <Static />, input.value]);
  const node = root.querySelector("button")!;
  node.click();
  refresh(hot, "Counter|Static", "1", [
    ["Counter", Updated, "updated", "A"],
    ["Static", Static, "same", ""],
  ]);
  await renderer.whenReady();
  expect(root.querySelector("button")).toBe(node);
  expect(root.textContent).toBe("new1static0");
  expect(render).toHaveBeenCalledOnce();
  expect(cleanup).toHaveBeenCalledOnce();
  input.value = 1;
  renderer.render(
    <>
      <Updated />
      <Static />
    </>,
  );
  expect(root.textContent).toBe("new1static");
  function Reset() {
    const value = useSignal(10);
    useRef(1);
    return value;
  }
  refresh(hot, "Counter|Static", "1", [
    ["Counter", Reset, "reset", "B"],
    ["Static", Static, "same", ""],
  ]);
  await renderer.whenReady();
  expect(root.textContent).toBe("10static");
  expect(cleanup).toHaveBeenCalledTimes(2);
  refresh(hot, "Counter|Static", "2", [
    ["Counter", Reset, "reset", "B"],
    ["Static", Static, "same", ""],
  ]);
  await renderer.whenReady();
  expect(render).toHaveBeenCalledTimes(2);
  refresh(hot, "Static", "2", []);
  expect(invalidate).toHaveBeenCalledOnce();
  renderer.clear();
  refresh(hot, "Counter|Static", "3", [["Static", Static, "same", ""]]);
  expect(render).toHaveBeenCalledTimes(2);
  refresh(hot, "", "", []);
  refresh({ dispose: vi.fn(), invalidate }, "", "", []);
});

test("recovers when the implementation of a custom hook changes behind the same signature", async () => {
  const root = document.createElement("main");
  const renderer = new Renderer(root);
  const data = {};
  const hot = { data, invalidate: vi.fn(), dispose: (save: (data: object) => void) => save(data) };
  function Old() {
    return useSignal(1);
  }
  function New() {
    return useRef(2).current;
  }
  refresh(hot, "App", "same", [["App", Old, "same", "useCustom"]]);
  renderer.render(<Old />);
  refresh(hot, "App", "same", [["App", New, "same", "useCustom"]]);
  await renderer.whenReady();
  expect(root.textContent).toBe("2");
  renderer.clear();
});
