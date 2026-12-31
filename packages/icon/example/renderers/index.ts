import type { IconData, icons } from "@yukino.js/icon";

export interface Entry {
  name: string;
  filename: string;
  builtin?: keyof typeof icons;
  data: IconData;
  color?: string;
}

export const renderers = {
  react: () => import("./react"),
  preact: () => import("./preact"),
  vue: () => import("./vue"),
  lit: () => import("./lit"),
  vanilla: () => import("./vanilla"),
};

export type Framework = keyof typeof renderers;

export interface Preview {
  render(entry: Entry, size: number, color?: string): void;
  unmount(): void;
}

export type Loaders = Record<Framework, () => Promise<{ mount(host: HTMLElement): Preview }>>;
