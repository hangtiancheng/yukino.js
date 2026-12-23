import { html, type TemplateResult } from "lit";
import {
  isCompiledTemplateResult,
  isTemplateResult,
} from "lit/directive-helpers.js";

// Each CommonJS entry bundles this module separately.
const wrappedValue = Symbol.for("@yukino.js/lit-jsx/component-value");

export function toTemplateResult(value: unknown): TemplateResult {
  if (isTemplateResult(value) && !isCompiledTemplateResult(value)) {
    return value;
  }

  return Object.assign(html`${value}`, { [wrappedValue]: value });
}

/** Expose a component's original value to JSX child processing. */
export function unwrapTemplateResult(value: unknown): unknown {
  return typeof value === "object" && value !== null && wrappedValue in value
    ? value[wrappedValue]
    : value;
}
