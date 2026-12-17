import type { SVGProps } from "./types.js";

export function mergeClasses(...classes: (string | undefined)[]) {
  return [...new Set(classes.join(" ").split(/\s+/).filter(Boolean))].join(" ");
}

export function hasA11yProp(props: SVGProps) {
  return Object.entries(props).some(
    ([key, value]) =>
      value != null && (key.startsWith("aria-") || key === "role" || key === "title"),
  );
}
