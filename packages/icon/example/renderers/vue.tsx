/** @jsxImportSource vue */
import { render } from "vue";
import { createIcon, icons } from "@yukino.js/icon/vue";
import type { Mount } from "./index";

export const mount: Mount = (host, { builtin, data }) => {
  const Graphic = builtin ? icons[builtin] : createIcon(data);
  return {
    update: (size, color) => render(<Graphic size={size} style={{ color }} />, host),
    unmount: () => render(null, host),
  };
};
