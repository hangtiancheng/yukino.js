/** @jsxImportSource react */
import { useSyncExternalStore, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { createIcon, HIcon, HMark, Icon, icons } from "@yukino.js/icon/react";
import { builtinIcons, frameworkIcons, githubIcon, iconLookup, palette } from "#/library";
import {
  frameworks,
  glyphs,
  labels,
  tabs,
  tabNames,
  themed,
  type PageProps,
  type Playground,
} from "#/playground";
import type { Entry } from "./index";

const lookup = iconLookup(icons, createIcon);

function Glyph({ name }: { name: keyof typeof glyphs }) {
  return (
    <svg className={name === "copy" ? "glyph size-4" : "glyph"} viewBox="0 0 24 24">
      <path d={glyphs[name]} />
    </svg>
  );
}

function Header({ model, state }: PageProps) {
  const Brand = state.dark ? HMark : HIcon;
  return (
    <header className="bg-panel border-b border-line">
      <div className="wrap flex items-center justify-between h-17">
        <div className="flex items-center gap-2.5 font-bold tracking-tight text-lg sm:text-xl">
          <span id="brand" className="size-9">
            <Brand size={36} />
          </span>{" "}
          Yukino Icons
        </div>
        <div className="flex items-center gap-3 sm:gap-5 text-sm font-medium">
          <a
            className="flex gap-2 items-center hover:text-accent"
            href="https://github.com/hangtiancheng/yukino.js/tree/main/packages/icon"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub repository"
          >
            <Icon icon={githubIcon.data} size={20} />
            <span className="max-[360px]:hidden">GitHub</span>
          </a>
          <div className="h-5 w-px bg-line" />
          <button
            id="theme"
            className="tool"
            aria-label="Dark mode"
            aria-pressed={state.dark}
            title="Toggle theme"
            onClick={model.toggleTheme}
          >
            <Glyph name="theme" />
          </button>
        </div>
      </div>
    </header>
  );
}

function Frameworks({ model, state }: PageProps) {
  return (
    <div className="frameworks" role="group" aria-label="Framework">
      {frameworks.map((key) => (
        <button
          key={key}
          data-framework={key}
          aria-pressed={state.framework === key}
          title={key === "vanilla" ? "Vanilla JS + jQuery 4" : undefined}
          onClick={() => model.switchPage(key)}
        >
          <Icon
            icon={frameworkIcons[key].data}
            size={20}
            style={{ color: frameworkIcons[key].color }}
          />
          {labels[key]}
        </button>
      ))}
    </div>
  );
}

function Gallery({ model, state }: PageProps) {
  const tile = (entry: Entry) => {
    const Graphic = lookup(entry);
    return (
      <button
        key={entry.name}
        title={entry.name}
        aria-pressed={state.selected === entry}
        onClick={() => model.select(entry)}
      >
        <Graphic size={40} style={{ color: themed(entry.color, state.dark) }} />
        <span>{entry.name}</span>
      </button>
    );
  };
  return (
    <aside className="panel p-3.5 sm:p-5 grid gap-5">
      <section>
        <h2>
          Built-in icons <span>{builtinIcons.length}</span>
        </h2>
        <div className="gallery grid-cols-4 md:grid-cols-2" id="builtin">
          {builtinIcons.map(tile)}
        </div>
      </section>
      <section className="border-t border-line pt-5">
        <h2>
          Custom icons <span>{state.custom.length}</span>
        </h2>
        <div className="gallery grid-cols-3 sm:max-md:grid-cols-6" id="custom">
          {state.custom.map(tile)}
        </div>
      </section>
      <button id="register" className="primary" onClick={model.open}>
        <Glyph name="register" />
        Register SVG
      </button>
    </aside>
  );
}

function Preview({ model, state }: PageProps) {
  const { selected, size, color, dark } = state;
  const Graphic = lookup(selected);
  return (
    <section className="panel overflow-hidden max-md:row-start-1" id="preview">
      <div className="flex justify-between gap-3 px-4 sm:px-5 py-3 items-center">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <h2 id="name" className="truncate text-lg tracking-tight">
            {selected.name}
          </h2>
          <span className="kind" id="kind">
            {selected.builtin ? "Built-in" : "Custom"}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            id="dots"
            className="tool"
            title="Toggle grid"
            aria-label="Show grid"
            aria-pressed={state.grid}
            onClick={model.toggleGrid}
          >
            <Glyph name="dots" />
          </button>
          <button
            id="download"
            className="tool"
            title="Download SVG"
            aria-label="Download SVG"
            onClick={model.download}
          >
            <Glyph name="download" />
          </button>
        </div>
      </div>
      <div
        id="stage"
        className={state.grid ? "dotted" : ""}
        role="img"
        aria-label={selected.name + " · " + state.framework}
      >
        <Graphic size={size} style={{ color: themed(color, dark) }} />
      </div>
      <div className="controls">
        <label className="size-control">
          Size
          <input
            id="size"
            className="flex-1 min-w-18"
            type="range"
            min={16}
            max={240}
            step={4}
            value={size}
            style={{ "--progress": ((size - 16) / 224) * 100 + "%" } as CSSProperties}
            onInput={(event) => model.resize(event.currentTarget.valueAsNumber)}
          />
          <output id="pixels" htmlFor="size">
            {size} px
          </output>
        </label>
        <div className="flex gap-2 sm:gap-4 items-center">
          Color
          <div id="palette" hidden={!color}>
            {palette.map((value) => (
              <button
                key={value}
                aria-label={themed(value, dark)}
                aria-pressed={value === color}
                style={{ "--swatch": themed(value, dark) } as CSSProperties}
                onClick={() => model.recolor(value)}
              />
            ))}
            <label aria-pressed={!palette.includes(color ?? "")}>
              <input
                type="color"
                aria-label="Custom color"
                value={themed(color, dark) ?? "#000000"}
                onInput={(event) => model.recolor(event.currentTarget.value)}
              />
            </label>
          </div>
          <span id="fixed" hidden={!!color} className="text-muted font-normal">
            Original colors
          </span>
        </div>
        <button
          id="reset"
          className="tool"
          title="Reset size and color"
          aria-label="Reset size and color"
          onClick={model.reset}
        >
          <Glyph name="reset" />
        </button>
      </div>
    </section>
  );
}

function CodePanel({ model, state }: PageProps) {
  return (
    <section className="panel overflow-hidden">
      <div className="code-toolbar">
        <div className="flex gap-3 sm:gap-5" role="group" aria-label="Code samples">
          {tabs.map((tab) => (
            <button
              key={tab}
              id={tab + "-tab"}
              hidden={tab === "data" && !!state.selected.builtin}
              data-tab={tab}
              aria-pressed={state.tab === tab}
              onClick={() => model.setTab(tab)}
            >
              {tabNames[tab]}
            </button>
          ))}
        </div>
        <button
          id="copy"
          className="tool px-1.5 gap-1.5"
          aria-label="Copy code"
          onClick={model.copy}
        >
          <Glyph name="copy" />
          <span className="max-[360px]:sr-only" aria-live="polite">
            {state.copyLabel}
          </span>
        </button>
      </div>
      <pre className="bg-code overflow-auto text-[13px] leading-6 py-4 px-5 max-h-80" tabIndex={0}>
        <code id="code">
          {state.tokens.map(({ content, color }, i) => (
            <span key={i} style={{ color }}>
              {content}
            </span>
          ))}
        </code>
      </pre>
    </section>
  );
}

function RegisterDialog({ model, state }: PageProps) {
  return (
    <dialog id="dialog" className="panel" aria-labelledby="dialog-title">
      <form
        id="form"
        className="grid gap-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          model.register(event.currentTarget);
        }}
      >
        <div className="flex justify-between items-center">
          <h2 id="dialog-title">Register a custom SVG</h2>
          <button
            className="tool"
            type="button"
            id="close"
            aria-label="Close"
            onClick={(event) => event.currentTarget.closest("dialog")?.close()}
          >
            <Glyph name="close" />
          </button>
        </div>
        <label className="font-semibold">
          Icon name
          <input
            className="field mt-2"
            id="icon-name"
            required
            maxLength={40}
            placeholder="e.g. MyGitHub"
            autoComplete="off"
          />
        </label>
        <div>
          <div className="flex items-center gap-2 sm:gap-4 mb-2 font-medium text-accent max-sm:text-xs">
            <label htmlFor="source" className="mr-auto font-semibold text-ink">
              SVG code
            </label>
            <button
              type="button"
              id="sample"
              onClick={(event) => model.useSample(event.currentTarget.form!)}
            >
              Use example
            </button>
            <button
              type="button"
              id="upload"
              onClick={(event) => model.chooseFile(event.currentTarget.form!)}
            >
              Upload SVG
            </button>
            <input
              hidden
              type="file"
              accept=".svg,image/svg+xml"
              id="file"
              onChange={(event) => model.upload(event.currentTarget)}
            />
          </div>
          <textarea
            className="field font-mono text-[13px]"
            id="source"
            required
            placeholder={'<svg viewBox="0 0 24 24">…</svg>'}
            spellCheck={false}
            rows={8}
          />
          <p className="text-muted text-xs leading-5 mt-2">
            Use paths, groups or basic shapes up to 64 KB. Set fill or stroke to{" "}
            <code>currentColor</code> to enable the color picker. Registered icons last until you
            refresh the page.
          </p>
        </div>
        <p id="error" role="alert" className="text-red-500 empty:hidden">
          {state.error}
        </p>
        <button className="primary" type="submit">
          Register and preview
        </button>
      </form>
    </dialog>
  );
}

export function App({ model }: { model: Playground }) {
  const state = useSyncExternalStore(model.subscribe, model.snapshot);
  return (
    <div data-page="react">
      <Header model={model} state={state} />
      <main className="wrap pb-12">
        <div className="page-heading">
          <h1 className="font-bold tracking-[-0.04em] text-[32px]">Icon Playground</h1>
          <Frameworks model={model} state={state} />
        </div>
        <div className="workspace">
          <Gallery model={model} state={state} />
          <div className="contents md:grid min-w-0 gap-5">
            <Preview model={model} state={state} />
            <CodePanel model={model} state={state} />
          </div>
        </div>
      </main>
      <RegisterDialog model={model} state={state} />
    </div>
  );
}

export function mount(host: HTMLElement, model: Playground) {
  const root = createRoot(host);
  root.render(<App model={model} />);
  return () => root.unmount();
}
