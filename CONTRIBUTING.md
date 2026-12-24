# Contributing

See [`dev-docs/`](dev-docs/) for a deeper look at the architecture and how
this repo relates to `washy-washy-cli` and the shared
`@washy-washy/core`/`@washy-washy/pdf` packages. What follows here is what
you need to actually get a checkout running.

## Toolchain

- [Bun](https://bun.sh/) 1.4.5, [TypeScript](https://www.typescriptlang.org/) 6.0.3.

```sh
bun install
```

[gitleaks](https://github.com/gitleaks/gitleaks) runs from the image
`docker/gitleaks/Dockerfile` pins, so Docker has to be running. It
scans the staged changes on every commit and the whole history on every push,
and CI scans the whole history again on every pull request.

Claude Code sessions in this repo get Svelte's own [MCP server](https://svelte.dev/docs/ai/overview) (`.mcp.json`, `AGENTS.md`) — Svelte/SvelteKit documentation lookup and static analysis for any Svelte component work.

## Pinned overrides

`package.json` pins `@react-pdf/renderer` to 4.9.0 under `overrides`, whatever `@washy-washy/pdf` asks for. Leave it alone unless you've read this.

`@washy-washy/pdf` depends on an exact `@react-pdf/renderer` that pulls in the `@react-pdf/pdfkit` fork. The fork was chosen for the CLI, where plain `pdfkit` breaks inside a `bun build --compile` executable. This site runs in a real browser, and the fork's browser build throws `Standard font "Helvetica" is not registered` on the first render, because nothing calls `registerStdFonts()`. Version 4.9.0 depends on plain `pdfkit`, which has no such requirement.

Before you bump the override, or drop it, check what the new version depends on:

```sh
npm view @react-pdf/renderer@<version> dependencies
```

Removing the override reproduces the crash in `bun test --conditions=browser` (`test/webmcp.test.ts`, the `washy_export_pdf` tests), so that run is the guard. Keep this section while the override stands, and delete it with the override.

## The `ws` override

The `ws` override is 8.23.0 because `miniflare`, under `wrangler`, pins the vulnerable 8.21.0 exactly. Drop it once a `wrangler` release asks for a patched `ws` and `bun audit` stays clean without it.

## Architecture

Static Astro site (`output: "static"`), deployed to Cloudflare Workers as
static assets with no Worker script and no server-side code
(`wrangler.jsonc`) — everything client-side, including the active chart,
machine config and every filter, lives in the visitor's own `localStorage`
and never reaches a server.

- The sheet viewer, config editor and machine editor are Svelte islands
  (`client:load`) inside otherwise-static Astro pages. Each sets
  `data-hydrated="true"` once its listeners are attached — the e2e suite
  waits on that flag rather than racing hydration, and any Playwright script
  driving the page (`scripts/capture-docs-media.ts` included) should do the
  same.
- `/docs` is [Starlight](https://starlight.astro.build/), mounted at a
  subpath alongside the app's own pages rather than owning the site root —
  its content lives one directory deeper than Starlight's own default
  (`src/content/docs/docs/`, not `src/content/docs/`) specifically so pages
  land under `/docs/...` (see `astro.config.mjs`).
- `scripts/serve-dist.ts` stands in for `astro preview`/`astro dev` in both
  the e2e suite and `scripts/capture-docs-media.ts`: both daemonize and exit
  immediately once up, which reads as a crash to anything expecting a
  foreground server. It's also the more honest test — a plain static file
  server is what Cloudflare actually serves.
- Cache and compression headers come from Cloudflare, so a file server can't
  test them. `public/_headers` sets `no-cache` for everything and a year-long
  `immutable` lifetime for `/_astro/*`. `e2e/delivery.spec.ts` and the
  Lighthouse run use `wrangler dev` (ports 4322 and 4321), which applies that
  file and compresses the way the edge does. `astro.config.mjs` puts the
  stylesheet (about 7 KB compressed) inside each page, so it never blocks first
  paint.
- Unknown URLs get `src/pages/404.astro`, served with a 404 status because `wrangler.jsonc` sets `assets.not_found_handling` to `"404-page"`. Starlight's own 404 route is off (`disable404Route`), or it would build the same file. The file server in `scripts/serve-dist.ts` doesn't read that setting, so `e2e/not-found.spec.ts` runs against `wrangler dev`.
- `@washy-washy/pdf` is dynamically imported only when a download button is
  clicked (`SheetViewer.svelte`'s `handleDownloadPhone`/`handleDownloadPrint`/`handleDownloadCard`), never
  on page load or a filter change — filtering never triggers a render nobody
  asked for.

## Building and testing

```sh
bun run build       # astro build, static output to dist/
bun run check        # astro check, type-checks .astro files
bun run check:svelte # svelte-check, type and compiler warnings in .svelte files
bun run typecheck    # tsc --noEmit, everything else
bun run test          # bun:test, unit tests under test/
bun run test:e2e     # Playwright, against a real astro build
bun run lighthouse   # Category scores plus cache, latency and render-blocking insights, see lighthouserc.cjs
bun run docs:media   # Regenerate the /docs page screenshots; commit the result by hand
bun run readme:shots # Capture the README's release screenshots into screenshots/ (not committed)
```

## Linting and hooks

```sh
bun run lint         # biome check .
bun run lint:fix     # biome check --write .
bun run lint:md       # biome format + markdownlint-cli2
bun run lint:yaml     # biome format
bun run lint:prose    # vale, error-level only, needs Docker
scripts/lint-ltex.sh  # LTeX grammar and spelling, needs Docker
```

Biome also rejects skipped tests, exports from test files and functions with a
cognitive complexity over 15. The one `overrides` entry in `biome.json` that
turns the complexity rule off lists the files that were over when it went on.
Delete a file from it once it's fixed, and never add one.

A `feat:`, `fix:`, `perf:` or `!` commit or pull request title cuts a release, and
so does a commit with a `BREAKING CHANGE:` footer. `.ci/check-release-type`
rejects one that touches no shipped code (`src/`, `public/`, `astro.config.mjs`,
`wrangler.jsonc`, `package.json` or `bun.lock`).

[Lefthook](https://github.com/evilmartians/lefthook) runs the fast checks on
`pre-commit` and `commit-msg`, and the full check/typecheck/lint set on
`pre-push` — the same commands CI runs, so the two can't drift. That includes
LTeX, which `pre-push` runs through the same script as CI, so pushing needs
Docker. Hooks print nothing on success and the full linter output on failure
(`output: [failure]`).

`pre-push` runs its jobs in parallel, so a busy machine slows the unit tests.
`bunfig.toml` raises Bun's five-second per-test default to 30 seconds. A test that
needs longer, such as one that renders a PDF or mounts a component, sets a
one-minute timeout with `setDefaultTimeout`. Give a new slow test one rather than
skipping the hook.

`scripts/vale.sh` runs Vale from a
[container image](https://github.com/alrayyes/vale) that carries both style
packages, so committing Markdown needs Docker too, and nothing downloads Vale or
its styles. The pre-commit job reads only the staged Markdown.
`docker/vale/Dockerfile` is the one place the image is pinned, and Dependabot
bumps it there.

```sh
bun run prepare       # lefthook install, run automatically after bun install
```

## Dead code

[Knip](https://knip.dev) runs twice. `bun run knip` fails on an unused file,
export or dependency, in the pre-push hook and in CI. `bun run knip:production`
leaves the tests out, so it also lists code that only a test reaches. It runs
in CI only and never fails on a finding. Read a finding before you delete
anything: an export a test imports may still be used inside its own file.

The findings that were there when the check arrived are listed in
`.knip-suppressions.production.json`. Don't add to it. In `knip.jsonc`, a
trailing `!` marks what counts as production.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/), linted by
`@commitlint/config-conventional` on every commit message and every pull
request's full range.

## Branching, review and release

Work lands through a pull request — no direct pushes to `main`. One
logical change per commit and per PR. `main` is protected: a PR needs these
checks green before it can merge.

- `check`, `mutation` and `e2e`, from `.github/workflows/check.yml`
- `commits`, `ltex`, `dependency-review` and `semgrep`, from the same file
- `pr-title`, from `.github/workflows/pr-title.yml`
- `secrets`, from `.github/workflows/gitleaks.yml`

`lighthouse` and `vale` (the advisory prose run) aren't required.

A PR that touches only repo docs (top-level Markdown, Markdown under `docs/`
and `LICENSE`) skips `e2e`, `lighthouse` and `semgrep`, which GitHub counts as
passed. `CHANGELOG.md` and Markdown under `src/` are pages on the site, so they
run them. Every push to `main` runs everything.

`.github/workflows/audit.yml` audits dependencies. On a PR that touches
`package.json` or `bun.lock` it fails only on advisories the PR adds over
`main`, so a newly published advisory can't turn an unrelated PR red. On
`main` it keeps one open `Dependency advisories` issue listing everything
else, runs daily, and closes the issue when the audit is clean. There's no
ignore list: an advisory with no fix yet stays in that issue until one ships.

Versioning is automatic: [release-please](https://github.com/googleapis/release-please)
reads the Conventional Commits on `main` and keeps a release pull request open
with the next version and its `CHANGELOG.md` entry. That pull request merges
itself once its checks pass, and the merge tags `vX.Y.Z` and writes the GitHub
release. Nobody picks a version by hand. Cloudflare's own GitHub integration
handles the actual deploy on every push to `main`, and posts a preview URL on
every pull request. Both release workflows need the `RELEASE_TOKEN` secret, a
token that can write contents, issues and pull requests.

The release starts as a draft. The `publish` job in `release.yml` builds the site, captures a light and a dark screenshot of every English page except the footer's (disclaimer and privacy), attaches the 18 PNGs, publishes the release and labels what shipped `released`.

If `publish` fails, the release stays a draft. Use **Re-run failed jobs**. **Re-run all jobs** doesn't recover it: `release-please` reports no new release the second time, so `publish` is skipped. A re-run also checks out the same tag, so it can't fix a bug that's in that tag's tree. The manual way out is to publish the draft by hand, with or without screenshots:

```sh
gh release edit vX.Y.Z --draft=false --latest
```

Use `--latest=false` instead if a newer version is already published. Publishing by hand skips the labelling, so add `released` to what shipped yourself.

The same command is the way out if the `release-please` job itself goes red after creating the draft: a re-run finds the release already made, so `publish` stays skipped.

The README links the screenshots at `releases/latest/download/`, so they follow each release and nothing binary is committed. A push that doesn't release builds and captures nothing. The page list lives in `scripts/readme-shots.ts`: add a page there and in the README's Screenshots section, and `test/readme-shots.test.ts` fails if the two disagree.
