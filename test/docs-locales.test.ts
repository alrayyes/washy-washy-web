import { expect, test } from "bun:test";
import { dirname } from "node:path";
import { Glob } from "bun";

const pages = (dir: string) => [...new Glob("*.md").scanSync(dir)].sort();

// The README promises /docs in every language, and nothing else notices a
// locale that falls a page behind (#558).
// Built from any page, not index.md: a locale missing that one must still fail.
const translated = [...new Glob("*/docs/*.md").scanSync("src/content/docs")].map(
  (path) => `src/content/docs/${dirname(path)}`,
);
const locales = [...new Set(translated), "src/content/docs-jive", "src/content/docs-linkedin"];

test.each(locales)("%s has every English docs page", (locale) => {
  expect(pages(locale)).toEqual(pages("src/content/docs/docs"));
});
