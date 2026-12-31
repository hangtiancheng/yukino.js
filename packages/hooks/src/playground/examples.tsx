import { useState } from "react";
import { Activity, Timer, RotateCcw } from "lucide-react";
import {
  useDebouncedValue,
  useRequest,
  useMediaQuery,
  useVisualViewport,
  useIsTouch,
  useIsMobile,
  useSlashMatches,
  useResize,
  useWindowedRows,
  useConfirmation,
  useElapsedSeconds,
  useUrlState,
} from "../index.js";
import { MemoryRouter } from "react-router";
import Creation from "../use-creation/demo/demo1.js";
import Latest from "../use-latest/demo/demo1.js";
import Memo from "../use-memorized-fn/demo/demo2.js";
import Persist from "../use-memorized-fn/demo/demo1.js";
import type { Name } from "./catalog.js";

export function Debounce() {
  const [text, set] = useState("Hello, Yukino!");
  const [delay, change] = useState(500);
  const result = useDebouncedValue(text, delay);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-1">
        <label className="text-sm font-medium" htmlFor="value">
          Input
        </label>
        <div
          role="group"
          aria-label="Delay"
          className="flex items-center gap-2"
        >
          <span className="hidden text-xs text-base-content/70 min-[410px]:inline">
            Delay
          </span>
          <div className="join">
            {[200, 500, 1000].map((ms) => (
              <button
                key={ms}
                aria-pressed={delay === ms}
                className="btn join-item h-9 border-base-300 bg-base-100 px-2 shadow-none btn-sm hover:bg-primary/5 aria-pressed:border-primary/25! aria-pressed:bg-primary/10! aria-pressed:text-primary! sm:h-8 sm:px-3"
                onClick={() => change(ms)}
              >
                {ms} ms
              </button>
            ))}
          </div>
        </div>
      </div>
      <input
        id="value"
        className="input w-full border-base-300 bg-base-100 text-base shadow-none focus:outline-primary"
        value={text}
        placeholder="Start typing…"
        onChange={(e) => set(e.target.value)}
      />
      <div className="stats w-full stats-vertical gap-2 rounded-none min-[480px]:stats-horizontal min-[480px]:grid-cols-2 sm:gap-3">
        {(
          [
            ["Live input", Activity, text],
            ["Debounced value", Timer, result],
          ] as const
        ).map(([label, Icon, value], i) => (
          <div
            key={label}
            className={`stat min-w-0 grid-cols-1 gap-1 rounded-lg border-0! px-3 py-2.5 sm:px-4 sm:py-3 ${i ? "bg-primary/8" : "bg-secondary/7"}`}
          >
            <div
              className={`stat-title flex items-center gap-1.5 text-xs font-medium ${i ? "text-primary" : "text-secondary"}`}
            >
              <Icon size={15} />
              {label}
              {i === 1 && result !== text && (
                <span className="loading loading-xs loading-dots" />
              )}
            </div>
            <div
              aria-live={i ? "polite" : undefined}
              className="stat-value min-w-0 font-mono text-base font-semibold [overflow-wrap:anywhere] whitespace-pre-wrap! sm:text-lg"
            >
              {value || "—"}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Request() {
  const { run, data, error, loading, cancel } = useRequest(
    async (fail: boolean) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      if (fail) throw Error("Request failed");
      return "Request succeeded";
    },
  );
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        className="btn bg-primary/10 btn-ghost text-primary hover:bg-primary/15 active:bg-primary/20"
        onClick={() => run(false)}
      >
        Run request
      </button>
      <button
        className="btn bg-base-200 btn-ghost hover:bg-base-300"
        onClick={() => run(true)}
      >
        Simulate error
      </button>
      {loading ? (
        <button className="btn btn-ghost" onClick={cancel}>
          Cancel
        </button>
      ) : (
        (error || data) && (
          <output
            className={`badge badge-soft ${error ? "badge-error" : "badge-primary"}`}
          >
            {error ? String(error) : data}
          </output>
        )
      )}
    </div>
  );
}
function Viewport() {
  const { height } = useVisualViewport();
  const wide = useMediaQuery("(min-width: 960px)");
  const mobile = useIsMobile();
  const touch = useIsTouch();
  const [width, set] = useState(0);
  const ref = useResize((rect) => set(Math.round(rect.width)));
  return (
    <div ref={ref} className="flex flex-wrap gap-2">
      {[
        `Width ${width}px`,
        `Height ${height}px`,
        wide ? "Wide" : mobile ? "Small" : "Medium",
        touch ? "Coarse pointer" : "Fine pointer",
      ].map((item) => (
        <span className="badge badge-soft badge-primary" key={item}>
          {item}
        </span>
      ))}
    </div>
  );
}
function Rows() {
  const { scrollRef, items, paddingTop, paddingBottom } = useWindowedRows(
    10000,
    36,
  );
  return (
    <div className="h-48 overflow-auto" ref={scrollRef}>
      <div style={{ paddingTop, paddingBottom }}>
        {items.map((item) => (
          <div
            className="h-9 border-b border-base-300 font-mono text-sm"
            key={item.key}
          >
            Row {item.index + 1} / 10000
          </div>
        ))}
      </div>
    </div>
  );
}
function Commands() {
  const [input, set] = useState("/h");
  const matches = useSlashMatches(input, [
    { name: "help" },
    { name: "history" },
    { name: "clear" },
  ]);
  return (
    <div className="space-y-3">
      <input
        aria-label="Slash command"
        className="input w-full text-base"
        value={input}
        onChange={(event) => set(event.target.value)}
      />
      <p>
        {matches.map((item) => "/" + item.name).join(" · ") ||
          "No commands found"}
      </p>
    </div>
  );
}
function Clock() {
  const [start] = useState(Date.now);
  return <p>Elapsed {useElapsedSeconds(start)} seconds</p>;
}
function Confirm() {
  const { confirm, confirmation } = useConfirmation();
  const [result, set] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      {confirmation ? (
        <>
          <p>{confirmation.title}</p>
          <button
            className="btn bg-primary/10 btn-ghost text-primary hover:bg-primary/15 active:bg-primary/20"
            onClick={() => confirmation.choose("confirm")}
          >
            Confirm
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => confirmation.choose("cancel")}
          >
            Cancel
          </button>
        </>
      ) : (
        <>
          <button
            className="btn bg-primary/10 btn-ghost text-primary hover:bg-primary/15 active:bg-primary/20"
            onClick={async () =>
              set(await confirm({ title: "Save changes?", message: "" }))
            }
          >
            Save
          </button>
          {result}
        </>
      )}
    </div>
  );
}
function Page() {
  const [query, set] = useUrlState({ page: "1" });
  return (
    <button
      className="btn bg-primary/10 btn-ghost text-primary hover:bg-primary/15 active:bg-primary/20"
      onClick={() => set({ page: String(Number(query.page) + 1) })}
    >
      Next page · ?page={String(query.page)}
    </button>
  );
}
export const examples: Partial<Record<Name, React.ComponentType>> = {
  useDebouncedValue: Debounce,
  useRequest: Request,
  useCreation: Creation,
  useLatest: Latest,
  useInterval: Latest,
  useUpdate: Creation,
  useMemoizedFn: Memo,
  useMemorizedFn: Memo,
  usePersistFn: Persist,
  useVisualViewport: Viewport,
  useIsMobile: Viewport,
  useIsTouch: Viewport,
  useMediaQuery: Viewport,
  useResize: Viewport,
  useWindowedRows: Rows,
  useSlashMatches: Commands,
  useElapsedSeconds: Clock,
  useConfirmation: Confirm,
  useUrlState: () => (
    <MemoryRouter>
      <Page />
    </MemoryRouter>
  ),
};
export function Example({ name }: { name: Name }) {
  const [key, reset] = useState(0);
  const Demo = examples[name];
  if (!Demo) return null;
  return (
    <section className="card border border-base-300 bg-base-100">
      <div className="flex items-center justify-between border-b border-base-300 py-1.5 pr-2 pl-4 sm:pr-3 sm:pl-5">
        <h2 className="card-title gap-2 text-sm">
          <span className="size-2 rounded-full bg-primary" />
          Live demo
        </h2>
        <button
          className="btn btn-ghost text-base-content/70 btn-sm"
          onClick={() => reset(key + 1)}
        >
          <RotateCcw size={15} />
          Reset
        </button>
      </div>
      <div className="card-body min-w-0 p-3 sm:px-5 sm:py-4">
        <Demo key={name + key} />
      </div>
    </section>
  );
}
