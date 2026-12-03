---
name: yukino-backbone
description: >-
  Use when building, debugging, or reviewing code with @yukino.js/backbone,
  including migration from mx.js to DOM JSX, signal rendering, View and
  ViewFrame lifecycle, hash routing, shared State, and cached service requests.
---

# @yukino.js/backbone

`@yukino.js/backbone` is an ESM browser framework. JSX creates DOM nodes and
uses `@preact/signals-core` for reactivity. Import framework APIs from the
package root. The automatic JSX transform uses the `jsx-runtime` and
`jsx-dev-runtime` subpaths. When migrating from mx.js, express templates in TSX,
use native JSX event handlers, and import styles through the application's
bundler. Use `ViewFrame` for view ownership and typed `ServiceResponse` values
for request data.

Configure TypeScript to emit automatic JSX for this package.

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "@yukino.js/backbone",
    "strict": true,
    "skipLibCheck": true
  }
}
```

This browser configuration skips dependency declaration checks because the
current `lru-cache` declarations reference `NodeJS.Timeout`.

Use `boot` with a hash route table for an application or `new Renderer(element)`
to render directly into a container. When a standalone mount needs a view
lifecycle, construct a `ViewFrame` and call `mountView`.

```tsx
import { boot } from "@yukino.js/backbone";

const app = boot({
  root: "app",
  routes: {
    "/": { render: () => <main>Home</main> },
    "/notes": {
      render: (location) => <main>{location.get("filter", "all")}</main>,
    },
  },
});
await app.whenReady();
app.router.navigate("/notes", { params: { filter: "open" } });
```

Use `app.destroy()`, `frame.destroy()`, or `renderer.clear()` when the
corresponding owner is torn down.

## References

- Read [rendering](references/rendering.md) for signal granularity, DOM identity, JSX bindings, namespaces, and forms.
- Read [application](references/application.md) for mounting, view cleanup, hash navigation, and shared state.
- Read [services](references/services.md) for request registration, cache behavior, ordering, and cancellation.

## Working in the package repository

`src/index.ts` defines the public API. Use the corresponding source files and
tests cited in each reference when changing behavior. Run `pnpm test`,
`pnpm typecheck`, `pnpm lint`, and `pnpm format:check` for repository checks.
`pnpm build` emits Rolldown ESM bundles and TypeScript declarations into `dist/`.
The build copies this skill from `.agents/skills/yukino-backbone/` into the
package's `skills/yukino-backbone/` directory. Maintain the source skill and its
references in `.agents/skills/`. `pnpm pack` runs the build and includes the copy.
