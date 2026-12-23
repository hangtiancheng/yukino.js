import { h, render } from "vue";
import { createIcon, icons } from "@yukino.js/icon/vue";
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
