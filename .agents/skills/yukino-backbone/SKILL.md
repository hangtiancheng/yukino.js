---
name: yukino-backbone
description: >-
  Use when building, debugging, or reviewing code with @yukino.js/backbone,
  including migration from mx.js to DOM JSX, function components, hooks,
  Preact Signals, routing, Zustand stores, HMR, SWR and cached service requests.
---

# @yukino.js/backbone

`@yukino.js/backbone` is an ESM browser framework. JSX mounts function components and DOM nodes. The renderer
uses `@preact/signals-core` for reactivity. Import framework APIs from the
package root. The automatic JSX transform uses the `jsx-runtime` and
`jsx-dev-runtime` subpaths. When migrating from mx.js, express templates in TSX,
use native JSX event handlers, and import styles through the application's
bundler. Use a `Renderer` per root and call `renderer.clear()` on teardown.

Configure TypeScript to emit automatic JSX for this package.

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "@yukino.js/backbone",
    "strict": true
  }
}
```

Use Vite 8 or webpack 5 for the optional bundler integrations. Both automatic JSX entry points support browser-only TypeScript projects with
dependency declaration checks enabled.

Use `new Renderer(element).render(<App />)` for function components. Import
`RouterProvider` and router factories or declarative routes from
`@yukino.js/backbone/router`. Use `@yukino.js/backbone/store` for standalone
or bound Zustand stores. Import `useSWR` from `@yukino.js/backbone/swr` for shared queries.
Import `ServiceClient` and `ServiceQueue` from `@yukino.js/backbone/service` for registered requests.

```tsx
import { Renderer } from "@yukino.js/backbone";
import { createHashRouter, RouterProvider } from "@yukino.js/backbone/router";

const router = createHashRouter([
  { path: "/", Component: () => <main>Home</main> },
]);
const renderer = new Renderer(document.getElementById("app")!);
renderer.render(<RouterProvider router={router} />);
```

Call `renderer.clear()` and `router.dispose()` at teardown.

## References

- Read [rendering](references/rendering.md) for signal granularity, DOM identity, JSX bindings, namespaces, and forms.
- Read [application](references/application.md) for mounting, effect cleanup, data and declarative routing, and stores.
- Read [services](references/services.md) for request registration, cache behavior, ordering, and cancellation.

## Working in the package repository

Check `src/index.ts` and the entry points in `package.json` for public APIs. Use the corresponding source files and
tests cited in each reference when changing behavior. Run `pnpm check` for source checks, coverage,
and browser type tests against the built package.
`pnpm build` emits Rolldown ESM bundles and TypeScript declarations into `dist/`.
The build copies this skill from `.agents/skills/yukino-backbone/` into the
package's `skills/yukino-backbone/` directory. Maintain the source skill and its
references in `.agents/skills/`. `pnpm pack` runs the build and includes the copy.
