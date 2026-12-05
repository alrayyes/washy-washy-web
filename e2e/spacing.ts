import { expect, type Locator } from "@playwright/test";

/** Text closer than this to the edge of its own background or border reads as cramped. */
export const MIN_INSET = 4;

export interface SpacingOptions {
  /**
   * Selectors for elements, and everything inside them, to leave out. Every
   * entry needs a comment saying why that layout is deliberate, the way a
   * known axe violation needs its issue.
   */
  ignore?: string[];
}

/**
 * Generic box-model check for missing padding and margins. It never asks
 * which spacing value was chosen, only whether any exists: text flush against
 * the edge of a visible surface, surfaced siblings or controls with no gap
 * between them in a flex or grid container, and a child that pokes out of
 * its container.
 *
 * Known limits, so a clean run isn't read as more than it is: a surface is a
 * visible background colour or image, or borders on three or more sides (a
 * box-shadow or one divider rule isn't). Inline elements, shadow DOM and
 * iframes aren't looked into. Overflow is checked horizontally only, and an
 * element with a transform is skipped, since its box moves with the animation.
 */
export async function findSpacingProblems(
  scope: Locator,
  { ignore = [] }: SpacingOptions = {},
): Promise<string[]> {
  return scope.evaluate(
    (root, { minInset, ignore }) => {
      const problems: string[] = [];
      const label = (el: Element) => {
        const id = el.id ? `#${el.id}` : "";
        const cls = el.classList[0] ? `.${el.classList[0]}` : "";
        const testId = el.getAttribute("data-testid");
        const nth = el.parentElement
          ? `:nth-child(${[...el.parentElement.children].indexOf(el) + 1})`
          : "";
        return `${el.tagName.toLowerCase()}${id}${cls}${testId ? `[${testId}]` : ""}${nth}`;
      };
      const ignored = (el: Element) => ignore.length > 0 && el.closest(ignore.join(",")) !== null;
      const seen = (el: Element) => {
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return (
          box.width > 1 &&
          box.height > 1 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          !ignored(el)
        );
      };
      // Zero alpha, in the comma form `rgba(r, g, b, 0)` or the space form `rgb(r g b / 0)`. The
      // alpha is anchored on `rgba(` or `/` because an opaque `rgb(255, 0, 0)` also ends in `0)`.
      const transparent = (colour: string) =>
        colour === "transparent" ||
        /^rgba\(.*,\s*0(?:\.0+)?\)$/.test(colour) ||
        /\/\s*0(?:\.0+)?\)$/.test(colour);
      const hasSurface = (el: Element) => {
        const style = getComputedStyle(el);
        const visibleBg = !transparent(style.backgroundColor) || style.backgroundImage !== "none";
        // One or two borders are a divider rule, not a box the text sits in.
        const borders = ["top", "right", "bottom", "left"].filter(
          (side) =>
            Number.parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 &&
            style.getPropertyValue(`border-${side}-style`) !== "none",
        );
        return visibleBg || borders.length >= 3;
      };
      const layoutParent = (el: Element) => {
        let parent = el.parentElement;
        // `display: contents` wrappers (Astro islands) have no box of their own.
        while (parent && getComputedStyle(parent).display === "contents") {
          parent = parent.parentElement;
        }
        return parent;
      };
      // A parent's boxes, looking through `display: contents` wrappers to the real children.
      const boxChildren = (parent: Element): Element[] =>
        [...parent.children].flatMap((child) =>
          getComputedStyle(child).display === "contents" ? boxChildren(child) : [child],
        );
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
          // Vertically the text rect is the font's content area, with the line's leading outside it, so
          // a compact chip with 2px of padding still has air; only half the inset counts as cramped.
          const flush = Object.entries(gaps).filter(
            ([side, gap]) =>
              gap >= -1 && gap < (side === "top" || side === "bottom" ? minInset / 2 : minInset),
          );
          if (flush.length > 0) {
            problems.push(
              `${label(el)}: text is flush against its ${flush.map(([side]) => side).join("/")} edge`,
            );
            break;
          }
        }
      }

      // 2. Surfaced siblings or controls that touch, in a flex or grid container.
      for (const parent of elements) {
        if (!/flex|grid/.test(getComputedStyle(parent).display)) continue;
        const kids = boxChildren(parent)
          .filter(seen)
          .filter((el) => getComputedStyle(el).display !== "inline")
          .filter((el) => hasSurface(el) || el.matches("a, button, select, input"));
        for (let i = 0; i < kids.length; i++) {
          for (let j = i + 1; j < kids.length; j++) {
            const [a, b] = [kids[i], kids[j]];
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
        const parent = layoutParent(el);
        if (!parent || el === root || !root.contains(parent)) continue;
        const style = getComputedStyle(el);
        if (style.position === "absolute" || style.position === "fixed") continue;
        if (style.transform !== "none") continue;
        const parentStyle = getComputedStyle(parent);
        if (parentStyle.overflowX !== "visible" || parentStyle.display === "inline") continue;
        const [box, outer] = [el.getBoundingClientRect(), parent.getBoundingClientRect()];
        // A negative margin is a deliberate outset (a larger hit area), so it is not a stray overflow.
        const outsetRight = Math.max(0, -Number.parseFloat(style.marginRight));
        const outsetLeft = Math.max(0, -Number.parseFloat(style.marginLeft));
        if (box.right > outer.right + outsetRight + 1 || box.left < outer.left - outsetLeft - 1) {
          problems.push(`${label(el)} overflows its container ${label(parent)}`);
        }
      }
      return problems;
    },
    { minInset: MIN_INSET, ignore },
  );
}

/** Fails with each offender named, like `expectTapTargets`, so a red run says what to pad. */
export async function expectSpacing(scope: Locator, options?: SpacingOptions) {
  expect(await findSpacingProblems(scope, options)).toEqual([]);
}
