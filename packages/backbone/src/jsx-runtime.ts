import { htmlTagNames } from "html-tag-names";
import { mathmlTagNames } from "mathml-tag-names";
import { svgTagNames } from "svg-tag-names";
import { webNamespaces } from "web-namespaces";
import type { Child, Component, IntrinsicElements as Tags, Key } from "./jsx-types.js";
import { currentDocument } from "./document.js";
import { bindElement } from "./dom-bindings.js";
import { childNodes, getSignalRegion, setKey } from "./dom-nodes.js";

export namespace JSX {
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
  for (const node of childNodes(document, props.children)) fragment.appendChild(node);
  return fragment;
}

export function jsx<Props extends object>(type: string, props: Props, key?: Key): Element;
export function jsx<Props extends object>(type: Component<Props>, props: Props, key?: Key): Node;
export function jsx<Props extends object>(
  type: string | Component<Props>,
  props: Props,
  key?: Key,
): Node;
export function jsx<Props extends object>(
  type: string | Component<Props>,
  props: Props,
  key?: Key,
): Node {
  const document = currentDocument();
  if ("key" in props && (typeof props.key === "string" || typeof props.key === "number")) {
    key = props.key;
  }
  if (typeof type === "function") {
    const content = type(props);
    // DOM results, including fragments, need no additional normalization.
    if (key === undefined && content && typeof content === "object" && "nodeType" in content)
      return content;
    const nodes = childNodes(document, content);
    const first = nodes[0];
    if (nodes.length === 1 && first) {
      if (key !== undefined) setKey(first, key);
      return first;
    }
    if (key !== undefined && first) {
      if (nodes.length !== 2 || getSignalRegion(first)?.end !== nodes[1]) {
        throw new Error("A keyed component must render a single DOM node");
      }
      setKey(first, key);
    }
    const fragment = document.createDocumentFragment();
    for (const node of nodes) fragment.appendChild(node);
    return fragment;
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

export const jsxs = jsx;
export const jsxDEV = jsx;

// Automatic JSX transforms use this entry when an explicit key follows a spread.
export function createElement<Props extends object>(
  type: string | Component<Props>,
  props: Props,
  ...children: Child[]
): Node {
  if (!children.length) return jsx(type, props);
  return jsx(type, { ...props, children: children.length === 1 ? children[0] : children });
}
