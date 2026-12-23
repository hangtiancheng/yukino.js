import { htmlTagNames } from "html-tag-names";
import { mathmlTagNames } from "mathml-tag-names";
import { svgTagNames } from "svg-tag-names";
import { webNamespaces } from "web-namespaces";
import type { Child, Component, IntrinsicElements as Tags, Key } from "./jsx-types.js";
import { currentDocument } from "./document.js";
import { bindElement } from "./dom-bindings.js";
import type { JSX as PreactJSX } from "preact";
import { fragments, invocations, setKey } from "./dom-nodes.js";

export namespace JSX {
  export type CSSProperties = PreactJSX.CSSProperties;
  export type TargetedEvent<
    Target extends EventTarget,
    E extends Event = Event,
  > = PreactJSX.TargetedEvent<Target, E>;
  export type HTMLAttributes<T extends HTMLElement = HTMLElement> = PreactJSX.HTMLAttributes<T>;
  export type SVGAttributes<T extends SVGElement = SVGElement> = PreactJSX.SVGAttributes<T>;
  export type Element = Node;
  export type ElementType = keyof Tags | Component<never>;
  export type IntrinsicElements = Tags;
  export interface ElementChildrenAttribute {
    children: object;
  }
  export interface IntrinsicAttributes {
    key?: Key;
  }
}

const htmlTags = new Set(htmlTagNames);
const svgTags = new Set(
  svgTagNames.filter((tag) => tag === "svg" || tag === "image" || !htmlTags.has(tag)),
);
const mathTags = new Set(mathmlTagNames.filter((tag) => tag === "math" || !htmlTags.has(tag)));

export function Fragment(props: { children?: Child }): DocumentFragment {
  const document = currentDocument();
  const fragment = document.createDocumentFragment();
  // The same JSX children may be rendered again after a signal update.
  fragments.set(fragment, props.children);
  return fragment;
}

type DevMetadata = [isStaticChildren?: boolean, source?: unknown, self?: unknown];
interface JSXFactory {
  <Tag extends keyof Tags>(type: Tag, props: Tags[Tag], key?: Key, ...dev: DevMetadata): Element;
  <Props extends object>(
    type: Component<Props>,
    props: NoInfer<Props>,
    key?: Key,
    ...dev: DevMetadata
  ): Node;
}

function makeNode<Props extends object>(
  type: string | Component<Props>,
  props: Props,
  key?: Key,
): Node {
  const document = currentDocument();
  if ("key" in props && (typeof props.key === "string" || typeof props.key === "number")) {
    key = props.key;
  }
  if (typeof type === "function") {
    if (type === Fragment && key === undefined) return Fragment(props);
    const marker = document.createComment("");
    invocations.set(marker, { type, props });
    if (key !== undefined) setKey(marker, key);
    return marker;
  }

  const namespace = svgTags.has(type)
    ? webNamespaces.svg
    : mathTags.has(type)
      ? webNamespaces.mathml
      : undefined;
  const element = namespace
    ? document.createElementNS(namespace, type)
    : document.createElement(type);
  bindElement(element, props);
  if (key !== undefined) setKey(element, key);
  return element;
}

export const jsx = makeNode as JSXFactory;
export const jsxs = jsx;
export const jsxDEV = jsx;

// Automatic JSX transforms use this entry when an explicit key follows a spread.
export function createElement<Tag extends keyof Tags>(
  type: Tag,
  props: Tags[Tag],
  ...children: Child[]
): Element;
export function createElement<Props extends object>(
  type: Component<Props>,
  props: NoInfer<Props> & JSX.IntrinsicAttributes,
  ...children: Child[]
): Node;
export function createElement<Props extends object>(
  type: string | Component<Props>,
  props: Props,
  ...children: Child[]
): Node {
  if (!children.length) return makeNode(type, props);
  return makeNode(type, { ...props, children: children.length === 1 ? children[0] : children });
}
