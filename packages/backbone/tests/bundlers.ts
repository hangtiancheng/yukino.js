import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, createServer } from "vite";
import type { InlineConfig } from "vite";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";
import { Renderer, createElement, type Component } from "@yukino.js/backbone";
import webpack from "webpack";
import backbone from "@yukino.js/backbone/react";
import BackbonePlugin from "@yukino.js/backbone/webpack";

interface WebpackStats {
  hasErrors(): boolean;
  toString(options: { errors: boolean }): string;
}

const root = await mkdtemp(join(tmpdir(), "backbone-"));
const entry = join(root, "Page.tsx");
const config: InlineConfig = {
  root,
  configFile: false,
  logLevel: "error",
  plugins: [backbone()],
};
try {
  const scope = join(root, "node_modules/@yukino.js");
  await mkdir(scope, { recursive: true });
  await symlink(process.cwd(), join(scope, "backbone"), "dir");
  const source = `import {useSignal} from "@yukino.js/backbone";
    export function Page({initial}: {initial:number}) {
      const count = useSignal(initial);
      return <button onClick={()=>count.value++}>{count}</button>
    }`;
  await writeFile(entry, source);
  await writeFile(
    join(root, "main.tsx"),
    `import { Renderer } from "@yukino.js/backbone";
     import { Page } from "./Page";
     new Renderer(document.body).render(<Page initial={5} />);`,
  );
  const server = await createServer({
    ...config,
    server: { middlewareMode: true, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const main = await server.transformRequest("/main.tsx");
    assert.ok(main);
    assert.doesNotMatch(main.code, /import\.meta\.hot\.(accept|dispose)\(/);
    const transformed = await server.transformRequest("/Page.tsx");
    assert.ok(transformed);
    assert.match(transformed.code, /import\.meta\.hot\.accept\(/);
    assert.match(transformed.code, /useSignal:count/);
    assert.doesNotMatch(transformed.code, /React\.createElement/);

    // Execute both ESM revisions using the built runtime. Only the HMR transport is simulated.
    await writeFile(
      join(root, "client.mjs"),
      `
      const data = {};
      let save;
      export function createHotContext() {
        save?.(data);
        return {data, accept(){}, dispose(callback){save=callback}, invalidate(){throw Error("unexpected reload")} };
      }
    `,
    );
    async function load(code: string, name: string): Promise<unknown> {
      const path = join(root, name + ".mjs");
      await writeFile(
        path,
        code.replace("/@vite/client", "./client.mjs").replaceAll("/@fs/", "file:///"),
      );
      return import(pathToFileURL(path).href);
    }
    const dom = new JSDOM();
    const globals = globalThis as { document?: Document };
    globals.document = dom.window.document;
    const renderer = new Renderer(document.body);
    try {
      const { Page } = (await load(transformed.code, "initial")) as {
        Page: Component<{ initial: number }>;
      };
      renderer.render(createElement(Page, { initial: 5 }));
      const button = document.querySelector("button");
      assert.ok(button);
      button.click();
      assert.equal(button.textContent, "6");
      await writeFile(entry, source.replace("{count}</button>", "edited {count}</button>"));
      server.moduleGraph.invalidateAll();
      const revision = await server.transformRequest("/Page.tsx");
      assert.ok(revision);
      await load(revision.code, "revision");
      await renderer.whenReady();
      assert.equal(document.querySelector("button"), button);
      assert.equal(button.textContent, "edited 6");
    } finally {
      renderer.clear();
      dom.window.close();
      delete globals.document;
    }
  } finally {
    await server.close();
  }

  const built = (await build({
    ...config,
    build: { write: false, lib: { entry, formats: ["es"], fileName: "app" } },
  })) as { output: { code: string }[] }[];
  const js = built[0]!.output[0]!.code;
  assert.match(js, /button/);
  assert.doesNotMatch(js, /useSignal:count|import\.meta\.hot|React\.createElement/);
  for (const mode of ["development", "production"] as const) {
    const dev = mode === "development";
    const filename = mode + ".js";
    const stats = await new Promise<WebpackStats | undefined>((resolve, reject) => {
      webpack(
        {
          context: root,
          mode,
          entry,
          devtool: false,
          output: { path: root, filename, library: { type: "module" }, module: true },
          plugins: [
            new BackbonePlugin(),
            ...(dev ? [new webpack.HotModuleReplacementPlugin()] : []),
          ],
        },
        (error: Error | null, stats: WebpackStats | undefined) =>
          error ? reject(error) : resolve(stats),
      );
    });
    assert.ok(stats);
    assert.ok(!stats.hasErrors(), stats.toString({ errors: true }));
    const output = await readFile(join(root, filename), "utf8");
    assert.equal(output.includes("useSignal:count"), dev);
    assert.match(output, /button/);
    assert.doesNotMatch(output, /React\.createElement/);
  }

  // Execute both production backends. Router JSX is already compiled inside
  // the package, so this also exercises resolution across the package boundary.
  const app = join(root, "app.tsx");
  await writeFile(
    app,
    `
    import { Renderer, useSignal } from "@yukino.js/backbone";
    import { MemoryRouter, Routes, Route } from "@yukino.js/backbone/router";
    import { create } from "@yukino.js/backbone/store";
    import { useSWR, QueryClient } from "@yukino.js/backbone/swr";
    const store = create(() => ({name: "start"}));
    const client = new QueryClient();
    client.setQueryData(["message"],"cached");
    function Page() {
      const count=useSignal(0);
      const name=store(s=>s.name);
      const {data}=useSWR("message",async()=>"remote",{client, staleTime:Infinity});
      const props={onClick:()=>{count.value++;store.setState({name:"end"})}};
      return <button {...props} key="button">{name}{count}{data}</button>;
    }
    export function mount(root) {
      const renderer = new Renderer(root);
      const tree=<MemoryRouter><Routes><><Route path="/" element={<Page/>}/></></Routes></MemoryRouter>;
      renderer.render(tree);
      return {renderer, direct: tree.nodeType === 8};
    }
  `,
  );
  for (const vaporMode of [false, true]) {
    const viteBuild = (await build({
      ...config,
      plugins: [backbone({ vaporMode })],
      build: { write: false, lib: { entry: app, formats: ["es"], fileName: "app" } },
    })) as { output: { code: string }[] }[];
    const viteFile = join(root, "vite-" + vaporMode + ".mjs");
    await writeFile(viteFile, viteBuild[0]!.output[0]!.code);
    const filename = "webpack-" + vaporMode + ".mjs";
    const stats = await new Promise<WebpackStats | undefined>((resolve, reject) => {
      webpack(
        {
          context: root,
          mode: "production",
          entry: app,
          devtool: false,
          optimization: { minimize: false },
          output: { path: root, filename, library: { type: "module" }, module: true },
          plugins: [new BackbonePlugin({ vaporMode })],
        },
        (err: Error | null, result: WebpackStats | undefined) =>
          err ? reject(err) : resolve(result),
      );
    });
    assert.ok(stats);
    assert.ok(!stats.hasErrors(), stats.toString({ errors: true }));
    for (const path of [viteFile, join(root, filename)]) {
      const output = await readFile(path, "utf8");
      assert.equal(output.includes("Use a ref for DOM nodes in vaporMode"), vaporMode, path);
      const dom = new JSDOM();
      const globals = globalThis as { document?: Document };
      globals.document = dom.window.document;
      try {
        const { mount } = await import(pathToFileURL(path).href);
        const { renderer, direct } = mount(document.body);
        assert.equal(direct, !vaporMode, path);
        const button = document.querySelector("button");
        assert.ok(button, path);
        assert.equal(button.textContent, "start0cached", path);
        button.click();
        await renderer.whenReady();
        assert.equal(document.querySelector("button"), button, path);
        assert.equal(button.textContent, "end1cached", path);
        renderer.clear();
        assert.equal(document.body.childNodes.length, 0);
      } finally {
        dom.window.close();
        delete globals.document;
      }
    }
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
