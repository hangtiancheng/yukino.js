export const defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": 2,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
} as const;

export const entities = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
} as const;

const DEFAULT_BRAND_NAME = "yukino";

// Start with a letter or underscore and allow internal hyphens.
const BRAND_NAME_PATTERN = /^[a-zA-Z_](?:[\w-]*\w)?$/;

let brandName = DEFAULT_BRAND_NAME;

export function getBrandName() {
  return brandName;
}

export function setBrandName(next: string) {
  if (typeof next !== "string" || !BRAND_NAME_PATTERN.test(next)) {
    throw new Error(`Invalid brandName: ${next}`);
  }
  brandName = next;
}

export function getClassNamePrefix() {
  return `${brandName}-`;
}
