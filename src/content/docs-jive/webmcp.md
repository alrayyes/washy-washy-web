---
title: WebMCP tools fo' agents
description: The five tools this here joint hooks up fo' a WebMCP-hip browser or extension, so an agent can dig, check out, an' fix up yo' chart an' machine its own self.
---

[WebMCP](https://webmachinelearning.github.io/webmcp/) be a experimental browser
API, a draft from a W3C Community Group, ain't turned on by default in no browser
yet. It let a page tell an AI agent what tools it can call, right there in yo' own
tab, on yo' own stuff. It's [jivin' up a config wit' AI](/jive/docs/ai-prompt/)
on autopilot: 'stead o' you pastin' a config back an' forth, a hip agent reads an'
writes the one already cookin' in yo' browser, checked the same way either road.

Ain't got such a browser? Then nothin' changes, Jack. `document.modelContext`
just ain't there, an' them five tools never get hooked up. Ain't no config gettin'
shipped nowhere neither: a tool call reads an' writes the same `localStorage`
stash every other page here be usin'.

## The five tools

| Tool                   | What it do                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `washy_get_config`     | Digs the active chart an' machine, yo' own or the boxed-in one.                                                    |
| `washy_validate_chart` | Checks chart rows against the active machine, savin' nothin'.                                                      |
| `washy_set_chart`      | Swaps in a new chart, checked first, same as hittin' Save on [`/config`](https://washy-washy.ryankes.eu/config/). |
| `washy_set_machine`    | Swaps in washer an' iron an' re-checks the chart, same as Save on [`/config/machine`](https://washy-washy.ryankes.eu/config/machine/). |
| `washy_export_pdf`     | Cooks the active chart into a PDF (phone or print) an' hands it back as data, no download.                         |

Every one runs the same
[`@washy-washy/core`](https://github.com/alrayyes/washy-washy-core) check the
on-page editors use. A row that don't fit yo' machine gets bounced wit' the same
row-an'-column beef the chart editor'd show ya, no quiet guessin'.

## Saved jive reloads the page

`washy_set_chart` an' `washy_set_machine` reload the page once they done saved,
just like uploadin' a config through the header. Ain't no live syncin' 'tween a
open editor an' a tool call, so the reload is how it catch up.

## Try it yo' own self

Get a WebMCP-hip browser extension, or pop open the devtools console on this joint
an' holler `await document.modelContext.getTools()`. Wit' native support or a
polyfill in the house, it rattles off all five tools by name an' description.
