import { rolldown } from "rolldown";
import { test, expect } from "vitest";

async function bundleComponent(entry: string, component: string) {
  const id = process.cwd() + "/consumer.js";
  const bundle = await rolldown({
    input: id,
    external: [/^(react|preact|vue|@yukino\.js\/lit-jsx)(\/|$)/],
    onLog(level, log, forward) {
      if (log.code !== "MODULE_LEVEL_DIRECTIVE") forward(level, log);
    },
    plugins: [
      {
        name: "test-consumer",
        resolveId(source) {
          if (source === id) return id;
        },
        load(source) {
          if (source === id) return `export { ${component} } from "@yukino.js/icon/${entry}"`;
        },
      },
    ],
  });
  try {
    const { output } = await bundle.generate({ format: "esm" });
    return output.filter((file) => file.type === "chunk");
  } finally {
    await bundle.close();
  }
}
test.each(["react", "preact", "vue", "lit"])(
  "%s only pulls in its own runtime and selected icon",
  async (framework) => {
    const chunks = await bundleComponent(framework, "HMark");
    expect(chunks).toHaveLength(1);
    const chunk = chunks[0]!;
    const runtime = framework === "lit" ? "@yukino.js/lit-jsx" : framework;
    expect(chunk.imports).toContain(runtime + "/jsx-runtime");
    for (const id of chunk.imports)
      expect(id === runtime || id.startsWith(runtime + "/")).toBe(true);
    expect(chunk.code).toContain("h-mark");
    expect(chunk.code).not.toMatch(
      /h-icon|r-mark|r-icon|fast-xml-parser|XMLParser|Unsupported element/,
    );
  },
);
test.each(["react", "preact"])(
  "%s dynamic entry leaves paths in separately loadable chunks",
  async (framework) => {
    const chunks = await bundleComponent(framework + "/dynamic", "DynamicIcon");
    const entry = chunks.find((c) => c.isEntry)!;
    expect(entry.dynamicImports.length).toBeGreaterThanOrEqual(4);
    expect(entry.code).not.toContain("#61DAFB");
    expect(chunks.some((c) => c.isDynamicEntry && c.code.includes("#61DAFB"))).toBe(true);
  },
);
