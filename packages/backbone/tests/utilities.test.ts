import { describe, expect, test, vi } from "vitest";
import { delay, guid, inside, joinPath, node, nodeId, parseUrl, toUrl } from "@yukino.js/backbone";

describe("DOM utilities", () => {
  test("resolves IDs in the matching document and skips occupied generated IDs", () => {
    const doc = document.implementation.createHTMLDocument();
    const parent = doc.createElement("main");
    const target = doc.createElement("p");
    const occupied = doc.createElement("p");
    const previous = Number(guid().slice("backbone-".length));
    occupied.id = `backbone-${previous + 1}`;
    parent.id = "parent";
    doc.body.append(parent);
    parent.append(target, occupied);

    const id = nodeId(target);
    expect(id).toBe(`backbone-${previous + 2}`);
    expect(nodeId(target)).toBe(id);
    expect(node(target)).toBe(target);
    expect(node(id, doc)).toBe(target);
    expect(node(id)).toBeNull();
    expect(inside(id, parent)).toBe(true);
    expect(inside(target, "parent")).toBe(true);
    expect(inside("missing", parent)).toBe(false);
    expect(inside(target, "missing")).toBe(false);
    expect(guid("test-")).toMatch(/^test-\d+$/);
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
    expect(toUrl("", { q: "search" })).toBe("?q=search");
    expect(toUrl("/?q=1&", { page: 2 })).toBe("/?q=1&page=2");
    expect(toUrl("/?q=1", { pinned: false })).toBe("/?q=1&pinned=false");
    expect(toUrl("/#fragment", { missing: undefined })).toBe("/#fragment");
    expect(joinPath("", "../..", "a")).toBe("../../a");
    expect(joinPath("/..", "a", "../")).toBe("/");
    expect(joinPath("//example.test", "assets")).toBe("//example.test/assets");
  });
});
