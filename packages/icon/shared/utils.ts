import { entities } from "./consts";
import { IconNode } from "./types";

/**
 * Converts any value to a string via `String(value)` semantics.
 *
 * @param {unknown} value - The value to convert.
 * @returns {string} String representation of `value`.
 * @throws {TypeError} If `value` cannot be converted to a primitive/string.
 *
 * @example
 * asString("hi");             // "hi"
 * asString(42);               // "42"
 * asString(-0);               // "0"
 * asString(1.5);              // "1.5"
 * asString(NaN);              // "NaN"
 * asString(Infinity);         // "Infinity"
 * asString(1e21);             // "1e+21"
 * asString(1e-7);             // "1e-7"
 * asString(0.1 + 0.2);        // "0.30000000000000004"
 * asString(10n);              // "10"
 * asString(true);             // "true"
 * asString(undefined);        // "undefined"
 * asString(null);             // "null"
 * asString(Symbol("id"));     // "Symbol(id)"
 *
 * @example
 * asString([]);                       // ""
 * asString([1, 2]);                   // "1,2"
 * asString([null, undefined]);        // ","
 * asString({});                       // "[object Object]"
 * asString(() => {});                 // "() => {}"
 * asString(/a/g);                     // "/a/g"
 * asString(new Number(1));            // "1"
 * asString(new String("a"));          // "a"
 * asString(new Boolean(false));       // "false"
 * asString(new Date(0));              // "Thu Jan 01 1970 00:00:00 GMT+0000 (Coordinated Universal Time)"
 *
 * @example
 * asString({ toString: () => "custom" });                  // "custom"
 * asString({ toString: () => 1 });                         // "1"
 * asString({ toString: undefined, valueOf: () => 42 });    // "42"
 * asString({ toString: () => ({}), valueOf: () => 7 });    // "7"
 * asString({ [Symbol.toPrimitive]: (hint) => hint });      // "string"
 *
 * @example
 * asString(Object.create(null));                              // throws TypeError
 * asString({ toString: () => ({}), valueOf: () => ({}) });    // throws TypeError
 * asString({ [Symbol.toPrimitive]: () => ({}) });             // throws TypeError
 */
export function asString(value: unknown) {
  return String(value);
}

function isObject(value: unknown) {
  return value !== null && typeof value === "object";
}

export function isDefined<T = unknown>(value: T | null | undefined) {
  return value !== null && value !== undefined;
}

export function escapeAttribute(value: string) {
  value.replace(/[&<>"']/g, (char) => entities[char as keyof typeof entities]);
}

export function buildDOMNode([
  tagName,
  attributes,
  children = [],
]: IconNode): string {
  return `
  <${tagName} ${Object.entries(attributes)

    .filter(([_key, value]) => isDefined(value))

    .map(
      ([attrName, value]) => `${attrName}=${escapeAttribute(asString(value))}`,
    )

    .join(" ")}>

  ${children.map((child) => buildDOMNode(child)).join("")}

  </${tagName}>
  `;
}

/**
 * Merges classes into a single string
 *
 * @param {array} classes
 * @returns {string} A string of classes
 */
export function mergeClasses(...classes: (string | null | undefined)[]) {
  return [
    ...new Set(
      classes
        .filter((cls) => typeof cls === "string")
        .map((cls) => cls.split(/\s+/).filter(Boolean))
        .flat(),
    ),
  ].join(" ");
}

function hasOwnProperty(obj: Record<string, unknown>, prop: string) {
  return Object.prototype.hasOwnProperty.call(obj, prop);
}

function isA11yProp(prop: string) {
  return prop.startsWith("aria-") || prop === "role" || prop === "title";
}

export function hasA11yProp(
  props?: Record<string, unknown> | null | undefined,
) {
  if (!isObject(props)) {
    return false;
  }

  for (const prop in props) {
    if (
      hasOwnProperty(props, prop) &&
      isA11yProp(prop) &&
      isDefined(props[prop])
    ) {
      return true;
    }
  }
  return false;
}
