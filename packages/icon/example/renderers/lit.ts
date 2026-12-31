import { nothing, render } from "lit";
import { createIcon, icons } from "@yukino.js/icon/lit";
import { iconLookup } from "../library";
import type { Preview } from "./index";

const lookup = iconLookup(icons, createIcon);

export function mount(host: HTMLElement): Preview {
  return {
    render(entry, size, color) {
      render(lookup(entry)({ size, style: { color } }), host);
    },
    unmount: () => render(nothing, host),
  };
}
