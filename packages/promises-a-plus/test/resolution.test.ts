import assert from "node:assert/strict";
import { test } from "node:test";
import MyPromise from "../src/my-promise.js";

test("adopting a pending promise consumes both callbacks", async () => {
  const pending = MyPromise.withResolvers<number>();
  const adopted = new MyPromise<number>((resolve, reject) => {
    resolve(pending.promise);
    reject(new Error("late"));
    resolve(99);
    throw new Error("also late");
  });
  pending.resolve(42);
  assert.equal(await adopted, 42);
});

test("deep synchronous thenables resolve without consuming the stack", async () => {
  let value: unknown = 42;
  for (let i = 0; i < 20000; i++) {
    const child = value;
    value = {
      then(resolve: (result: unknown) => void) {
        resolve(child);
      },
    };
  }
  assert.equal(await MyPromise.resolve(value), 42);
});

test("combinators reject non-iterable array-like objects", async () => {
  const invalid = { length: 0 } as unknown as Iterable<number>;
  for (const method of [
    MyPromise.all,
    MyPromise.any,
    MyPromise.allSettled,
    MyPromise.race,
  ])
    await assert.rejects(Promise.resolve(method(invalid)), TypeError);
});
