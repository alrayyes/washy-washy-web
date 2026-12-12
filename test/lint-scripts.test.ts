import { expect, test } from "bun:test";
import pkg from "../package.json";

// Biome only formats Markdown. Structure is markdownlint's, and #535 once
// dropped it from this script while CONTRIBUTING.md still promised it (#556).
test("lint:md runs markdownlint after Biome", () => {
  expect(pkg.scripts["lint:md"]).toBe("biome format . && markdownlint-cli2");
});
