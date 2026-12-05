import { expect, test } from "@playwright/test";
import { findSpacingProblems } from "./spacing";

const page = (body: string) =>
  `<!doctype html><body style="margin:0;font:16px sans-serif;width:400px">${body}</body>`;

test("text touching the edge of a card with a background is named", async ({ page: p }) => {
  await p.setContent(
    page(`<div id="card" style="background:#eee;padding:0;margin:16px">Washing</div>`),
  );
  const problems = await findSpacingProblems(p.locator("body"));
  expect(problems.join("\n")).toContain("flush");
  expect(problems.join("\n")).toContain("div#card");
});

test("a padded card passes", async ({ page: p }) => {
  await p.setContent(page(`<div style="background:#eee;padding:12px;margin:16px">Washing</div>`));
  expect(await findSpacingProblems(p.locator("body"))).toEqual([]);
});

test("a card with a border and no padding is named", async ({ page: p }) => {
  await p.setContent(page(`<p id="b" style="border:1px solid #000;margin:16px">Cottons</p>`));
  expect((await findSpacingProblems(p.locator("body"))).join("\n")).toContain("p#b");
});

test("touching buttons in a row with no gap are named", async ({ page: p }) => {
  await p.setContent(
    page(
      `<div style="display:flex;gap:0;margin:16px"><button id="a" style="padding:8px">One</button><button id="b" style="padding:8px">Two</button></div>`,
    ),
  );
  expect((await findSpacingProblems(p.locator("body"))).join("\n")).toContain("touch");
});

test("buttons with a gap pass", async ({ page: p }) => {
  await p.setContent(
    page(
      `<div style="display:flex;gap:8px;margin:16px"><button style="padding:8px">One</button><button style="padding:8px">Two</button></div>`,
    ),
  );
  expect(await findSpacingProblems(p.locator("body"))).toEqual([]);
});

test("a child that pokes out of its container is named", async ({ page: p }) => {
  await p.setContent(
    page(
      `<div style="width:100px;margin:16px"><div id="wide" style="width:200px;padding:8px">Wide</div></div>`,
    ),
  );
  expect((await findSpacingProblems(p.locator("body"))).join("\n")).toContain("overflow");
});

test("plain text with no surface and a screen-reader-only element pass", async ({ page: p }) => {
  await p.setContent(
    page(
      `<p style="margin:16px">Plain</p><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">sr</span>`,
    ),
  );
  expect(await findSpacingProblems(p.locator("body"))).toEqual([]);
});

test("a deliberate negative-margin outset is not an overflow", async ({ page: p }) => {
  await p.setContent(
    page(
      `<nav style="margin:16px 32px"><a href="#" style="display:block;padding:0 8px;margin:0 -8px">Home</a></nav>`,
    ),
  );
  expect(await findSpacingProblems(p.locator("body"))).toEqual([]);
});
