# @yukino.js/hooks

Typed React hooks for state, timing, browser APIs, async work, layout and media.
[Browse all examples](./src/playground/catalog.ts) or [trace each hook to its source](./SOURCES.md).

## Installation

```sh
pnpm add @yukino.js/hooks react@19 react-router@7
```

Web apps also need a matching version of React DOM. React and React Router are peers.
Only `useUrlState` needs a router provider. The package includes ESM, CommonJS and declarations for both formats.

## Usage

```tsx
import { useState } from "react";
import { useDebouncedValue, useRequest } from "@yukino.js/hooks";

function Search({ search }: { search: (query: string) => Promise<string> }) {
  const [input, setInput] = useState("");
  const query = useDebouncedValue(input, 300);
  const { run, loading, data, error } = useRequest(search);

  return (
    <>
      <input value={input} onChange={(event) => setInput(event.target.value)} />
      <button
        disabled={loading || !query || query !== input}
        onClick={() => run(query)}
      >
        Search
      </button>
      <output>{error ? String(error) : data}</output>
    </>
  );
}
```

`useRequest` starts on demand. Use `run` in event handlers or await `runAsync` to receive the result or rejection.
Only the latest request can update state. Calling `cancel` discards outstanding results.
For network cancellation, pass a signal to your service with `useTask` or `usePageSignal`.

Use `useMemoizedFn` for stable callbacks. The older names `useMemorizedFn` and `usePersistFn` are aliases.
See [URL state](./src/use-url-state/README.md) for router setup.

## Development

Run commands from `packages/hooks` after installing dependencies at the workspace root.

| Command                                       | Purpose                                                                                |
| --------------------------------------------- | -------------------------------------------------------------------------------------- |
| `pnpm dev`                                    | Open the searchable playground. Press / to search and Escape to close the mobile menu. |
| `pnpm example:build` / `pnpm example:preview` | Build or preview the playground in `dist-vite`.                                        |
| `pnpm storybook` / `pnpm storybook:build`     | Develop or build stories in `storybook-static`.                                        |
| `pnpm format` / `pnpm format:check`           | Write or verify Prettier formatting and Tailwind class order.                          |
| `pnpm lint` / `pnpm lint:fix`                 | Run ESLint and React hook rules or apply available fixes.                              |
| `pnpm typecheck`                              | Check source, tests, stories and tool configuration.                                   |
| `pnpm test` / `pnpm test:watch`               | Run Vitest once or in watch mode.                                                      |
| `pnpm build`                                  | Build the library in `dist` before packing.                                            |
| `pnpm check`                                  | Verify formatting, lint, types, tests and the library build.                           |
| `pnpm run ci`                                 | Run checks and build both demo sites.                                                  |
| `pnpm clean`                                  | Remove generated output directories.                                                   |
