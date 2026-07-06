import { beforeEach, describe, expect, it } from "vitest";
import { useCartStore } from "@/lib/cart-store";
import type { CartLine } from "@/lib/cart";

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

describe("useCartStore", () => {
  beforeEach(() => {
    useCartStore.setState({ orderType: null, lines: [] });
  });

  it("starts empty with no order type chosen", () => {
    const state = useCartStore.getState();
    expect(state.orderType).toBeNull();
    expect(state.lines).toEqual([]);
  });

  it("setOrderType stores the chosen order type", () => {
    useCartStore.getState().setOrderType("dine_in");
    expect(useCartStore.getState().orderType).toBe("dine_in");
  });

  it("addLine appends a line without touching existing ones", () => {
    const first = makeLine({ lineId: "line-1" });
    const second = makeLine({ lineId: "line-2", nameDa: "Cola" });

    useCartStore.getState().addLine(first);
    useCartStore.getState().addLine(second);

    expect(useCartStore.getState().lines).toEqual([first, second]);
  });
});
