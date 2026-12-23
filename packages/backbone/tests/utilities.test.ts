import { describe, expect, test, vi } from "vitest";
import {
  delay,
  uniqueId,
  isWithin,
  joinPath,
  resolveElement,
  ensureElementId,
  parseUrl,
  appendQuery,
} from "@yukino.js/backbone";

describe("DOM utilities", () => {
  test("resolves IDs in the matching document and skips occupied generated IDs", () => {
    const doc = document.implementation.createHTMLDocument();
    const parent = doc.createElement("main");
    const target = doc.createElement("p");
    const occupied = doc.createElement("p");
    const previous = Number(uniqueId().slice("backbone-".length));
    occupied.id = `backbone-${previous + 1}`;
    parent.id = "parent";
    doc.body.append(parent);
    parent.append(target, occupied);

    const id = ensureElementId(target);
    expect(id).toBe(`backbone-${previous + 2}`);
    expect(ensureElementId(target)).toBe(id);
    expect(resolveElement(target)).toBe(target);
    expect(resolveElement(id, doc)).toBe(target);
    expect(resolveElement(id)).toBeNull();
    expect(isWithin(id, parent)).toBe(true);
    expect(isWithin(target, "parent")).toBe(true);
    expect(isWithin("missing", parent)).toBe(false);
    expect(isWithin(target, "missing")).toBe(false);
    expect(uniqueId("test-")).toMatch(/^test-\d+$/);
  });
});

test("resolves delay after the requested time", async () => {
  vi.useFakeTimers();
  try {
    const done = vi.fn();
    const waiting = delay(10).then(done);
    await vi.advanceTimersByTimeAsync(9);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await waiting;
    expect(done).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

describe("URL utilities", () => {
  test("parses queries, preserves fragments and normalizes relative paths", () => {
    expect(parseUrl("?q=hello&&empty").path).toBe("");
    expect(parseUrl("?q=hello&&empty").params).toEqual({ q: "hello", empty: "" });
    expect(parseUrl("#section").params).toEqual({});
    expect(appendQuery("", { q: "search" })).toBe("?q=search");
    expect(appendQuery("/?q=1&", { page: 2 })).toBe("/?q=1&page=2");
    expect(appendQuery("/?q=1", { pinned: false })).toBe("/?q=1&pinned=false");
    expect(appendQuery("/#fragment", { missing: undefined })).toBe("/#fragment");
    expect(joinPath("", "../..", "a")).toBe("../../a");
    expect(joinPath("/..", "a", "../")).toBe("/");
    expect(joinPath("//example.test", "assets")).toBe("//example.test/assets");
  });
});
