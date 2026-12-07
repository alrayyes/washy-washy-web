import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const code = readFileSync(
  new URL("../.github/workflows/dependabot-auto-merge.yml", import.meta.url),
  "utf8",
).replace(/^\s*#.*$/gm, "");

// pull_request_target holds secrets and a writable token, and the actor is
// whoever caused the event, so a fork's pull request can borrow Dependabot's.
test("only a Dependabot pull request from this repository reaches the job", () => {
  expect(code).toContain(
    "if: github.event.pull_request.user.login == 'dependabot[bot]' && github.event.pull_request.head.repo.full_name == github.repository\n",
  );
  expect(code).toMatch(/^permissions: \{\}$/m);
  expect(code).not.toContain("github.actor");
  expect(code).not.toContain("actions/checkout");
});
