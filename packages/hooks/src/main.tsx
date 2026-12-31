import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Timer,
  Layers,
  Workflow,
  Globe,
  PanelsTopLeft,
  Paperclip,
  Link2,
  ChevronLeft,
  Check,
  CodeXml,
  Copy,
  Menu,
  Monitor,
  Moon,
  Search,
  Sun,
  X,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { useMediaQuery, useTheme } from "./index.js";
import { catalog, names, type Name } from "./playground/catalog.js";
import { Example, examples } from "./playground/examples.js";
import "./main.css";

const categories = {
  Timing: Timer,
  "State & refs": Layers,
  "Async tasks": Workflow,
  Browser: Globe,
  "Layout & motion": PanelsTopLeft,
  "Files & media": Paperclip,
  Aliases: Link2,
};
const groups = [...new Set(names.map((n) => catalog[n][0]))];
const liveNames = names.filter((n) => examples[n]);

function current(): Name {
  return (
    names.find((name) => location.hash === "#" + name) ?? "useDebouncedValue"
  );
}

function Code({ name }: { name: Name }) {
  const [status, set] = useState("");
  const snippet = `import { ${name} } from "@yukino.js/hooks"\n\n${catalog[name][2]}`;
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => set(""), 2000);
    return () => clearTimeout(timer);
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      set("Copied");
    } catch {
      set("Copy manually");
    }
  }
  return (
    <section className="card overflow-hidden border border-base-300 bg-base-100">
      <div className="flex items-center justify-between border-b border-base-300 py-1.5 pr-2 pl-4 sm:pr-3 sm:pl-5">
        <h2 className="card-title gap-2 text-sm">
          <CodeXml className="text-primary" size={17} />
          Usage
        </h2>
        <button
          className="btn btn-ghost text-base-content/70 btn-sm"
          onClick={copy}
        >
          {status === "Copied" ? <Check size={15} /> : <Copy size={15} />}
          {status || "Copy"}
        </button>
      </div>
      <pre className="bg-base-200/35 px-4 py-3.5 text-xs leading-5 [overflow-wrap:anywhere] whitespace-pre-wrap sm:px-5 sm:text-[13px] sm:leading-6">
        <code>
          {snippet
            .split(
              /(\b(?:import|from|const|async|await)\b|use[A-Z]\w*|"[^"]*"|'[^']*')/g,
            )
            .map((part, i) => (
              <span
                key={i}
                className={
                  part.startsWith("use")
                    ? "font-semibold text-primary"
                    : /^['"]/.test(part)
                      ? "text-primary"
                      : i % 2
                        ? "text-secondary"
                        : ""
                }
              >
                {part}
              </span>
            ))}
        </code>
      </pre>
    </section>
  );
}

function App() {
  const [name, select] = useState(current);
  const [filter, set] = useState("");
  const [open, toggle] = useState(false);
  const [liveOnly, setLiveOnly] = useState(false);
  const desktop = useMediaQuery("(min-width: 64rem)");
  const menuButton = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLElement>(null);
  const directory = liveOnly ? liveNames : names;

  const { theme, resolvedTheme, changeTheme } = useTheme("hooks-theme");
  const search = useRef<HTMLInputElement>(null);
  const [group, detail] = catalog[name];
  const term = filter.trim().toLowerCase();
  const matches = directory.filter(
    (n) =>
      n.toLowerCase().includes(term) ||
      catalog[n][0].toLowerCase().includes(term),
  );
  const paging = matches.includes(name)
    ? matches
    : directory.includes(name)
      ? directory
      : names;
  const position = paging.indexOf(name);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);
  useEffect(() => {
    function sync() {
      select(current());
      window.scrollTo(0, 0);
      toggle(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (open) menuButton.current?.focus();
        toggle(false);
      }
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        if (!desktop) toggle(true);
        requestAnimationFrame(() => search.current?.focus());
      }
    }
    window.addEventListener("hashchange", sync);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("keydown", key);
    };
  }, [desktop, open]);
  useEffect(() => {
    if (desktop) toggle(false);
  }, [desktop]);
  useEffect(() => {
    list.current?.scrollTo(0, 0);
  }, [term, liveOnly]);
  useEffect(() => {
    document.title = name + " · Yukino Hooks";
    document
      .querySelector('nav [aria-current="page"]')
      ?.scrollIntoView({ block: "nearest" });
  }, [name, open]);
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-base-300 bg-base-100">
        <div className="navbar mx-auto h-14 min-h-0 max-w-6xl gap-1 px-2 py-0 sm:gap-2 sm:px-5">
          <button
            className="btn btn-square btn-ghost lg:hidden"
            ref={menuButton}
            aria-controls="directory"
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <a
            className="flex items-center gap-1.5 text-base font-bold tracking-tight whitespace-nowrap sm:text-lg"
            href="#useDebouncedValue"
          >
            <img
              src="/h-mark.svg"
              className="hidden size-9 min-[360px]:block"
              alt=""
            />
            Yukino Hooks
          </a>
          <div className="ml-auto flex items-center gap-2">
            <a
              className="btn hidden btn-ghost text-base-content/70 btn-sm sm:inline-flex"
              href="https://github.com/hangtiancheng/yukino.js/tree/main/packages/hooks"
              target="_blank"
              rel="noreferrer"
            >
              GitHub
              <ExternalLink size={15} />
            </a>
            <div
              role="group"
              aria-label="Theme"
              className="join gap-0.5 rounded-lg bg-base-200 p-0.5"
            >
              {(
                [
                  ["system", "System", Monitor],
                  ["light", "Light", Sun],
                  ["dark", "Dark", Moon],
                ] as const
              ).map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  title={label}
                  aria-label={label}
                  aria-pressed={theme === mode}
                  onClick={() => changeTheme(mode)}
                  className={`btn btn-square size-9 rounded-md border-0 btn-ghost sm:size-8 ${mode === theme ? "bg-primary/12 text-primary shadow-none hover:bg-primary/15" : "text-base-content/65"}`}
                >
                  <Icon size={17} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>
      <div className="drawer mx-auto max-w-6xl lg:drawer-open">
        <input
          aria-hidden="true"
          tabIndex={-1}
          type="checkbox"
          className="drawer-toggle"
          readOnly
          checked={open && !desktop}
        />
        <div
          className="drawer-side top-14 h-[calc(100dvh-3.5rem)] inert:transition-none inert:[&>aside]:transition-none"
          inert={!open && !desktop}
        >
          <button
            aria-label="Close menu"
            className="drawer-overlay bg-base-200/75! backdrop-blur-sm lg:hidden"
            onClick={() => toggle(false)}
          />
          <aside
            id="directory"
            className="flex h-full w-[min(19rem,90vw)] flex-col border-r border-base-300 bg-base-100 px-3 py-4 lg:w-64 lg:bg-transparent lg:pl-5"
          >
            <label className="input mb-3 h-10 w-full shrink-0 border-base-300 bg-base-100 focus-within:outline-primary lg:h-9">
              <Search size={17} className="text-base-content/50" />
              <input
                className="text-base lg:text-sm"
                ref={search}
                type="search"
                placeholder="Search hooks"
                aria-label="Search hooks"
                value={filter}
                onChange={(e) => set(e.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.nativeEvent.isComposing &&
                    matches[0]
                  ) {
                    location.hash = matches[0];
                    toggle(false);
                    event.currentTarget.blur();
                  }
                }}
              />
              <kbd className="kbd hidden kbd-sm lg:inline-flex">/</kbd>
            </label>
            <div
              className="tabs-box mb-3 tabs flex-nowrap rounded-lg bg-base-300/50 p-0.5 shadow-none"
              role="group"
              aria-label="Filter hooks"
            >
              {[false, true].map((live) => (
                <button
                  key={String(live)}
                  aria-pressed={live === liveOnly}
                  onClick={() => setLiveOnly(live)}
                  className={`tab h-9 flex-1 gap-1.5 rounded-md px-1 text-xs font-medium lg:h-8 ${live === liveOnly ? "tab-active bg-base-100 text-primary" : "text-base-content/70"}`}
                >
                  {live ? "Live demos" : "All hooks"}{" "}
                  <span className="text-[11px] tabular-nums opacity-75">
                    {live ? liveNames.length : names.length}
                  </span>
                </button>
              ))}
            </div>
            <nav
              ref={list}
              aria-label="Hook directory"
              className="min-h-0 flex-1 overflow-auto overscroll-contain pb-4"
            >
              {groups
                .filter((g) => matches.some((n) => catalog[n][0] === g))
                .map((g) => {
                  const Icon = categories[g];
                  return (
                    <div className="mb-3 last:mb-0" key={g}>
                      <h2 className="flex flex-row items-center gap-2 menu-title px-2 py-1.5 text-xs font-semibold text-base-content/65">
                        <Icon size={14} />
                        {g}
                      </h2>
                      <ul className="menu w-full menu-sm p-0">
                        {matches
                          .filter((n) => catalog[n][0] === g)
                          .map((n) => (
                            <li key={n}>
                              <a
                                href={"#" + n}
                                aria-current={n === name ? "page" : undefined}
                                onClick={() => toggle(false)}
                                className={`flex min-h-10 justify-between rounded-md px-2 py-1 font-mono text-[13px] shadow-none hover:bg-primary/8 active:bg-primary/15! active:text-primary! lg:min-h-8 ${n === name ? "bg-primary/10 font-bold text-primary" : ""}`}
                              >
                                {n}
                                {n === name ? (
                                  <ChevronRight size={15} />
                                ) : examples[n] ? (
                                  <span
                                    className="size-1.5 rounded-full bg-primary/65"
                                    aria-hidden="true"
                                    title="Interactive demo"
                                  />
                                ) : null}
                              </a>
                            </li>
                          ))}
                      </ul>
                    </div>
                  );
                })}
              {!matches.length && (
                <div className="space-y-3 text-center text-sm">
                  No matching hooks
                  <button
                    className="btn mx-auto block bg-primary/10 btn-ghost text-primary btn-sm hover:bg-primary/15"
                    onClick={() => {
                      set("");
                      setLiveOnly(false);
                    }}
                  >
                    Clear search
                  </button>
                </div>
              )}
            </nav>
          </aside>
        </div>
        <main
          inert={open && !desktop}
          className="drawer-content min-w-0 space-y-3 px-3 pt-3 pb-6 sm:space-y-4 sm:px-6 sm:pt-4 lg:pl-8"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="breadcrumbs py-0 text-xs text-base-content/65">
              <ul>
                <li>Hooks</li>
                <li>{group}</li>
              </ul>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-base-content/60 tabular-nums">
                {position + 1} / {paging.length}
              </span>
              <div className="join">
                {[-1, 1].map((d) => {
                  const target = paging[position + d];
                  const Icon = d === -1 ? ChevronLeft : ChevronRight;
                  return (
                    <a
                      key={d}
                      href={target ? "#" + target : undefined}
                      title={target}
                      aria-label={d === -1 ? "Previous hook" : "Next hook"}
                      aria-disabled={!target}
                      className="btn join-item btn-square size-9 border-base-300 bg-base-100 shadow-none hover:bg-primary/10 hover:text-primary aria-disabled:pointer-events-none aria-disabled:text-base-content/30 sm:size-8"
                    >
                      <Icon size={16} />
                    </a>
                  );
                })}
              </div>
            </div>
          </div>
          <div>
            <h1
              className={`font-mono font-bold tracking-tight break-all sm:text-[1.75rem] ${name.length > 18 ? "text-[min(6.7vw,1.875rem)]" : "text-[min(8vw,1.875rem)]"}`}
            >
              {name}
            </h1>
            <p className="mt-1 text-sm leading-5 text-base-content/75">
              {detail}
            </p>
          </div>
          <Example name={name} />
          <Code key={name} name={name} />
        </main>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
