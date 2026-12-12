import { expect, test } from "bun:test";
import { Glob } from "bun";

const pages = (dir: string) => [...new Glob("*.md").scanSync(dir)].sort();

// The README promises /docs in every language, and nothing else notices a
// locale that falls a page behind (#558).
const locales = [
  ...[...new Glob("*/docs/index.md").scanSync("src/content/docs")].map(
    (path) => `src/content/docs/${path.replace("/index.md", "")}`,
  ),
  "src/content/docs-jive",
  "src/content/docs-linkedin",
];

test.each(locales)("%s has every English docs page", (locale) => {
  expect(pages(locale)).toEqual(pages("src/content/docs/docs"));
});
