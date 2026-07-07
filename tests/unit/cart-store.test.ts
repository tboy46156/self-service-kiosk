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
    useCartStore.setState({
      orderType: null,
      lines: [],
      checkoutKey: null,
      checkoutInFlight: false,
    });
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

  it("removeLine drops only the matching line", () => {
    const first = makeLine({ lineId: "line-1" });
    const second = makeLine({ lineId: "line-2", nameDa: "Cola" });
    useCartStore.setState({ orderType: "dine_in", lines: [first, second] });

    useCartStore.getState().removeLine("line-1");

    expect(useCartStore.getState().lines).toEqual([second]);
  });

  it("removeLine is a no-op when the lineId doesn't exist", () => {
    const first = makeLine({ lineId: "line-1" });
    useCartStore.setState({ orderType: "dine_in", lines: [first] });

    useCartStore.getState().removeLine("does-not-exist");

    expect(useCartStore.getState().lines).toEqual([first]);
  });

  it("updateQuantity changes only the matching line's quantity", () => {
    const first = makeLine({ lineId: "line-1", quantity: 1 });
    const second = makeLine({ lineId: "line-2", nameDa: "Cola", quantity: 2 });
    useCartStore.setState({ orderType: "dine_in", lines: [first, second] });

    useCartStore.getState().updateQuantity("line-1", 3);

    expect(useCartStore.getState().lines).toEqual([
      { ...first, quantity: 3 },
      second,
    ]);
  });

  it("updateQuantity clamps at a minimum of 1", () => {
    const first = makeLine({ lineId: "line-1", quantity: 1 });
    useCartStore.setState({ orderType: "dine_in", lines: [first] });

    useCartStore.getState().updateQuantity("line-1", 0);
    expect(useCartStore.getState().lines[0].quantity).toBe(1);

    useCartStore.getState().updateQuantity("line-1", -5);
    expect(useCartStore.getState().lines[0].quantity).toBe(1);
  });

  it("clear resets orderType and lines", () => {
    useCartStore.setState({ orderType: "takeaway", lines: [makeLine()] });

    useCartStore.getState().clear();

    expect(useCartStore.getState()).toMatchObject({ orderType: null, lines: [] });
  });

  // The checkout idempotency key is scoped to the CART SESSION (held here in
  // the store), not to any component instance — so navigating away from the
  // checkout screen mid-request and back can never mint a second key for the
  // same cart (review I1).
  it("ensureCheckoutKey creates a key once and returns the SAME key on every later call", () => {
    const first = useCartStore.getState().ensureCheckoutKey();
    const second = useCartStore.getState().ensureCheckoutKey();
    const third = useCartStore.getState().ensureCheckoutKey();

    expect(typeof first).toBe("string");
    expect(first.length).toBeGreaterThan(0);
    expect(second).toBe(first);
    expect(third).toBe(first);
    expect(useCartStore.getState().checkoutKey).toBe(first);
  });

  it("clear resets the checkout key — the next cart session gets a fresh key", () => {
    const first = useCartStore.getState().ensureCheckoutKey();
    useCartStore.getState().clear();

    expect(useCartStore.getState().checkoutKey).toBeNull();
    const next = useCartStore.getState().ensureCheckoutKey();
    expect(next).not.toBe(first);
  });

  it("setCheckoutInFlight toggles the in-flight flag, and clear resets it", () => {
    useCartStore.getState().setCheckoutInFlight(true);
    expect(useCartStore.getState().checkoutInFlight).toBe(true);

    useCartStore.getState().setCheckoutInFlight(false);
    expect(useCartStore.getState().checkoutInFlight).toBe(false);

    useCartStore.getState().setCheckoutInFlight(true);
    useCartStore.getState().clear();
    expect(useCartStore.getState().checkoutInFlight).toBe(false);
  });
});
