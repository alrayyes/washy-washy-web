---
title: WebMCP Tooling — Empowering Agents 🤖
description: The five tools this platform registers for a WebMCP-aware browser or extension, so an agent can read, validate and iterate on your roadmap and org chart.
---

Thrilled to share: [WebMCP](https://webmachinelearning.github.io/webmcp/) is an
experimental browser API, a W3C Community Group draft that no browser ships by
default yet. It lets a page declare tools an AI agent can call directly, in your
own tab, against your own data. Think of
[generating a config with AI](/linkedin/docs/ai-prompt/), fully automated: the
agent reads and writes the config already live in your browser, validated the
same way on both paths. #AIFirst

No compatible browser? Zero disruption. `document.modelContext` simply won't
exist and the five tools are never registered. Your data stays put either way: a
tool call uses the same `localStorage` config every other page here does.

## The Five Tools 🛠️

| Tool                   | Impact                                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| `washy_get_config`     | Surfaces the active roadmap and org chart, yours or the bundled example.                                        |
| `washy_validate_chart` | Stress-tests roadmap rows against the active org without shipping anything.                                     |
| `washy_set_chart`      | Ships a new roadmap, validated first, same as Save on [`/config`](https://washy-washy.ryankes.eu/config/).      |
| `washy_set_machine`    | Reorgs your washer and iron and re-validates the roadmap, same as Save on [`/config/machine`](https://washy-washy.ryankes.eu/config/machine/). |
| `washy_export_pdf`     | Delivers the roadmap as a PDF (phone or print), returned as data rather than downloaded.                        |

All five run through the same
[`@washy-washy/core`](https://github.com/alrayyes/washy-washy-core) validation as
the on-page editors. A row that doesn't fit your machine fails with the same
row-and-column feedback. No silent guessing. Just transparency. 💯

## Saved Changes Reload the Page

`washy_set_chart` and `washy_set_machine` reload the page after saving, like
onboarding a config from the header. There's no live sync with an open editor, so
the reload is how everyone stays aligned.

## Get Hands-On 🚀

Install a WebMCP-aware extension, or open the devtools console here and call
`await document.modelContext.getTools()`. With native support or a polyfill in
place, it lists all five tools. Agree? ♻️
