import { createElement } from "@yukino.js/icon/vanilla";
import type { Preview } from "./index";

export function mount(host: HTMLElement): Preview {
  return {
    render(entry, size, color) {
      const svg = createElement(entry.data, { size });
      if (color) svg.style.color = color;
      host.replaceChildren(svg);
    },
    unmount: () => host.replaceChildren(),
  };
}
