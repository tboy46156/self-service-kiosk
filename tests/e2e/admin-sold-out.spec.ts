import { test, expect } from "@playwright/test";
import { getDemoRestaurantId, setItemActive } from "./support/db";

const ADMIN_EMAIL = "ejer@demoburger.dk";
const ADMIN_PASSWORD = "demo1234"; // seeded local-only demo login (scripts/seed-admin-user.ts)
const ITEM_NAME_DA = "Pommes Frites"; // Sider category — deliberately NOT the money test's Classic Burger

// Task 13 brief, item 3: admin sold-out toggle hides the item on the kiosk.
// Restores the item to active in a `finally` so a failed assertion never
// leaves the demo menu missing an item (task-13-report.md's "leave the
// repo demo-ready" requirement).
test("admin sold-out toggle hides the item on the kiosk", async ({ browser }) => {
  const restaurantId = await getDemoRestaurantId();
  const adminContext = await browser.newContext();
  const kioskContext = await browser.newContext();

  try {
    const admin = await adminContext.newPage();
    await admin.goto("/admin/login");
    await admin.getByLabel("E-mail").fill(ADMIN_EMAIL);
    await admin.getByLabel("Adgangskode").fill(ADMIN_PASSWORD);
    await admin.getByRole("button", { name: "Log ind" }).click();
    await expect(admin).toHaveURL(/\/admin$/);

    await admin.goto("/admin/menu");
    await admin.getByRole("link", { name: "Sider" }).click();

    const itemRow = admin.getByRole("listitem").filter({ hasText: ITEM_NAME_DA });
    await expect(itemRow).toContainText("På menuen");
    await itemRow.getByRole("button", { name: "Marker udsolgt" }).click();
    await expect(itemRow).toContainText("Udsolgt");

    // Kiosk: the item must no longer appear in the Sider category at all
    // (item-level `active=false` -> hidden via public_read_items RLS).
    const kiosk = await kioskContext.newPage();
    await kiosk.goto("/kiosk/demo-burger");
    await kiosk.getByRole("link", { name: "Tryk for at bestille" }).click();
    await kiosk.getByRole("button", { name: "Spis her" }).click();
    await kiosk.getByRole("button", { name: "Sider" }).click();
    await expect(kiosk.getByRole("link", { name: /Pommes Frites/ })).toHaveCount(0);
    // Sanity: a different Sider item is still there — proves this is a
    // targeted hide, not an empty/broken category.
    await expect(kiosk.getByRole("link", { name: /Løgringe/ })).toBeVisible();

    // Toggle back on via the admin UI (not just DB cleanup) — exercises the
    // reverse direction of the same control before the `finally` safety net.
    await admin.getByRole("button", { name: "Marker på menuen" }).click();
    await expect(itemRow).toContainText("På menuen");

    await kiosk.reload();
    await kiosk.getByRole("button", { name: "Sider" }).click();
    await expect(kiosk.getByRole("link", { name: /Pommes Frites/ })).toBeVisible();
  } finally {
    await setItemActive(restaurantId, ITEM_NAME_DA, true);
    await adminContext.close();
    await kioskContext.close();
  }
});
