import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

for (const name of readdirSync("packages")) {
  const dir = join("packages", name);
  if (!existsSync(join(dir, "package.json"))) continue;
  const pkg: Record<string, unknown> = JSON.parse(
    readFileSync(join(dir, "package.json"), "utf8"),
  );
  const icons =
    name === "icon"
      ? readdirSync(join(dir, "icons"))
          .filter((file) => file.endsWith(".svg"))
          .map((file) => file.slice(0, -4))
      : [];
  const files = new Set<string>();
  function verify(target: unknown): void {
    if (typeof target !== "string") {
      assert(target && typeof target === "object", `Invalid export in ${dir}`);
      for (const value of Object.values(target)) verify(value);
      return;
    }
    const variants = target.includes("*") ? icons : [""];
    assert(variants.length, `No files for ${target}`);
    for (const variant of variants) {
      const path = join(dir, target.replace("*", variant));
      assert(statSync(path).size > 0, `Empty export ${path}`);
      files.add(path);
    }
  }
  verify(pkg.exports);
  for (const field of ["main", "module", "types"]) verify(pkg[field]);
  if (Array.isArray(pkg.files) && pkg.files.includes("skills"))
    verify(`skills/yukino-${name}/SKILL.md`);
  console.log(pkg.name, files.size, "export and skill files verified");
}
