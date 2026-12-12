import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

interface Job {
  if?: string;
  needs?: string | string[];
  steps: { id?: string; run?: string; if?: string; uses?: string }[];
}

const { jobs } = Bun.YAML.parse(
  readFileSync(new URL("../.github/workflows/check.yml", import.meta.url), "utf8"),
) as { jobs: Record<string, Job> };

// Runs the deciding step as GitHub would (`bash -e`), against a stub git.
function decide(files: string[], event = "pull_request", git?: string) {
  const step = jobs.changes?.steps.find((s) => s.id === "diff");
  const dir = mkdtempSync(join(tmpdir(), "changes-step-"));
  const stub = git ?? `printf '%s\\n' ${files.map((file) => `'${file}'`).join(" ")}`;
  writeFileSync(join(dir, "git"), `#!/bin/sh\n${stub}\n`, { mode: 0o755 });
  const output = join(dir, "output");
  writeFileSync(output, "");
  const { exitCode } = Bun.spawnSync(["bash", "-e", "-c", step?.run ?? "exit 127"], {
    env: {
      ...process.env,
      PATH: `${dir}:${process.env.PATH}`,
      EVENT: event,
      BASE: "base",
      GITHUB_OUTPUT: output,
    },
  });
  return { exitCode, output: readFileSync(output, "utf8").trim() };
}

describe("which pull requests run the site checks", () => {
  test.each([
    [["README.md"]],
    [["CONTRIBUTING.md", "AGENTS.md", "LICENSE"]],
    [["docs/notes/one.md"]],
  ])("not one touching only %p", (files) => {
    expect(decide(files).output).toBe("site=false");
  });

  test.each([
    // The /changelog page and the footer version are built from it.
    [["CHANGELOG.md"]],
    [["src/content/docs/docs/index.md"]],
    [["README.md", "src/lib/webmcp.ts"]],
    [[".github/workflows/check.yml"]],
    [["public/docs/media/shot.webp"]],
  ])("one touching %p", (files) => {
    expect(decide(files).output).toBe("site=true");
  });

  test.each(["push", "workflow_dispatch"])("everything on %s", (event) => {
    expect(decide(["README.md"], event).output).toBe("site=true");
  });

  test("a failed diff fails the step", () => {
    expect(decide([], "pull_request", "exit 1").exitCode).not.toBe(0);
  });
});

describe("the jobs that are skipped", () => {
  // `!= 'false'` and `!cancelled()`: a broken `changes` job must run them,
  // because GitHub counts a skipped required check as passed.
  test.each(["e2e", "lighthouse", "semgrep"])("%s", (name) => {
    expect(jobs[name]?.needs).toBe("changes");
    expect(jobs[name]?.if).toBe("${{ !cancelled() && needs.changes.outputs.site != 'false' }}");
  });

  test("reports still passes, and assembles nothing without their results", () => {
    expect(jobs.reports?.needs).toContain("changes");
    // A timed-out job is `cancelled`, not `failure`.
    expect(jobs.reports?.if).toContain("!contains(needs.*.result, 'failure')");
    expect(jobs.reports?.if).toContain("!contains(needs.*.result, 'cancelled')");
    const assemble = jobs.reports?.steps.filter(
      (s) => s.uses?.includes("download-artifact") || s.run?.includes("assemble-reports"),
    );
    expect(assemble?.map((s) => s.if)).toEqual([
      "needs.changes.outputs.site != 'false'",
      "needs.changes.outputs.site != 'false'",
    ]);
  });
});
