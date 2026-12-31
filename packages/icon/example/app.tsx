/** @jsxImportSource @yukino.js/lit-jsx */
import { nothing, render } from "lit";
import { createIcon, HIcon, HMark, Icon, icons } from "@yukino.js/icon/lit";
import { builtinIcons, frameworkIcons, githubIcon, iconLookup, palette } from "./library";
import {
  frameworks,
  glyphs,
  labels,
  tabs,
  tabNames,
  themed,
  type PageProps,
  createPlayground,
} from "./playground";
import {
  renderers,
  type Entry,
  type Framework,
  type Loaders,
  type Preview as Renderer,
} from "./renderers";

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
    <header className="bg-panel border-line border-b">
      <div className="wrap flex h-17 items-center justify-between">
        <div className="flex items-center gap-2.5 text-lg font-bold tracking-tight sm:text-xl">
          <span id="brand" className="size-9">
            <Brand size={36} />
          </span>{" "}
          Yukino Icons
        </div>
        <div className="flex items-center gap-3 text-sm font-medium sm:gap-5">
          <a
            className="hover:text-accent flex items-center gap-2"
            href="https://github.com/hangtiancheng/yukino.js/tree/main/packages/icon"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub repository"
          >
            <Icon icon={githubIcon.data} size={20} />
            <span className="max-[360px]:hidden">GitHub</span>
          </a>
          <div className="bg-line h-5 w-px" />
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
          title={key === "vanilla" ? "Vanilla JS" : undefined}
          onClick={() => model.switchFramework(key)}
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
    <aside className="panel grid min-w-0 gap-5 p-3.5 sm:p-5">
      <section>
        <h2>
          Built-in icons <span>{builtinIcons.length}</span>
        </h2>
        <div className="gallery grid-cols-4 md:grid-cols-2" id="builtin">
          {builtinIcons.map(tile)}
        </div>
      </section>
      <section className="border-line border-t pt-5">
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

function Preview({ model, state, preview }: PageProps & { preview: HTMLElement }) {
  const { selected, size, color, dark } = state;

  return (
    <section className="panel overflow-hidden max-md:row-start-1" id="preview">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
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
        {preview}
      </div>
      {state.previewError && (
        <p role="alert" className="px-5 pt-3 text-sm text-red-500">
          {state.previewError}
        </p>
      )}
      <div className="controls">
        <label className="size-control">
          Size
          <input
            id="size"
            className="min-w-18 flex-1"
            type="range"
            min={16}
            max={240}
            step={4}
            value={size}
            style={{ "--progress": ((size - 16) / 224) * 100 + "%" }}
            onInput={(event) => model.resize(event.currentTarget.valueAsNumber)}
          />
          <output id="pixels" htmlFor="size">
            {size} px
          </output>
        </label>
        <div className="flex items-center gap-2 sm:gap-4">
          Color
          <div id="palette" hidden={!color}>
            {palette.map((value) => (
              <button
                key={value}
                aria-label={themed(value, dark)}
                aria-pressed={value === color}
                style={{ "--swatch": themed(value, dark) }}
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
          className="tool gap-1.5 px-1.5"
          aria-label="Copy code"
          onClick={model.copy}
        >
          <Glyph name="copy" />
          <span className="max-[360px]:sr-only" aria-live="polite">
            {state.copyLabel}
          </span>
        </button>
      </div>
      <pre className="bg-code max-h-80 overflow-auto px-5 py-4 text-[13px] leading-6" tabIndex={0}>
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
        className="grid min-w-0 grid-cols-1 gap-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          model.register(event.currentTarget);
        }}
      >
        <div className="flex items-center justify-between">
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
          <div className="text-accent mb-2 flex flex-wrap items-center gap-2 font-medium max-sm:text-xs sm:gap-4">
            <label htmlFor="source" className="text-ink mr-auto font-semibold">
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
            className="field font-mono sm:text-[13px]"
            id="source"
            required
            placeholder={'<svg viewBox="0 0 24 24">…</svg>'}
            spellCheck={false}
            rows={8}
          />
          <p className="text-muted mt-2 text-xs leading-5">
            Use paths, groups or basic shapes up to 64 KB. Set fill or stroke to{" "}
            <code>currentColor</code> to enable the color picker. Registered icons last until you
            refresh the page.
          </p>
        </div>
        <p id="error" role="alert" className="wrap-anywhere text-red-500 empty:hidden">
          {state.error}
        </p>
        <button className="primary" type="submit">
          Register and preview
        </button>
      </form>
    </dialog>
  );
}

function App({ model, state, preview }: PageProps & { preview: HTMLElement }) {
  return (
    <div data-page={state.framework}>
      <Header model={model} state={state} />
      <main className="wrap pb-12">
        <div className="page-heading">
          <h1 className="text-[32px] font-bold tracking-[-0.04em]">Icon Playground</h1>
          <Frameworks model={model} state={state} />
        </div>
        <div className="workspace">
          <Gallery model={model} state={state} />
          <div className="contents min-w-0 gap-5 md:grid">
            <Preview model={model} state={state} preview={preview} />
            <CodePanel model={model} state={state} />
          </div>
        </div>
      </main>
      <RegisterDialog model={model} state={state} />
    </div>
  );
}

// Lit owns the page. A fresh child node isolates each framework's root and DOM bookkeeping.
export function mount(host: HTMLElement, loaders: Loaders = renderers) {
  const model = createPlayground(host, switchFramework);
  let preview = document.createElement("div");
  let active: Renderer | undefined;
  let request = 0;
  let previous: { entry: Entry; size: number; color?: string } | undefined;

  function refresh() {
    const state = model.snapshot();
    render(<App model={model} state={state} preview={preview} />, host);
    const { selected, size, dark } = state;
    const color = themed(state.color, dark);
    if (
      !active ||
      (previous?.entry === selected && previous.size === size && previous.color === color)
    )
      return;
    active.render(selected, size, color);
    previous = { entry: selected, size, color };
  }

  async function switchFramework(framework: Framework) {
    const id = ++request;
    if (active && framework === model.snapshot().framework) {
      if (model.snapshot().previewError) model.setPreviewError("");
      return;
    }
    try {
      const module = await loaders[framework]();
      if (id !== request) return;
      const next = document.createElement("div");
      next.dataset.renderer = framework;
      const renderer = module.mount(next);
      active?.unmount();
      active = renderer;
      preview = next;
      previous = undefined;
      model.setFramework(framework);
    } catch (error) {
      if (id !== request) return;
      model.setPreviewError(`Could not load ${labels[framework]}. Select it again to retry.`);
      console.error(error);
    }
  }

  const unsubscribe = model.subscribe(refresh);
  refresh();
  void switchFramework(model.snapshot().framework);
  return () => {
    request++;
    unsubscribe();
    model.dispose();
    active?.unmount();
    render(nothing, host);
  };
}
