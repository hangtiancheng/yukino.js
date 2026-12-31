import type { SVGProps } from "./types.js";

export function mergeClasses(...classes: unknown[]) {
  return [
    ...new Set(
      classes
        .filter((value) => typeof value === "string")
        .join(" ")
        .split(/\s+/)
        .filter(Boolean),
    ),
  ].join(" ");
}

export function hasA11yProp(props: SVGProps) {
  return Object.entries(props).some(
    ([key, value]) =>
      value != null && (key.startsWith("aria-") || key === "role" || key === "title"),
  );
}
