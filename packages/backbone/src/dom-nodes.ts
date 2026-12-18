import type { ReadonlySignal } from "@preact/signals-core";
import type { Child, Key } from "./jsx-types.js";
import { isSignal } from "./reactivity.js";

export interface SignalRegion {
  readonly start: Comment;
  readonly end: Comment;
  source: ReadonlySignal<Child>;
}

const nodeKeys = new WeakMap<Node, Key>();
const textNodes = new WeakSet<Node>();
const regions = new WeakMap<Node, SignalRegion>();

function isChildList(child: Child): child is readonly Child[] {
  return Array.isArray(child);
}

export function childNodes(document: Document, content: Child): Node[] {
  const nodes: Node[] = [];
  const append = (child: Child): void => {
    if (isChildList(child)) {
      for (const nested of child) append(nested);
    } else if (isSignal(child)) {
      const start = document.createComment("");
      const end = document.createComment("");
      regions.set(start, { start, end, source: child });
      nodes.push(start, end);
    } else if (typeof child === "object" && child !== null) {
      if (child.nodeType === 11) {
        for (const nested of child.childNodes) nodes.push(nested);
      } else nodes.push(child);
    } else if (child != null && typeof child !== "boolean") {
      const text = document.createTextNode(String(child));
      textNodes.add(text);
      nodes.push(text);
    }
  };
  append(content);
  if (nodes.length > 1 && new Set(nodes).size !== nodes.length)
    throw new Error("A DOM node can only appear once among its siblings");
  return nodes;
}

export function getKey(node: Node): Key | undefined {
  return nodeKeys.get(node);
}

export function getSignalRegion(node: Node): SignalRegion | undefined {
  return regions.get(node);
}

export function isJSXText(node: Node): boolean {
  return textNodes.has(node);
}

export function setKey(node: Node, key: Key): void {
  nodeKeys.set(node, key);
}
