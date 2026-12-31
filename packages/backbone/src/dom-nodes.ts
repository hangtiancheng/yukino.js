import type { ReadonlySignal } from "@preact/signals-core";
import type { Invocation } from "./component.js";
import type { Child, Key } from "./jsx-types.js";
import { isSignal } from "./reactivity.js";

export interface Region {
  readonly start: Comment;
  readonly end: Comment;
  source: ReadonlySignal<Child> | Invocation;
}

export const fragments = new WeakMap<object, Child>();
export const invocations = new WeakMap<object, Invocation>();
const nodeKey = Symbol("key");
const jsxText = Symbol("text");
interface JSXNode extends Node {
  [nodeKey]?: Key;
  [jsxText]?: boolean;
}

export function createText(document: Document, value: string | number | bigint): Node {
  const text: JSXNode = document.createTextNode(String(value));
  text[jsxText] = true;
  return text;
}
const regions = new WeakMap<Node, Region>();

export function createRegion(document: Document, source: Region["source"]): Region {
  const start = document.createComment("");
  const region = { start, end: document.createComment(""), source };
  regions.set(start, region);
  return region;
}

function isChildList(child: Child): child is readonly Child[] {
  return Array.isArray(child);
}

export function childNodes(document: Document, content: Child): Node[] {
  const nodes: Node[] = [];
  let supplied: Set<Node> | undefined;
  function appendNode(node: Node) {
    // Small JSX sibling lists fit in the output array. Bound linear scans for
    // longer lists, where duplicate detection must stay linear overall.
    if (nodes.length >= 8) supplied ??= new Set(nodes);
    if (supplied ? supplied.has(node) : nodes.includes(node))
      throw new Error("A DOM node can only appear once among its siblings");
    supplied?.add(node);
    nodes.push(node);
  }
  const append = (child: Child): void => {
    if (isChildList(child)) {
      for (const nested of child) append(nested);
    } else if (isSignal(child)) {
      const { start, end } = createRegion(document, child);
      nodes.push(start, end);
    } else if (typeof child === "object" && child !== null) {
      if (!("nodeType" in child)) throw new Error("Virtual JSX requires vaporMode");
      const invocation = child.nodeType === 8 && invocations.get(child);
      if (invocation) {
        const { start, end } = createRegion(document, invocation);
        const key = getKey(child);
        if (key !== undefined) setKey(start, key);
        nodes.push(start, end);
      } else if (child.nodeType === 11 && fragments.has(child)) {
        append(fragments.get(child));
      } else if (child.nodeType === 11) {
        for (const nested of child.childNodes) appendNode(nested);
      } else appendNode(child);
    } else if (child != null && typeof child !== "boolean") {
      nodes.push(createText(document, child));
    }
  };
  append(content);
  return nodes;
}

export function getKey(node: JSXNode): Key | undefined {
  return node[nodeKey];
}

export function getRegion(node: Node): Region | undefined {
  return node.nodeType === 8 ? regions.get(node) : undefined;
}

export function isJSXText(node: JSXNode): boolean {
  return node[jsxText] === true;
}

export function setKey(node: JSXNode, key: Key): void {
  node[nodeKey] = key;
}
