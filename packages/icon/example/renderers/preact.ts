import { h, render } from "preact";
import { createIcon, icons } from "@yukino.js/icon/preact";
import { iconLookup } from "../library";
import type { Preview } from "./index";

const lookup = iconLookup(icons, createIcon);

export function mount(host: HTMLElement): Preview {
  return {
    render(entry, size, color) {
      render(h(lookup(entry), { size, style: { color } }), host);
    },
    unmount: () => render(null, host),
  };
}
