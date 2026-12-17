/** @jsxImportSource preact */
import { render } from "preact";
import { createIcon, icons } from "@yukino.js/icon/preact";
import type { Mount } from "./index";

export const mount: Mount = (host, { builtin, data }) => {
  const Graphic = builtin ? icons[builtin] : createIcon(data);
  return {
    update: (size, color) => render(<Graphic size={size} style={{ color }} />, host),
    unmount: () => render(null, host),
  };
};
