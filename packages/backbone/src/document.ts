import { computed as coreComputed } from "@preact/signals-core";
import type { ReadonlySignal, SignalOptions } from "@preact/signals-core";

let renderingDocument: Document | undefined;

export function withDocument<Result>(document: Document, factory: () => Result): Result {
  const previous = renderingDocument;
  renderingDocument = document;
  try {
    return factory();
  } finally {
    renderingDocument = previous;
  }
}

export function computed<Value>(
  read: () => Value,
  options?: SignalOptions<Value>,
): ReadonlySignal<Value> {
  const document = renderingDocument;
  return coreComputed(document ? () => withDocument(document, read) : read, options);
}

export function currentDocument(): Document {
  return renderingDocument ?? globalThis.document;
}
