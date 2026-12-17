import $ from "jquery";
import { createElement, icons } from "@yukino.js/icon/vanilla";
import type { Mount } from "./index";

export const mount: Mount = (host, { builtin, data }) => {
  const $host = $(host);
  const $svg = $(createElement(builtin ? icons[builtin] : data));
  $host.empty().append($svg);
  return {
    update(size, color) {
      $svg.attr({ width: size, height: size }).css("color", color ?? "");
    },
    unmount: () => $host.empty(),
  };
};
