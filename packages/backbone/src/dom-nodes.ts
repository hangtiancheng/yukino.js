import type { ReadonlySignal } from "@preact/signals-core";
import type { Invocation } from "./component.js";
import type { Child, Key } from "./jsx-types.js";
import { isSignal } from "./reactivity.js";

export interface Region {
  readonly start: Comment;
  readonly end: Comment;
  source: ReadonlySignal<Child> | Invocation;
}

export const fragments = new WeakMap<Node, Child>();
export const invocations = new WeakMap<Node, Invocation>();
const nodeKeys = new WeakMap<Node, Key>();
const textNodes = new WeakSet<Node>();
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
  let first: Node | undefined;
  let supplied: Set<Node> | undefined;
  function appendNode(node: Node) {
    if (!first) first = node;
    else if (first === node || supplied?.has(node))
      throw new Error("A DOM node can only appear once among its siblings");
    else (supplied ??= new Set()).add(node);
    nodes.push(node);
  }
  const append = (child: Child): void => {
    if (isChildList(child)) {
      for (const nested of child) append(nested);
    } else if (isSignal(child)) {
      const { start, end } = createRegion(document, child);
      nodes.push(start, end);
    } else if (typeof child === "object" && child !== null) {
      const invocation = invocations.get(child);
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
      const text = document.createTextNode(String(child));
      textNodes.add(text);
      nodes.push(text);
    }
  };
  append(content);
  return nodes;
}

export function getKey(node: Node): Key | undefined {
  return nodeKeys.get(node);
}

export function getRegion(node: Node): Region | undefined {
  return regions.get(node);
}

export function isJSXText(node: Node): boolean {
  return textNodes.has(node);
}

export function setKey(node: Node, key: Key): void {
  nodeKeys.set(node, key);
}
