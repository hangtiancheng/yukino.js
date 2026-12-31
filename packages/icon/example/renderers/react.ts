import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { createIcon, icons } from "@yukino.js/icon/react";
import { iconLookup } from "../library";
import type { Preview } from "./index";

const lookup = iconLookup(icons, createIcon);

export function mount(host: HTMLElement): Preview {
  const root = createRoot(host);
  return {
    render(entry, size, color) {
      root.render(createElement(lookup(entry), { size, style: { color } }));
    },
    unmount: () => root.unmount(),
  };
}
