declare module "promises-aplus-tests" {
  interface Adapter {
    resolved?(value: unknown): PromiseLike<unknown>;
    rejected?(reason: unknown): PromiseLike<unknown>;
    deferred(): {
      promise: PromiseLike<unknown>;
      resolve(value: unknown): void;
      reject(reason?: unknown): void;
    };
  }

  function promisesAPlusTests(
    adapter: Adapter,
    options: { timeout: number },
    callback?: (error: Error | null) => void,
  ): void;

  export = promisesAPlusTests;
}
