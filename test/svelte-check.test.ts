import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// tsc and astro check never look inside a .svelte file (#557).
const read = (path: string) => readFileSync(path, "utf8");

test("the Svelte check fails on warnings", () => {
  const { scripts } = JSON.parse(read("package.json"));
  expect(scripts["check:svelte"]).toContain("svelte-check --fail-on-warnings");
});

test.each(["lefthook.yml", ".github/workflows/check.yml"])("%s runs the Svelte check", (path) => {
  // A whole `run:` line, so a commented-out step doesn't count.
  expect(read(path)).toMatch(/^\s*(- )?run: bun run check:svelte$/m);
});
