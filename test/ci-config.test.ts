import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

interface Workflow {
  jobs: Record<string, { steps: { run?: string; env?: Record<string, string> }[] }>;
}

const read = (path: string) => Bun.YAML.parse(readFileSync(path, "utf8"));

// astro.config.mjs uploads the bundle analysis during the build, and only logs
// when it has no token, so the job stays green without one (#564).
test("the CI build step gets the Codecov token", () => {
  const { jobs } = read(".github/workflows/check.yml") as Workflow;
  const build = jobs.check?.steps.find((step) => step.run === "bun run build");
  expect(build?.env?.CODECOV_TOKEN).toBe("${{ secrets.CODECOV_TOKEN }}");
});
