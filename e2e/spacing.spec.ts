import { expect, test } from "@playwright/test";
import { findSpacingProblems } from "./spacing";

const html = (body: string) =>
  `<!doctype html><body style="margin:0;font:16px sans-serif;width:400px">${body}</body>`;

const problems = async (page: import("@playwright/test").Page, body: string, ignore?: string[]) => {
  await page.setContent(html(body));
  return findSpacingProblems(page.locator("body"), { ignore });
};

test("text touching the edge of a card with a background is named", async ({ page }) => {
  const found = await problems(
    page,
    `<div id="card" style="background:#eee;padding:0;margin:16px">Washing</div>`,
  );
  expect(found.join("\n")).toContain("flush");
  expect(found.join("\n")).toContain("div#card");
});

test("a padded card passes", async ({ page }) => {
  expect(
    await problems(page, `<div style="background:#eee;padding:12px;margin:16px">Washing</div>`),
  ).toEqual([]);
});

test("a compact chip with 2px of vertical padding passes, and one with none is named", async ({
  page,
}) => {
  const chip = (pad: string) =>
    `<span id="chip" style="display:inline-block;background:#eee;padding:${pad};margin:16px;font-size:12px">New</span>`;
  expect(await problems(page, chip("2px 6px"))).toEqual([]);
  expect((await problems(page, chip("0 6px"))).join("\n")).toContain("span#chip");
});

test("a card with a border on every side and no padding is named", async ({ page }) => {
  const found = await problems(
    page,
    `<p id="b" style="border:1px solid #000;margin:16px">Cottons</p>`,
  );
  expect(found.join("\n")).toContain("p#b");
});

test("a single divider rule is not a box", async ({ page }) => {
  expect(
    await problems(page, `<div style="border-bottom:1px solid #000;margin:16px">Heading</div>`),
  ).toEqual([]);
});

test("a background in a space-separated colour with zero alpha is not a surface", async ({
  page,
}) => {
  expect(
    await problems(page, `<div style="background:rgb(0 0 0 / 0);margin:16px">Plain</div>`),
  ).toEqual([]);
});

test("touching buttons in a row with no gap name both", async ({ page }) => {
  const found = (
    await problems(
      page,
      `<div style="display:flex;gap:0;margin:16px"><button id="a" style="padding:8px">One</button><button id="b" style="padding:8px">Two</button></div>`,
    )
  ).join("\n");
  expect(found).toContain("button#a");
  expect(found).toContain("button#b");
  expect(found).toContain("touch");
});

test("buttons with a gap, or separated by a margin, or stacked in a grid with a gap, pass", async ({
  page,
}) => {
  expect(
    await problems(
      page,
      `<div style="display:flex;gap:8px;margin:16px"><button style="padding:8px">One</button><button style="padding:8px">Two</button></div>
       <div style="display:flex;margin:16px"><button style="padding:8px;margin-right:8px">One</button><button style="padding:8px">Two</button></div>
       <div style="display:grid;gap:8px;margin:16px"><button style="padding:8px">One</button><button style="padding:8px">Two</button></div>`,
    ),
  ).toEqual([]);
});

test("stacked controls in a grid with no gap are named", async ({ page }) => {
  const found = (
    await problems(
      page,
      `<div style="display:grid;margin:16px"><button id="top" style="padding:8px">One</button><button id="bottom" style="padding:8px">Two</button></div>`,
    )
  ).join("\n");
  expect(found).toContain("button#top");
  expect(found).toContain("button#bottom");
});

test("controls inside a display: contents wrapper are still compared with each other", async ({
  page,
}) => {
  const found = (
    await problems(
      page,
      `<div style="display:flex;margin:16px"><div style="display:contents"><button id="a" style="padding:8px">One</button><button id="b" style="padding:8px">Two</button></div></div>`,
    )
  ).join("\n");
  expect(found).toContain("button#a");
  expect(found).toContain("button#b");
});

test("a display: contents wrapper is not itself an overflowing container", async ({ page }) => {
  expect(
    await problems(
      page,
      `<div style="margin:16px"><div style="display:contents"><p style="margin:0">Fits</p></div></div>`,
    ),
  ).toEqual([]);
});

test("plain blocks that touch in a normal flow, like list rows, pass", async ({ page }) => {
  expect(
    await problems(
      page,
      `<ul style="margin:16px;padding:0;list-style:none"><li style="background:#eee;padding:8px">A</li><li style="background:#ddd;padding:8px">B</li></ul>`,
    ),
  ).toEqual([]);
});

test("a child that pokes out of its container is named", async ({ page }) => {
  const found = (
    await problems(
      page,
      `<div style="width:100px;margin:16px"><div id="wide" style="width:200px;padding:8px">Wide</div></div>`,
    )
  ).join("\n");
  expect(found).toContain("overflow");
  expect(found).toContain("div#wide");
});

test("an off-screen drawer moved by a transform is not an overflow", async ({ page }) => {
  expect(
    await problems(
      page,
      `<div style="width:100px;margin:16px"><div style="transform:translateX(-300%);padding:8px">Drawer</div></div>`,
    ),
  ).toEqual([]);
});

test("a deliberate negative-margin outset is not an overflow", async ({ page }) => {
  expect(
    await problems(
      page,
      `<nav style="margin:16px 32px"><a href="#" style="display:block;padding:0 8px;margin:0 -8px">Home</a></nav>`,
    ),
  ).toEqual([]);
});

test("plain text with no surface and a screen-reader-only element pass", async ({ page }) => {
  expect(
    await problems(
      page,
      `<p style="margin:16px">Plain</p><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">sr</span>`,
    ),
  ).toEqual([]);
});

test("an ignored selector, and everything inside it, is left out", async ({ page }) => {
  const body = `<div id="badge" style="background:#eee;margin:16px">Flush</div>`;
  expect((await problems(page, body)).length).toBeGreaterThan(0);
  expect(await problems(page, body, ["#badge"])).toEqual([]);
});

test("an opaque colour whose last channel is zero is still a surface", async ({ page }) => {
  for (const colour of ["rgb(255,0,0)", "rgb(0,128,0)", "rgb(238,238,0)"]) {
    const found = await problems(
      page,
      `<div id="card" style="background:${colour};margin:16px">Flush</div>`,
    );
    expect(found.join("\n"), colour).toContain("div#card");
  }
});
