# @yukino.js/promises-a-plus

This private package implements the [Promises/A+ contract](https://promisesaplus.com/) for study and testing. Use the workspace Node.js version for development. The compiled module requires Node.js 22 or later.

## Try it

From the package directory, run `pnpm build`. Save this example in an ES module beside the package manifest.

```js
import MyPromise from "./dist/src/my-promise.js";

const deferred = MyPromise.withResolvers();
const doubled = deferred.promise.then((value) => value * 2);
deferred.resolve(21);
console.log(await doubled); // 42
```

## Resolution and scheduling

The executor runs synchronously. Its first resolve or reject call wins, even when resolving with another pending promise. A thrown executor error rejects the promise if neither callback has run.

A promise starts pending and can settle once with a fulfillment value or rejection reason. Each `then(onFulfilled, onRejected)` returns a new promise. Handlers run in registration order via microtasks. Missing handlers forward the original outcome. A return value resolves the next promise and a thrown error rejects it. Returning that next promise itself rejects with a TypeError.

Resolution reads a foreign thenable's `then` once, calls it with the original receiver and honors its first callback. The next adoption step runs in a microtask to bound stack usage. This implementation does not track unhandled rejections or implement every native Promise feature.

## Other methods

- `catch` handles rejection. `finally` waits for cleanup and preserves the original result unless cleanup fails.
- `resolve`, `reject`, `try` and `withResolvers` create promises or expose their settlement callbacks.
- `all` and `allSettled` preserve input order. `race` takes the first settlement. `any` takes the first fulfillment or rejects with an ordered AggregateError.
- For an empty iterable, both collection methods fulfill with an empty array, `any` rejects and `race` stays pending.

## Verification

Run `pnpm test` to compile, run the local Node regression tests and execute the Promises/A+ suite through `src/test-adapter.ts`. Run `pnpm example` for handler ordering before and after settlement. Run `pnpm check` to include static checks.
