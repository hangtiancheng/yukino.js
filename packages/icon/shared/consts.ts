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

export const defaultReactAttributes = {
  xmlns: 'http://www.w3.org/2000/svg',
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export const entities = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
} as const;

const DEFAULT_BRAND_NAME = "yukino";

// [a-zA-Z_] 以字母或 _ 开头
// (?:[\w-]*\w)? 中间可以使用字母、数字、_ 或 -
// 不允许以 - 结尾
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
