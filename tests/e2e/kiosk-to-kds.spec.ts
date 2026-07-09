import { test, expect } from "@playwright/test";
import {
  getDemoRestaurantId,
  getOrderByNumber,
  getOrderItemsWithModifications,
} from "./support/db";

// THE MONEY TEST (Task 13 brief, item 2): the full kiosk flow in one
// browser context, and — in a SECOND, independent browser context — the
// KDS receiving that exact order live via realtime and advancing it all
// the way to completed. Also asserts on DB state directly (service-role
// helper, test-only — see support/db.ts) so this isn't just "the UI showed
// something", but "the order that actually landed in Postgres is correct".
//
// Runs against the REAL local stack: `npm run seed:devices` must have run
// (dev auto-pair needs the seeded paired kiosk+kds devices for
// demo-burger — see task-11-report.md). No mocking of Supabase/network.
test("kiosk order with a modification reaches the KDS live and completes", async ({
  browser,
}) => {
  const restaurantId = await getDemoRestaurantId();

  const kioskContext = await browser.newContext();
  const kdsContext = await browser.newContext();

  try {
    const kiosk = await kioskContext.newPage();
    const kds = await kdsContext.newPage();

    // Open the KDS board FIRST and let its realtime subscription connect
    // before the order is placed — this is what actually proves "live":
    // the order must show up without the KDS page ever being reloaded.
    await kds.goto("/kds/demo-burger");
    await expect(kds.getByTestId("column-nye")).toBeVisible();

    // --- Kiosk: start -> Spis her -> Classic Burger with a modification ---
    await kiosk.goto("/kiosk/demo-burger");
    await kiosk.getByRole("link", { name: "Tryk for at bestille" }).click();
    await expect(kiosk).toHaveURL(/\/vaelg$/);
    await kiosk.getByRole("button", { name: "Spis her" }).click();
    await expect(kiosk).toHaveURL(/\/menu$/);

    await kiosk.getByRole("link", { name: /Classic Burger/ }).click();
    await expect(kiosk.getByRole("heading", { name: "Classic Burger" })).toBeVisible();

    // Modification #1: remove a default ingredient (Løg / onion).
    const loegRow = kiosk.getByRole("listitem").filter({ hasText: "Løg" });
    await loegRow.getByRole("button", { name: "Fjern" }).click();
    await expect(loegRow.getByRole("button", { name: "Tilføj igen" })).toBeVisible();

    // Modification #2: add a paid extra (Bacon, +8,00 kr.).
    const baconRow = kiosk.getByRole("listitem").filter({ hasText: "Bacon" });
    await baconRow.getByRole("checkbox").check();

    // Required "Sauce" option group keeps its default (Burgerdressing) —
    // exercising that the RPC accepts a default-only selection.
    await kiosk.getByRole("button", { name: "Tilføj til kurv" }).click();
    await expect(kiosk).toHaveURL(/\/menu$/);

    await kiosk.getByTestId("cart-badge").click();
    await expect(kiosk).toHaveURL(/\/kurv$/);

    const basketLine = kiosk.getByTestId("basket-line");
    await expect(basketLine).toContainText("Classic Burger");
    await expect(basketLine).toContainText("uden Løg");
    await expect(basketLine).toContainText("ekstra Bacon");

    await kiosk.getByRole("link", { name: "Til betaling" }).click();
    await expect(kiosk).toHaveURL(/\/betaling$/);

    await kiosk.getByTestId("pay-button").click();
    await expect(kiosk).toHaveURL(/\/bekraeftelse\?/, { timeout: 15_000 });

    const orderNumberText = await kiosk.getByTestId("order-number").innerText();
    const orderNumber = Number(orderNumberText);
    expect(Number.isInteger(orderNumber)).toBe(true);

    // --- KDS: the SAME order shows up live, in "Nye", with the modifications ---
    // A longer timeout here specifically: this is the one assertion that
    // waits on the Supabase Realtime websocket handshake (through Docker's
    // network stack) rather than on the app itself — live-verified (see
    // task-13-report.md) to occasionally take well over 15s under this
    // session's system load, even though the order is already committed to
    // Postgres by this point (proven by the DB assertions below).
    const orderCard = kds.getByTestId("order-card").filter({ hasText: `#${orderNumber}` });
    await expect(kds.getByTestId("column-nye")).toContainText(`#${orderNumber}`, {
      timeout: 30_000,
    });
    await expect(orderCard).toContainText("Classic Burger");
    await expect(orderCard).toContainText("uden Løg");
    await expect(orderCard).toContainText("ekstra Bacon");

    // Advance Nye -> I gang -> Klar -> Completed (removed from the board).
    await orderCard.click();
    await expect(kds.getByTestId("column-i-gang")).toContainText(`#${orderNumber}`);

    await orderCard.click();
    await expect(kds.getByTestId("column-klar")).toContainText(`#${orderNumber}`);

    await orderCard.click();
    await expect(kds.getByTestId("order-card").filter({ hasText: `#${orderNumber}` })).toHaveCount(
      0
    );

    // --- DB assertions: real order, real price, real modifications, real status ---
    // The card leaving the board is driven by the KDS board's OPTIMISTIC UI
    // (it removes the card on the completing click before the
    // advance_order_status RPC round-trips), so poll the DB until the
    // ready->completed advance has actually persisted rather than reading
    // once and racing the RPC.
    await expect
      .poll(async () => (await getOrderByNumber(restaurantId, orderNumber))?.status, {
        timeout: 15_000,
      })
      .toBe("completed");

    const order = await getOrderByNumber(restaurantId, orderNumber);
    expect(order).not.toBeNull();
    expect(order!.type).toBe("dine_in");
    // Classic Burger 6900 øre + Bacon extra 800 øre = 7700 øre. Løg removal
    // is free, and the default Sauce option has a 0 øre delta.
    expect(order!.total_ore).toBe(7700);

    const items = await getOrderItemsWithModifications(order!.id);
    expect(items).toHaveLength(1);
    const line = items![0] as {
      name_snapshot: { da?: string };
      unit_price_ore: number;
      quantity: number;
      order_item_modifications: {
        kind: string;
        name_snapshot: { da?: string };
        price_delta_ore: number;
      }[];
    };
    expect(line.name_snapshot.da).toBe("Classic Burger");
    // The line's unit_price_ore is the BASE item price (6900 øre); paid
    // modifications are stored as separate order_item_modifications with
    // their own price_delta_ore, and orders.total_ore (asserted above as
    // 7700) is base + the deltas. So the price split is: base 6900 + Bacon
    // extra 800 = 7700, with the Løg removal and default Sauce option both
    // 0 øre.
    expect(line.unit_price_ore).toBe(6900);
    expect(line.quantity).toBe(1);

    const kinds = line.order_item_modifications.map((m) => m.kind).sort();
    expect(kinds).toEqual(["add_extra", "option", "remove_ingredient"]);
    const removed = line.order_item_modifications.find((m) => m.kind === "remove_ingredient");
    expect(removed?.name_snapshot.da).toBe("Løg");
    expect(removed?.price_delta_ore).toBe(0);
    const extra = line.order_item_modifications.find((m) => m.kind === "add_extra");
    expect(extra?.name_snapshot.da).toBe("Bacon");
    expect(extra?.price_delta_ore).toBe(800);
  } finally {
    await kioskContext.close();
    await kdsContext.close();
  }
});
