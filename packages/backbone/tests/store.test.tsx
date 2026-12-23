import { expect, test, vi } from "vitest";
import { Renderer } from "@yukino.js/backbone";
import {
  createStore,
  create,
  useStore,
  shallow,
  subscribeWithSelector,
} from "@yukino.js/backbone/store";

test("connects bound stores, selectors and direct DOM bindings", async () => {
  const useCounter = create<{ count: number; other: string; inc: () => void }>()((set) => ({
    count: 1,
    other: "a",
    inc: () => set((s) => ({ count: s.count + 1 })),
  }));
  const double = useCounter.select((s) => s.count * 2);
  const renderer = new Renderer(document.body);
  const view = vi.fn(() => {
    const value = useCounter((s) => ({ count: s.count }), shallow);
    return (
      <button onClick={useCounter.getState().inc}>
        {value.count}/{double}
      </button>
    );
  });
  renderer.render(view);
  useCounter.setState({ other: "b" });
  expect(view).toHaveBeenCalledOnce();
  document.querySelector("button")!.click();
  await renderer.whenReady();
  expect(document.body.textContent).toBe("2/4");
  expect(view).toHaveBeenCalledTimes(2);
  renderer.clear();
  useCounter.setState(useCounter.getInitialState(), true);
  expect(double.peek()).toBe(2);
  expect(view).toHaveBeenCalledTimes(2);
  const useAll = create(() => ({ name: "a" }));
  renderer.render(() => useAll().name);
  useAll.setState({ name: "b" });
  expect(document.body.textContent).toBe("b");
  renderer.clear();
});

test("shares and releases vanilla subscriptions, including middleware stores", async () => {
  const store = createStore(subscribeWithSelector(() => ({ value: 1, other: 0 })));
  const listener = vi.fn();
  const off = store.subscribe((s) => s.value, listener, { fireImmediately: true });
  const subscribe = vi.spyOn(store, "subscribe");
  const renderer = new Renderer(document.body);
  function Read() {
    return useStore(store, (s) => s.value);
  }
  renderer.render(
    <>
      <Read />
      <Read />
    </>,
  );
  expect(subscribe).toHaveBeenCalledOnce();
  store.setState({ value: 2 });
  await renderer.whenReady();
  expect(document.body.textContent).toBe("22");
  expect(listener).toHaveBeenLastCalledWith(2, 1);
  off();
  renderer.clear();
  store.setState({ value: 3 });
  renderer.render(() => useStore(store).value);
  expect(document.body.textContent).toBe("3");
  renderer.clear();
});

test("uses Object.is for NaN and signed zero, including across batched writes", async () => {
  const useValue = create(() => ({ value: NaN, other: 0 }));
  const root = document.createElement("div");
  const renderer = new Renderer(root);
  const log = vi.fn();
  function Result() {
    const value = useValue((s) => s.value);
    log(value);
    return String(1 / value);
  }
  renderer.render(<Result />);
  useValue.setState({ other: 1 });
  await renderer.whenReady();
  expect(log).toHaveBeenCalledOnce();
  useValue.setState({ value: 0 });
  await renderer.whenReady();
  expect(root.textContent).toBe("Infinity");
  useValue.setState({ value: -0 });
  useValue.setState({ other: 2 });
  await renderer.whenReady();
  expect(root.textContent).toBe("-Infinity");
  expect(log).toHaveBeenCalledTimes(3);
  renderer.clear();
});
