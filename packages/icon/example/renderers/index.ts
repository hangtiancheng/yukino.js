import type { IconData, icons } from "@yukino.js/icon";

export interface Entry {
  name: string;
  builtin?: keyof typeof icons;
  data: IconData;
  color?: string;
}

export interface Preview {
  update(size: number, color?: string): void;
  unmount(): void;
}

export type Mount = (host: HTMLElement, entry: Entry) => Preview;

export const renderers = {
  react: () => import("./react"),
  preact: () => import("./preact"),
  vue: () => import("./vue"),
  lit: () => import("./lit"),
  vanilla: () => import("./vanilla"),
};

export type Framework = keyof typeof renderers;
