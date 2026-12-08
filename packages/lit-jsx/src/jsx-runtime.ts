import { noChange, type TemplateResult } from "lit";
import type { RefOrCallback } from "lit/directives/ref.js";
import type { StyleInfo } from "lit/directives/style-map.js";
import type {
  DOMAttributes,
  JSX as PreactJSX,
  TargetedEvent,
  UnpackSignal,
} from "preact";
import customElementRegistry from "./utils/custom-element-registry";
import createElement from "./core/create-element";
import { toTemplateResult } from "./utils/template-result";

type NativeEventProps<T extends Element> = {
  [EventName in keyof HTMLElementEventMap as `on${Capitalize<EventName>}`]?: (
    event: TargetedEvent<T, HTMLElementEventMap[EventName]>,
  ) => void;
};

// Keep aliases absent from Preact that were already exposed by lit-jsx.
type EventAlias =
  | Extract<keyof DOMAttributes<Element>, `on${string}`>
  | "onDoubleClick"
  | "onAfterPrint"
  | "onAnimationCancel"
  | "onBeforeMatch"
  | "onBeforePrint"
  | "onBeforeUnload"
  | "onContextLost"
  | "onContextRestored"
  | "onCueChange"
  | "onFullscreenChange"
  | "onFullscreenError"
  | "onGamepadConnected"
  | "onGamepadDisconnected"
  | "onHashChange"
  | "onLanguageChange"
  | "onMessageError"
  | "onPageHide"
  | "onPageReveal"
  | "onPageShow"
  | "onPageSwap"
  | "onPointerRawUpdate"
  | "onPopState"
  | "onSecurityPolicyViolation"
  | "onSelectionChange"
  | "onSelectStart"
  | "onSlotChange"
  | "onWebkitAnimationEnd"
  | "onWebkitAnimationIteration"
  | "onWebkitAnimationStart"
  | "onWebkitTransitionEnd";

type EventNameForAlias<Alias extends EventAlias> = Alias extends "onDoubleClick"
  ? "dblclick"
  : Alias extends `on${infer Name}`
    ? Lowercase<Name>
    : never;

type ReactEventProps<T extends Element> = {
  [
    Alias in EventAlias as EventNameForAlias<Alias> extends keyof HTMLElementEventMap
      ? Alias
      : never
  ]?: (
    event: TargetedEvent<
      T,
      HTMLElementEventMap[EventNameForAlias<Alias> & keyof HTMLElementEventMap]
    >,
  ) => void;
};

type EventProps<T extends Element> = NativeEventProps<T> & ReactEventProps<T>;

/**
 * The literal (non-index-signature) keys of `T`. Some elements — notably
 * `<form>` with its `[name: string]: any` — carry string index signatures,
 * and `keyof` then collapses to `string`, which would erase every key from
 * an `Omit<..., keyof T>`. Filtering the index keys keeps the Omit precise.
 */
type KnownKeys<T> = keyof {
  [
    K in keyof T as string extends K
      ? never
      : number extends K
        ? never
        : symbol extends K
          ? never
          : K
  ]: T[K];
};

/**
 * React-compatible widening of `value`/`defaultValue`: string-valued DOM
 * properties also accept numbers (and string arrays, for `<select multiple>`),
 * number-valued ones also accept strings. Elements without these properties
 * keep accepting anything through the index signature.
 */
type ValueProps<T extends Element> = {
  [K in Extract<keyof T, "value" | "defaultValue">]?: [Partial<T>[K]] extends [
    string | undefined,
  ]
    ? Partial<T>[K] | number | readonly string[] | null
    : [Partial<T>[K]] extends [number | undefined]
      ? Partial<T>[K] | string | null
      : Partial<T>[K];
};

type LitPropName =
  "children" | "key" | "ref" | "style" | "value" | "defaultValue";

// Reuse Preact's intrinsic attributes while keeping the bindings handled by Lit.
type NativeAttributes<TagName> =
  TagName extends keyof PreactJSX.IntrinsicElements
    ? {
        [
          K in keyof PreactJSX.IntrinsicElements[TagName] as K extends
            LitPropName | `on${string}` | "dangerouslySetInnerHTML"
            ? never
            : K
        ]: UnpackSignal<PreactJSX.IntrinsicElements[TagName][K]>;
      }
    : object;

type ElementProps<T extends Element, Attributes = object> = Omit<
  Partial<T>,
  LitPropName | keyof Attributes
> &
  Attributes &
  // An element's own declared `onXxx` properties (e.g. callback properties on
  // custom elements) win over the native event-handler spellings instead of
  // intersecting into an uncallable function type.
  Omit<EventProps<T>, KnownKeys<T>> &
  ValueProps<T> & {
    children?: unknown;
    ref?: RefOrCallback<T>;
    style?: Readonly<StyleInfo>;
    [property: string]: unknown;
  };

// eslint-disable-next-line @typescript-eslint/no-namespace -- TypeScript requires this namespace for automatic JSX runtime types.
export namespace JSX {
  export type Element = TemplateResult;

  export type ElementType =
    | keyof IntrinsicElements
    | ((props: never) => unknown)
    | (new (...args: never[]) => HTMLElement);

  export interface ElementChildrenAttribute {
    children: unknown;
  }

  export interface IntrinsicAttributes {
    key?: string | number;
    [property: string]: unknown;
  }

  export type IntrinsicElements = {
    [TagName in keyof HTMLElementTagNameMap]: ElementProps<
      HTMLElementTagNameMap[TagName],
      NativeAttributes<TagName>
    >;
  } & {
    [
      TagName in Exclude<
        keyof SVGElementTagNameMap,
        keyof HTMLElementTagNameMap
      >
    ]: ElementProps<SVGElementTagNameMap[TagName], NativeAttributes<TagName>>;
  } & {
    [TagName in keyof PreactJSX.IntrinsicMathMLElements]: ElementProps<
      MathMLElement,
      NativeAttributes<TagName>
    >;
  } & {
    [tagName: string]: ElementProps<HTMLElement>;
  };
}

type JSXResult<T> = T extends string | (new (...args: never[]) => HTMLElement)
  ? TemplateResult
  : T extends (...args: never[]) => infer Result
    ? typeof noChange extends Result
      ? TemplateResult | typeof noChange
      : TemplateResult
    : TemplateResult | typeof noChange;

// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
function jsx<T extends string | Function>(
  type: T,
  config: Record<string, unknown>,
): JSXResult<T>;
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
function jsx(
  type: string | Function,
  config: Record<string, unknown>,
): TemplateResult | typeof noChange {
  if (typeof type === "function") {
    if (type.prototype instanceof HTMLElement) {
      let tagName = customElementRegistry.get(type);
      if (!tagName) {
        const CustomElement = type as new () => HTMLElement;
        const element = new CustomElement();
        tagName = element.localName;
        customElementRegistry.set(type, tagName);
      }
      return createElement(tagName, config);
    }
    const value: unknown = type(config);
    // Lit needs the sentinel at the original part to keep its current DOM.
    return value === noChange ? noChange : toTemplateResult(value);
  }
  return createElement(type, config);
}

function jsxFragment(fragment: { children?: unknown }) {
  return Array.isArray(fragment.children)
    ? fragment.children
    : [fragment.children];
}

export { jsx, jsx as jsxs, jsx as jsxDEV, jsxFragment as Fragment };
