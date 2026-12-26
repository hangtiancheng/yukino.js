import MyPromise from "./my-promise.js";

const adapter = {
  resolved: (value: unknown) => MyPromise.resolve(value),
  rejected: (reason: unknown) => MyPromise.reject(reason),
  deferred: () => {
    let resolve: ((value: unknown) => void) | undefined;
    let reject: ((reason?: unknown) => void) | undefined;
    const promise = new MyPromise<unknown>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    if (resolve === undefined || reject === undefined) {
      throw new Error(
        "Deferred promise must have resolve and reject functions",
      );
    }
    return {
      promise,
      resolve,
      reject,
    };
  },
};

export default adapter;
