# Keyed DOM benchmark

Use the production builds from [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark). The Backbone fixture is `frameworks/keyed/lark-mvc`. It caches each row's JSX element, binds a signal to its label and a computed signal to its class, and maps the row list in another computed signal. These results describe that usage pattern. A component that recreates all of its JSX on every update will also pay the cost of constructing the proposed DOM tree.

## Reproduce locally

Run the following from `packages/backbone` with Node.js, pnpm, npm and Git available. Set `BENCHMARK` to the benchmark checkout. The commands pin the fixture revision. Override it with `REVISION` only after checking the fixture paths and entry point. The example creates a disposable copy of the tracked benchmark files and keeps the checkout untouched. The fixture at revision `b1b9f73` still uses the former `boot` API. Only its entry point needs adapting to `Renderer`. Keep its app, data generator, styles and event handlers intact.

```sh
set -eu
pnpm build
BACKBONE="$PWD"
BENCHMARK="${BENCHMARK:-$HOME/github/js-framework-benchmark}"
RUN="$(mktemp -d)"
echo "Benchmark directory $RUN"
git -C "$BENCHMARK" archive "${REVISION:-b1b9f73}" css server webdriver-ts \
  frameworks/keyed/lark-mvc frameworks/keyed/react-hooks frameworks/keyed/vue | tar -x -C "$RUN"
cd "$RUN"
(cd server && npm ci --ignore-scripts)
(cd webdriver-ts && npm ci --ignore-scripts && npm run compile)
for app in react-hooks vue; do
  (cd "frameworks/keyed/$app" && npm ci && npm run build-prod)
done
(
  cd frameworks/keyed/lark-mvc
  cat > src/boot.tsx <<'TSX'
import { Renderer } from "@yukino.js/backbone";
import { App } from "./app";

new Renderer(document.getElementById("main")!).render(<App />);
TSX
  npm install "file:$BACKBONE"
  npm run build-prod
)
(cd server && npm start)
```

In another terminal, go to the printed benchmark directory and set `CHROME` to the Chrome executable. The driver uses Puppeteer for timings and Playwright for identity checks. Use the same Chrome binary, machine, CPU settings and sample counts for every framework. For comparisons across Backbone revisions, rebuild the fixture after building each revision and save the results separately. The benchmark server can display a missing version for a local npm link. Record the actual source revision alongside the results.

```sh
cd webdriver-ts
node dist/isKeyed.js --headless --chromeBinary "$CHROME" --framework keyed/lark-mvc
node dist/benchmarkRunner.js --headless --chromeBinary "$CHROME" --nothrottling \
  --count 5 --framework keyed/lark-mvc keyed/react-hooks keyed/vue \
  --benchmark 01_ 02_ 03_ 04_ 05_ 06_ 07_ 08_ 09_
node dist/benchmarkRunner.js --headless --chromeBinary "$CHROME" --nothrottling \
  --count 3 --framework keyed/lark-mvc keyed/react-hooks keyed/vue \
  --benchmark 21_ 22_ 25_
```

To measure the optional virtual DOM backend, repeat the build in a second temporary copy. Add the plugin to the copy's `frameworks/keyed/lark-mvc/vite.config.ts`, leaving its existing `base` and `build` settings intact.

```ts
import { defineConfig } from "vite";
import backbone from "@yukino.js/backbone/react";

export default defineConfig({
  plugins: [backbone({ vaporMode: true })],
  base: "/frameworks/keyed/lark-mvc/dist/",
  build: { rolldownOptions: { output: { minify: true } } },
});
```

Use `"jsxImportSource": "@yukino.js/backbone/vdom"` for type checking that variant. The plugin sets the runtime import for Vite's own JSX transform.

Compare the medians under `webdriver-ts/results`. CPU results include total duration, script and paint in milliseconds. The driver takes ten extra samples for selection. Memory results use `measureUserAgentSpecificMemory()` after GC, in MiB. For faster sampling, use a Chrome launcher with `--enable-blink-features=ForceEagerMeasureMemory` for every memory run.

## Regression checks

`pnpm check` runs deterministic assertions for node identity, operation counts, subscription lifetimes and text updates. The tests avoid timing thresholds because DOM layout, paint and garbage collection vary between machines.
