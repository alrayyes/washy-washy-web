/** The spacing check on every static page (and axe on the two legal ones), at both widths; the home page has its own in mobile-home.spec.ts. */
import { test } from "@playwright/test";
import { expectNoA11yViolations } from "./a11y";
import { DESKTOP, PHONE } from "./mobile-support";
import { expectSpacing } from "./spacing";

for (const path of ["/config", "/changelog", "/privacy", "/disclaimer", "/nope-404"]) {
  for (const [name, vp] of [
    ["phone", PHONE],
    ["desktop", DESKTOP],
  ] as const) {
    test(`${path} ${name}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.goto(path);
      await expectSpacing(page.locator("body"));
      // The other static pages get their scan in a journey of their own.
      if (path === "/privacy" || path === "/disclaimer") {
        await expectNoA11yViolations(page);
        await page.emulateMedia({ colorScheme: "dark" });
        await expectNoA11yViolations(page);
      }
    });
  }
}
