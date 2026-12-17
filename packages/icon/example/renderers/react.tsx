/** @jsxImportSource react */
import { createRoot } from "react-dom/client";
import { createIcon, icons } from "@yukino.js/icon/react";
import type { Mount } from "./index";

export const mount: Mount = (host, { builtin, data }) => {
  const Graphic = builtin ? icons[builtin] : createIcon(data);
  const root = createRoot(host);
  return {
    update: (size, color) => root.render(<Graphic size={size} style={{ color }} />),
    unmount: () => root.unmount(),
  };
};
