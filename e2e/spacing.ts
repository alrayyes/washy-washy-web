import { expect, type Locator } from "@playwright/test";

/** Text closer than this to the edge of its own background or border reads as cramped. */
export const MIN_INSET = 4;

/**
 * Generic box-model check for missing padding and margins. It never asks
 * which spacing value was chosen, only whether any exists: text flush against
 * the edge of a visible surface, surfaced siblings or controls with no gap
 * between them, and a child that pokes out of its container.
 */
export async function findSpacingProblems(scope: Locator): Promise<string[]> {
  return scope.evaluate((root, minInset) => {
    const problems: string[] = [];
    const label = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${
        el.getAttribute("data-testid") ? `[${el.getAttribute("data-testid")}]` : ""
      }`;
    const seen = (el: Element) => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return (
        box.width > 1 && box.height > 1 && style.visibility !== "hidden" && style.display !== "none"
      );
    };
    const hasSurface = (el: Element) => {
      const style = getComputedStyle(el);
      const bg = style.backgroundColor;
      const visibleBg = bg !== "transparent" && !/rgba\(.*,\s*0\)$/.test(bg);
      // One or two borders are a divider rule, not a box the text sits in.
      const borders = ["top", "right", "bottom", "left"].filter(
        (side) =>
          Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 &&
          style.getPropertyValue(`border-${side}-style`) !== "none",
      );
      return visibleBg || borders.length >= 3;
    };
    const elements = [root, ...root.querySelectorAll("*")].filter(seen);

    // 1. Text flush against the edge of a surface it sits on.
    for (const el of elements) {
      if (el === document.body || el === document.documentElement) continue;
      if (getComputedStyle(el).display === "inline" || !hasSurface(el)) continue;
      const box = el.getBoundingClientRect();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const text = range.getBoundingClientRect();
        if (text.width === 0) continue;
        const gaps = {
          left: text.left - box.left,
          right: box.right - text.right,
          top: text.top - box.top,
          bottom: box.bottom - text.bottom,
        };
        // A negative gap is text outside the box (clipped or screen-reader-only), not cramped text.
        const flush = Object.entries(gaps).filter(([, gap]) => gap >= -1 && gap < minInset);
        if (flush.length > 0) {
          problems.push(
            `${label(el)}: text is flush against its ${flush.map(([side]) => side).join("/")} edge`,
          );
          break;
        }
      }
    }

    // 2. Surfaced siblings or controls that touch.
    for (const parent of elements) {
      const kids = [...parent.children].filter(seen);
      const mine = (el: Element) => hasSurface(el) || el.matches("a, button, select, input");
      for (let i = 0; i < kids.length; i++) {
        for (let j = i + 1; j < kids.length; j++) {
          const [a, b] = [kids[i], kids[j]];
          if (!mine(a) || !mine(b)) continue;
          const [ra, rb] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
          const overlapY = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          const overlapX = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const gapX = Math.max(ra.left, rb.left) - Math.min(ra.right, rb.right);
          const gapY = Math.max(ra.top, rb.top) - Math.min(ra.bottom, rb.bottom);
          const sideBySide = overlapY > 1 && gapX < 1 && gapX > -1;
          const stacked = overlapX > 1 && gapY < 1 && gapY > -1;
          if (sideBySide || stacked) problems.push(`${label(a)} and ${label(b)} touch`);
        }
      }
    }

    // 3. A child that extends past a container that does not scroll or clip.
    for (const el of elements) {
      let parent = el.parentElement;
      // `display: contents` wrappers (Astro islands) have no box of their own.
      while (parent && getComputedStyle(parent).display === "contents")
        parent = parent.parentElement;
      if (!parent || el === root || !root.contains(parent)) continue;
      const style = getComputedStyle(el);
      if (style.position === "absolute" || style.position === "fixed") continue;
      if (getComputedStyle(parent).overflowX !== "visible") continue;
      const [box, outer] = [el.getBoundingClientRect(), parent.getBoundingClientRect()];
      // A negative margin is a deliberate outset (a larger hit area), so it is not a stray overflow.
      const outsetRight = Math.max(0, -Number.parseFloat(style.marginRight));
      const outsetLeft = Math.max(0, -Number.parseFloat(style.marginLeft));
      if (box.right > outer.right + outsetRight + 1 || box.left < outer.left - outsetLeft - 1) {
        problems.push(`${label(el)} overflows its container ${label(parent)}`);
      }
    }
    return [...new Set(problems)];
  }, MIN_INSET);
}

/** Fails with each offender named, like `expectTapTargets`, so a red run says what to pad. */
export async function expectSpacing(scope: Locator) {
  expect(await findSpacingProblems(scope)).toEqual([]);
}
