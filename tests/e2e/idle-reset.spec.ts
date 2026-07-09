import { test, expect } from "@playwright/test";

// Task 13 brief, item 3: idle reset returns to the start screen. Uses the
// confirmation screen's SHORTER idle timeout (IDLE_RESET_CONFIRMATION_MS =
// 15s, src/lib/use-idle-reset.ts) rather than the default 60s elsewhere in
// the kiosk tree, so the test stays fast without any test-only override of
// production timing constants.
test("kiosk idle-resets from the confirmation screen back to the start screen", async ({
  page,
}) => {
  await page.goto("/kiosk/demo-burger");
  await page.getByRole("link", { name: "Tryk for at bestille" }).click();
  await page.getByRole("button", { name: "Tag med" }).click();

  // A minimal order: Cola at its default size, no modifications needed —
  // this test is about the idle timer, not about customization. Cola lives
  // in the Drikkevarer category, not the default-selected Burgere one.
  await page.getByRole("button", { name: "Drikkevarer" }).click();
  await page.getByRole("link", { name: /^Cola/ }).click();
  await page.getByRole("button", { name: "Tilføj til kurv" }).click();
  await page.getByTestId("cart-badge").click();
  await page.getByRole("link", { name: "Til betaling" }).click();
  await page.getByTestId("pay-button").click();
  await expect(page).toHaveURL(/\/bekraeftelse\?/, { timeout: 15_000 });
  await expect(page.getByTestId("order-number")).toBeVisible();

  // No interaction from here — the idle timer (armed on mount / last
  // activity) should fire and navigate back to the start screen well
  // within the 15s confirmation timeout plus a safety margin.
  await expect(page).toHaveURL(/\/kiosk\/demo-burger$/, { timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Tryk for at bestille" })).toBeVisible();
});
