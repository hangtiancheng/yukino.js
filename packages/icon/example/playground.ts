import { HIcon, HMark, toSvg } from "@yukino.js/icon";
import { highlightCode, snippets, type CodeTab, type Token } from "./code";
import {
  builtinIcons,
  componentName,
  customIcon,
  customIcons,
  githubIcon,
  neutral,
  sample,
} from "./library";
import { renderers, type Entry, type Framework } from "./renderers";

export const frameworks = Object.keys(renderers) as Framework[];
export const tabs = ["usage", "data", "svg"] as const;
export const tabNames = { usage: "Usage", data: "icon-data.ts", svg: "SVG" };
export const labels = {
  react: "React",
  preact: "Preact",
  vue: "Vue",
  lit: "Lit",
  vanilla: "Vanilla",
};
export const glyphs = {
  theme: "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z",
  register: "M5 12h14M12 5v14",
  dots: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  reset: "M3 4v6h6M3 10a9 9 0 1 1 2 8",
  copy: "M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2",
  close: "m6 6 12 12M18 6 6 18",
};

export function themed(value: string | undefined, dark: boolean) {
  return value === neutral && dark ? "#f0f0fa" : value;
}

export interface State {
  framework: Framework;
  previewError: string;
  custom: Entry[];
  selected: Entry;
  size: number;
  color?: string;
  tab: CodeTab;
  dark: boolean;
  grid: boolean;
  tokens: Token[];
  copyLabel: string;
  error: string;
}

export type Playground = ReturnType<typeof createPlayground>;
export interface PageProps {
  model: Playground;
  state: State;
}

export function createPlayground(
  host: HTMLElement,
  switchFramework: (framework: Framework) => void,
) {
  const listeners = new Set<() => void>();
  let state: State = {
    framework: "react",
    previewError: "",
    custom: customIcons,
    selected: githubIcon,
    size: 160,
    color: githubIcon.color,
    tab: "usage",
    dark: false,
    grid: true,
    tokens: [],
    copyLabel: "Copy",
    error: "",
  };
  let revision = 0;
  let uploadId = 0;
  let copyTimer: number;
  let text = "";

  function notify(patch: Partial<State>) {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }

  function example() {
    return snippets(state.selected, state.framework, state.size, themed(state.color, state.dark));
  }

  function update(patch: Partial<State>) {
    const current = ++revision;
    state = { ...state, ...patch };
    text = example()[state.tab];
    notify({ tokens: [{ content: text }], copyLabel: "Copy" });
    void highlightCode(text, state.tab, state.framework, state.dark)
      .then((tokens) => {
        if (current === revision) notify({ tokens });
      })
      .catch(console.error);
  }

  function setTheme(dark: boolean) {
    document.documentElement.classList.toggle("dark", dark);
    const favicon = document.querySelector<HTMLLinkElement>("#favicon");
    if (favicon)
      favicon.href =
        "data:image/svg+xml," + encodeURIComponent(toSvg(dark ? HMark : HIcon, { size: 64 }));
    update({ dark });
  }

  async function copy() {
    const current = revision;
    let copyLabel = "Copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (current !== revision) return;
      const code = host.querySelector("#code");
      if (code) window.getSelection()?.selectAllChildren(code);
      copyLabel = "Copy manually";
    }
    if (current !== revision) return;
    notify({ copyLabel });
    clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => notify({ copyLabel: "Copy" }), 1600);
  }

  function download() {
    const link = document.createElement("a");
    const url = URL.createObjectURL(new Blob([example().svg], { type: "image/svg+xml" }));
    link.href = url;
    link.download = state.selected.filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function register(form: HTMLFormElement) {
    try {
      const { name, source } = fields(form);
      if (!name.value.trim()) throw new Error("Enter an icon name.");
      if (!source.value.trim()) throw new Error("Paste SVG code or upload a file.");
      const id = componentName(name.value.trim());
      if (
        [...builtinIcons, ...state.custom].some(
          (entry) => entry.name.toLowerCase() === id.toLowerCase(),
        )
      )
        throw new Error("This name is already registered. Choose another name.");
      const entry = customIcon(id, source.value);
      uploadId++;
      form.reset();
      form.closest("dialog")?.close();
      update({
        custom: [...state.custom, entry],
        selected: entry,
        color: entry.color,
        tab: "usage",
        error: "",
      });
      host.querySelector("#preview")?.scrollIntoView?.({ block: "nearest" });
    } catch (reason) {
      notify({ error: (reason as Error).message });
    }
  }

  function fields(form: HTMLFormElement) {
    return {
      name: form.querySelector<HTMLInputElement>("#icon-name")!,
      source: form.querySelector<HTMLTextAreaElement>("#source")!,
      file: form.querySelector<HTMLInputElement>("#file")!,
    };
  }

  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const id = ++uploadId;
    input.value = "";
    if (file.size > 64 * 1024) return notify({ error: "SVG files must be 64 KB or smaller." });
    const { name, source } = fields(input.form!);
    try {
      const original = source.value;
      const content = await file.text();
      if (id !== uploadId || source.value !== original) return;
      source.value = content;
      name.value ||= file.name.replace(/\.svg$/i, "").replace(/[ _]+/g, "-");
      notify({ error: "" });
    } catch {
      if (id === uploadId) notify({ error: "Could not read the SVG file." });
    }
  }

  setTheme(false);
  return {
    dispose() {
      uploadId++;
      revision++;
      clearTimeout(copyTimer);
      listeners.clear();
    },
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    switchFramework,
    setFramework: (framework: Framework) => update({ framework, previewError: "" }),
    setPreviewError: (previewError: string) => notify({ previewError }),
    toggleTheme: () => setTheme(!state.dark),
    toggleGrid: () => notify({ grid: !state.grid }),
    select: (selected: Entry) =>
      update({
        selected,
        color: selected.color,
        tab: selected.builtin && state.tab === "data" ? "usage" : state.tab,
      }),
    resize: (size: number) => update({ size }),
    recolor: (color: string) => update({ color }),
    reset: () => update({ size: 160, color: state.selected.color }),
    setTab: (tab: CodeTab) => update({ tab }),
    open() {
      notify({ error: "" });
      host.querySelector<HTMLDialogElement>("#dialog")!.showModal();
    },
    useSample(form: HTMLFormElement) {
      uploadId++;
      const { name, source } = fields(form);
      name.value ||= "MyGitHub";
      source.value = sample;
      notify({ error: "" });
    },
    chooseFile: (form: HTMLFormElement) => fields(form).file.click(),
    register,
    upload,
    copy,
    download,
  };
}
