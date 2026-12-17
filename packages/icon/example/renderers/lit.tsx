/** @jsxImportSource @yukino.js/lit-jsx */
import { createRoot } from "@yukino.js/lit-jsx";
import { createIcon, icons } from "@yukino.js/icon/lit";
import type { Mount } from "./index";

export const mount: Mount = (host, { builtin, data }) => {
  const Graphic = builtin ? icons[builtin] : createIcon(data);
  const root = createRoot(host);
  return {
    update: (size, color) => root.render(<Graphic size={size} style={{ color }} />),
    unmount: () => root.unmount(),
  };
};
