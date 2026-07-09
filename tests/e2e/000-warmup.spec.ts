import { test } from "@playwright/test";

// Not a real assertion-bearing test — a deliberate first step (the "000"
// filename prefix sorts it first; the suite runs `workers: 1` /
// `fullyParallel: false` in file order, see playwright.config.ts) that
// visits every route the rest of the suite exercises, so `next dev`'s
// Turbopack lazy/on-demand compilation happens here instead of eating into
// a real test's timeout. Discovered live: on a freshly started dev server,
// the very first hit of /kiosk/[slug]/item/[itemId] alone took long enough
// to blow a 10s expect() waiting on that page's heading. Best-effort (each
// step is wrapped so one hiccup here doesn't hide a real failure — the
// timed tests still assert for real).
test("warm up next dev's route compile cache", async ({ page }) => {
  test.setTimeout(120_000);

  const routes = [
    "/kiosk/demo-burger",
    "/kiosk/demo-burger/vaelg",
    "/kiosk/demo-burger/menu",
    "/kiosk/demo-burger/kurv",
    "/kiosk/demo-burger/betaling",
    "/kiosk/demo-burger/bekraeftelse",
    "/kds/demo-burger",
    "/admin/login",
    "/admin",
    "/admin/menu",
  ];

  for (const route of routes) {
    try {
      await page.goto(route, { waitUntil: "networkidle", timeout: 30_000 });
    } catch {
      // Best-effort warmup — a redirect chain, 404, or slow chunk here is
      // not itself a failure; it just means this route's compile cost
      // isn't fully paid off yet, and a later real test's own timeout/
      // retry will surface any actual problem.
    }
  }

  // Also warm the one dynamic item-detail route (Turbopack compiles per
  // dynamic segment): navigate there via a real click instead of
  // hardcoding an item id.
  try {
    await page.goto("/kiosk/demo-burger/menu", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /Classic Burger/ }).click({ timeout: 30_000 });
    await page.waitForURL(/\/item\//, { timeout: 30_000 });
  } catch {
    // Same best-effort reasoning as above.
  }
});
