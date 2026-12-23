import { ref } from "lit/directives/ref.js";
import { Directive, directive, type ChildPart } from "lit/directive.js";
import { html, mathml, svg, unsafeStatic } from "lit/static-html.js";
import type { StaticValue } from "lit/static-html.js";
import { styleMap } from "lit/directives/style-map.js";
import { spread } from "../directives/spread";
import { selectValue } from "../directives/select-value";
import { parseProps, parseChildren } from "../utils/element-utils";
import { unwrapTemplateResult } from "../utils/template-result";
import {
  defaultElementRegistry,
  resolveNamespace,
  sharedNamespaceTags,
  type ElementNamespace,
} from "./element-registry";
import type { ElementRegistry } from "../types";

let elementOverrides: ElementRegistry = Object.create(null);
export function assignElements(overrides: {
  [tag: string]: string | StaticValue;
}) {
  Object.assign(
    elementOverrides,
    Object.fromEntries(
      Object.entries(overrides).map(([tag, value]) => [
        tag,
        typeof value === "string" ? unsafeStatic(value) : value,
      ]),
    ),
  );
}
export function resetElements() {
  elementOverrides = Object.create(null);
}

const EMPTY_STYLES = {};

const NO_CHILD_EXPRESSION_TAGS = new Set(["textarea", "template"]);

// Lit caches static templates by their strings. Keep otherwise identical
// HTML, SVG and MathML templates distinct.
const SVG_SPACING = unsafeStatic("  ");
const MATHML_SPACING = unsafeStatic("   ");

const contextualElement = directive(
  class extends Directive {
    render(build: (parent?: Element) => ReturnType<typeof html>) {
      return build();
    }

    update(part: ChildPart, [build]: Parameters<this["render"]>) {
      const parent = part.parentNode;
      return build(
        parent?.nodeType === Node.ELEMENT_NODE
          ? (parent as Element)
          : undefined,
      );
    }
  },
);

type ElementConfig = {
  children?: unknown;
  ref?: Parameters<typeof ref>[0];
  style?: Parameters<typeof styleMap>[0];
  key?: unknown;
  [property: string]: unknown;
};

export default function createElement(
  type: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  { children, ref: elementRef, style, key, ...props }: ElementConfig = {},
) {
  const overrides = elementOverrides;
  const nativeTag = overrides[type] ?? defaultElementRegistry[type];
  const tagName = window.customElements.get(type)
    ? unsafeStatic(type)
    : (nativeTag ?? overrides.default ?? defaultElementRegistry.default);
  const tag = tagName._$litStatic$;
  const isNative = nativeTag !== undefined;

  if (sharedNamespaceTags.has(tag)) {
    return html`${contextualElement((parent) => build(resolveNamespace(tag, parent)))}`;
  }
  return build(resolveNamespace(tag));

  function build(namespace: ElementNamespace) {
    if (namespace === "html" && tag === "select") {
      // `value`/`defaultValue` are applied by `selectValue` *after* the option
      // children commit — assigning them via `spread` in the opening tag would
      // run before any option exists and silently select nothing.
      const { value, defaultValue, ...selectProps } = props;
      return html`<${tagName} ${ref(elementRef)} ${spread(parseProps(selectProps, isNative, namespace))} style=${styleMap(style ?? EMPTY_STYLES)}>${parseChildren(children, overrides)}${selectValue(value, defaultValue)}</${tagName}>`;
    }
    if (namespace === "html" && NO_CHILD_EXPRESSION_TAGS.has(tag)) {
      const elementProps =
        tag === "textarea" ? withTextChildrenAsValue(children, props) : props;
      return html`<${tagName} ${ref(elementRef)} ${spread(parseProps(elementProps, isNative, namespace))} style=${styleMap(style ?? EMPTY_STYLES)}></${tagName}>`;
    }
    const bindings = spread(parseProps(props, isNative, namespace));
    const childNodes = parseChildren(children, overrides);
    if (namespace === "svg" && tag !== "svg") {
      return svg`<${tagName}${SVG_SPACING}${ref(elementRef)} ${bindings} style=${styleMap(style ?? EMPTY_STYLES)}>${childNodes}</${tagName}>`;
    }
    if (namespace === "mathml" && tag !== "math") {
      return mathml`<${tagName}${MATHML_SPACING}${ref(elementRef)} ${bindings} style=${styleMap(style ?? EMPTY_STYLES)}>${childNodes}</${tagName}>`;
    }
    return html`<${tagName} ${ref(elementRef)} ${bindings} style=${styleMap(style ?? EMPTY_STYLES)}>${childNodes}</${tagName}>`;
  }
}

/**
 * React treats a `<textarea>`'s text children as its initial value. lit-html
 * cannot render child expressions inside `<textarea>` (the HTML parser treats
 * everything there as raw text), so text children are forwarded through the
 * `defaultValue` property instead, preserving user edits and form reset.
 * Explicit `value`/`defaultValue` props win.
 */
function withTextChildrenAsValue(
  children: unknown,
  props: Record<string, unknown>,
) {
  if (props.value != null || props.defaultValue != null) return props;
  const text = childrenAsText(children);
  return text === undefined ? props : { ...props, defaultValue: text };
}

function childrenAsText(children: unknown): string | undefined {
  const value = unwrapTemplateResult(children);
  const childList = Array.isArray(value) ? value : [value];
  let text: string | undefined;
  for (const item of childList) {
    const child = unwrapTemplateResult(item);
    if (child == null || typeof child === "boolean") continue;
    if (typeof child !== "string" && typeof child !== "number") {
      return undefined;
    }
    text = text === undefined ? String(child) : text + String(child);
  }
  return text;
}
