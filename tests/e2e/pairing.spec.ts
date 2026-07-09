import { test, expect } from "@playwright/test";

// Task 13 brief, item 3: the pairing screen appears for an unpaired
// context. In `next dev`, an unpaired kiosk/KDS normally auto-pairs
// silently against the seeded demo device (Task 11's dev-only convenience
// — see task-11-report.md) via a POST to /api/devices/dev-pair, which is
// exactly what makes the DEMO-KLAR.md URLs "just work" with no code entry.
// To exercise the actual pairing screen (the real behavior every genuine
// production device sees, and what an unpaired dev context sees if that
// seeded device doesn't exist), this test blocks that one dev-only
// endpoint so the gate falls through to its real fallback — no new
// restaurant/device fixture needed, and no production code path changed.
test("an unpaired device sees the pairing screen (kiosk and KDS)", async ({ browser }) => {
  const context = await browser.newContext();
  try {
    await context.route("**/api/devices/dev-pair", (route) =>
      route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ error: "No device" }),
      })
    );

    const kiosk = await context.newPage();
    await kiosk.goto("/kiosk/demo-burger");
    await expect(kiosk.getByRole("heading", { name: /Par denne kiosk/ })).toBeVisible();
    await expect(kiosk.getByTestId("pairing-code-input")).toBeVisible();

    const kds = await context.newPage();
    await kds.goto("/kds/demo-burger");
    await expect(kds.getByRole("heading", { name: /Par denne køkkenskærm/ })).toBeVisible();
    await expect(kds.getByTestId("pairing-code-input")).toBeVisible();
  } finally {
    await context.close();
  }
});
