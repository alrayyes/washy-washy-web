import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { Glob } from "bun";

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

interface Dependabot {
  updates: {
    "package-ecosystem": string;
    directory: string;
    groups?: Record<string, { "update-types"?: string[] }>;
  }[];
}

const dependabot = () => (read(".github/dependabot.yml") as Dependabot).updates;

test("every Dependabot entry groups its major updates", () => {
  for (const entry of dependabot()) {
    const majors = Object.values(entry.groups ?? {}).filter((group) =>
      group["update-types"]?.includes("major"),
    );
    expect(majors.length, `${entry["package-ecosystem"]} ${entry.directory}`).toBeGreaterThan(0);
  }
});

// Dependabot puts a dependency in the first group that matches it, so an
// untyped group takes its majors along with everything else.
test("no Dependabot group swallows a major update by default", () => {
  const untyped = dependabot().flatMap((entry) =>
    Object.entries(entry.groups ?? {})
      .filter(([, group]) => !group["update-types"])
      .map(([name]) => name),
  );
  expect(untyped).toEqual([]);
});

// Dependabot reads Dockerfiles, not a workflow's `container:`, so an image
// pinned in a workflow or a script is one nobody bumps (#561).
test("CI images are pinned only in Dockerfiles Dependabot reads", () => {
  const sources = [...new Glob(".github/workflows/*.yml").scanSync({ dot: true })].concat([
    ...new Glob("scripts/*.sh").scanSync(),
  ]);
  const strays = sources.filter(
    (path) =>
      path !== "scripts/test-hook-tool.sh" &&
      /@sha256:[0-9a-f]{64}/.test(readFileSync(path, "utf8")),
  );
  expect(strays).toEqual([]);

  const watched = dependabot()
    .filter((entry) => entry["package-ecosystem"] === "docker")
    .map((entry) => entry.directory)
    .sort();
  const stubs = [...new Glob("docker/*/Dockerfile").scanSync()]
    .map((path) => `/${dirname(path)}`)
    .sort();
  expect(watched).toEqual(stubs);
});
