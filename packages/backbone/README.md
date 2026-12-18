# @yukino.js/backbone

Backbone renders JSX into DOM nodes. It uses Preact's JSX declarations for tag attributes and native event types, and `@preact/signals-core` for reactive updates.

Set `jsx` to `"react-jsx"` or `"react-jsxdev"` and `jsxImportSource` to `"@yukino.js/backbone"` in `tsconfig.json`. Import public APIs from the package root.

```tsx
import { computed, Renderer, signal } from "@yukino.js/backbone";

const count = signal(0);
const label = computed(() => `Count ${count.value}`);
const renderer = new Renderer(document.body);
renderer.render(() => (
  <button aria-label={label} onClick={() => count.value++}>
    {count}
  </button>
));
```

Passing a signal directly updates that binding. Reading `.value` in the render callback tracks the whole callback. Use stable keys when reordering lists. Call `renderer.clear()` during teardown.

## Application lifecycle

```tsx
import { boot, State, View, type RouteLocation } from "@yukino.js/backbone";

interface Session {
  name: string;
}

class Page extends View<RouteLocation, Session> {
  protected render() {
    return (
      <main>
        <h1>{this.frame.state.select("name")}</h1>
        {this.props.route?.render(this.props)}
      </main>
    );
  }
}

const app = boot({
  root: "app",
  view: Page,
  state: new State<Session>({ name: "Ada" }),
  routes: {
    "/": { render: () => <p>Home</p> },
    "/notes": { render: (location) => <p>{location.get("filter", "all")}</p> },
  },
});

await app.whenReady();
app.state.patch({ name: "Grace" });
app.router.navigate("/notes", { params: { filter: "open" } });
await app.whenReady();
```

A view can initialize asynchronously in `init()`. Use `this.signal` to cancel work on teardown. Mount a child with `<this.Outlet view={ChildView} props={props} />`. Call `app.destroy()` when leaving the application.

## Breaking changes

| Previous API                                                 | Replacement                                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `frame.mountView`, `frame.unmountView`, `frame.get`          | `frame.mount`, `frame.unmount`, `frame.find`                                                      |
| `view.owner`, `context.owner`, `view.wrapAsync`              | `view.frame`, `context.frame`, `view.guardCallback`                                               |
| `capture(key, value, dispose, true)`                         | `capture(key, value, dispose, { lifetime: "render" })`                                            |
| `state.set`, `DataChange`                                    | `state.patch`, `StateChange`                                                                      |
| State and router `"changed"` event, `diff()`                 | `"change"` event, `lastChange` property                                                           |
| `router.notify()`, `Router.join`                             | `router.syncFromLocation()`, `joinPath`                                                           |
| Navigation `prevent`, `resolve`, `reject`                    | `defer`, `resume`, `cancel`                                                                       |
| `ServiceManager`, `ServiceManagerOptions`, `ServiceMetadata` | `ServiceClient`, `ServiceClientOptions`, `ServiceDefinition`                                      |
| `manager.get(target, true)`                                  | `client.request(target, { refresh: true })`                                                       |
| `metadata`, `cached`, `clear`, `cacheTtl`                    | `getDefinition`, `getCached`, `invalidate`, `cacheTtlMs`                                          |
| `Service.all`, `refresh`, `forEachResult`                    | `new ServiceQueue(client).batch([target], { refresh, onResult })`                                 |
| `guid`, `node`, `nodeId`, `inside`, `dispatch`, `toUrl`      | `uniqueId`, `resolveElement`, `ensureElementId`, `isWithin`, `dispatchCustomEvent`, `appendQuery` |
| `LRUCache` re-export                                         | Import directly from `lru-cache` if needed                                                        |

The package includes guides for [rendering](skills/yukino-backbone/references/rendering.md), [views and routing](skills/yukino-backbone/references/application.md), and [services](skills/yukino-backbone/references/services.md). The build copies these from the repository's `.agents/skills/yukino-backbone` directory.

## Verification

Run `pnpm check` for source type checking, lint, formatting, runtime tests with coverage, a build, and browser-only declaration tests for both JSX runtimes.
