import { describe, expect, it } from "vitest";
import type { CartLine } from "@/lib/cart";
import { buildCreateOrderPayload, mapOrderErrorToDanish } from "@/lib/checkout";

function makeLine(overrides: Partial<CartLine> = {}): CartLine {
  return {
    lineId: "line-1",
    itemId: "item-1",
    nameDa: "Classic Burger",
    unitPriceØre: 6900,
    quantity: 1,
    removedIngredientIds: [],
    extraIngredientIds: [],
    optionIds: [],
    modifierSummaryDa: "",
    ...overrides,
  };
}

describe("buildCreateOrderPayload", () => {
  it("maps restaurant/order type/idempotency key onto the RPC's top-level shape", () => {
    const payload = buildCreateOrderPayload({
      restaurantId: "r1",
      orderType: "takeaway",
      idempotencyKey: "key-123",
      lines: [makeLine()],
    });

    expect(payload.restaurant_id).toBe("r1");
    expect(payload.order_type).toBe("takeaway");
    expect(payload.idempotency_key).toBe("key-123");
  });

  it("maps each CartLine to the RPC's line shape (item_id, quantity, modifier id arrays)", () => {
    const line = makeLine({
      itemId: "item-classic",
      quantity: 2,
      removedIngredientIds: ["ing-loeg"],
      extraIngredientIds: ["ing-bacon"],
      optionIds: ["opt-bbq"],
    });

    const payload = buildCreateOrderPayload({
      restaurantId: "r1",
      orderType: "dine_in",
      idempotencyKey: "key-123",
      lines: [line],
    });

    expect(payload.lines).toEqual([
      {
        item_id: "item-classic",
        quantity: 2,
        removed_ingredient_ids: ["ing-loeg"],
        extra_ingredient_ids: ["ing-bacon"],
        option_ids: ["opt-bbq"],
      },
    ]);
  });

  it("maps multiple lines and never includes any price fields (server recomputes)", () => {
    const payload = buildCreateOrderPayload({
      restaurantId: "r1",
      orderType: "takeaway",
      idempotencyKey: "key-123",
      lines: [makeLine({ lineId: "l1" }), makeLine({ lineId: "l2", itemId: "item-2" })],
    });

    expect(payload.lines).toHaveLength(2);
    for (const line of payload.lines) {
      expect(line).not.toHaveProperty("unitPriceØre");
      expect(line).not.toHaveProperty("price");
      expect(line).not.toHaveProperty("lineId");
    }
  });
});

describe("mapOrderErrorToDanish", () => {
  it.each([
    ["item_inactive"],
    ["invalid_modifier"],
    ["missing_required_option"],
    ["item_not_found"],
    ["item_wrong_restaurant"],
    ["restaurant_inactive"],
    ["invalid_quantity"],
    ["empty_order"],
  ])("maps the known RPC error %s to a non-empty Danish message", (code) => {
    const message = mapOrderErrorToDanish(code);
    expect(message.length).toBeGreaterThan(0);
    // Should never leak the raw machine-readable error code to the customer.
    expect(message).not.toContain(code);
  });

  it("matches known errors even when wrapped in extra context text", () => {
    expect(mapOrderErrorToDanish("item_inactive")).toBe(
      mapOrderErrorToDanish("ERROR: item_inactive (SQLSTATE P0001)")
    );
  });

  it("falls back to a generic Danish message for unknown errors", () => {
    expect(mapOrderErrorToDanish("some_new_unmapped_error")).toMatch(/prøv igen/i);
  });

  it("falls back to a generic Danish message for null/undefined", () => {
    expect(mapOrderErrorToDanish(null)).toMatch(/prøv igen/i);
    expect(mapOrderErrorToDanish(undefined)).toMatch(/prøv igen/i);
  });

  it("gives a back-to-menu oriented message for item/modifier problems specifically", () => {
    expect(mapOrderErrorToDanish("item_inactive")).toMatch(/menu/i);
    expect(mapOrderErrorToDanish("invalid_modifier")).toMatch(/menu/i);
    expect(mapOrderErrorToDanish("missing_required_option")).toMatch(/menu|tilvalg/i);
  });
});
