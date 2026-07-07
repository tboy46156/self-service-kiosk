import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CartLine } from "@/lib/cart";
import { useCartStore } from "@/lib/cart-store";
import { BasketView } from "@/app/kiosk/[slug]/kurv/basket-view";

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

describe("BasketView", () => {
  beforeEach(() => {
    useCartStore.setState({ orderType: null, lines: [] });
  });

  it("shows a friendly empty state with a link back to the menu when the basket is empty", () => {
    render(<BasketView slug="demo-burger" />);

    expect(screen.getByText(/kurv er tom/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Tilbage til menuen/i })).toHaveAttribute(
      "href",
      "/kiosk/demo-burger/menu"
    );
    expect(screen.queryByTestId("basket-total")).not.toBeInTheDocument();
  });

  it("lists each line with its modifier summary and per-line price", () => {
    useCartStore.setState({
      orderType: "takeaway",
      lines: [
        makeLine({
          lineId: "l1",
          nameDa: "Classic Burger",
          unitPriceØre: 6900,
          quantity: 2,
          modifierSummaryDa: "uden løg · ekstra ost",
        }),
      ],
    });

    render(<BasketView slug="demo-burger" />);

    expect(screen.getByText("Classic Burger")).toBeInTheDocument();
    expect(screen.getByText("uden løg · ekstra ost")).toBeInTheDocument();
    // 69 kr * 2 — appears both as the line price and (with only one line)
    // the basket total, so assert on the line item specifically.
    expect(
      within(screen.getByTestId("basket-line")).getByText("138,00 kr.")
    ).toBeInTheDocument();
  });

  it("computes the basket total across all lines", () => {
    useCartStore.setState({
      orderType: "takeaway",
      lines: [
        makeLine({ lineId: "l1", unitPriceØre: 6900, quantity: 1 }),
        makeLine({ lineId: "l2", nameDa: "Cola", unitPriceØre: 2500, quantity: 2 }),
      ],
    });

    render(<BasketView slug="demo-burger" />);

    expect(screen.getByTestId("basket-total")).toHaveTextContent("119,00 kr."); // 69 + 2*25
  });

  it("quantity stepper updates the store and clamps at 1", async () => {
    const user = userEvent.setup();
    useCartStore.setState({
      orderType: "takeaway",
      lines: [makeLine({ lineId: "l1", quantity: 1 })],
    });

    render(<BasketView slug="demo-burger" />);

    await user.click(screen.getByRole("button", { name: "Flere" }));
    expect(useCartStore.getState().lines[0].quantity).toBe(2);

    await user.click(screen.getByRole("button", { name: "Færre" }));
    expect(useCartStore.getState().lines[0].quantity).toBe(1);

    // Decrement button is disabled at the floor, so this must not go to 0.
    expect(screen.getByRole("button", { name: "Færre" })).toBeDisabled();
  });

  it("removes a line from the store", async () => {
    const user = userEvent.setup();
    useCartStore.setState({
      orderType: "takeaway",
      lines: [
        makeLine({ lineId: "l1", nameDa: "Classic Burger" }),
        makeLine({ lineId: "l2", nameDa: "Cola" }),
      ],
    });

    render(<BasketView slug="demo-burger" />);

    const removeButtons = screen.getAllByRole("button", { name: "Fjern" });
    await user.click(removeButtons[0]);

    expect(useCartStore.getState().lines).toHaveLength(1);
    expect(useCartStore.getState().lines[0].nameDa).toBe("Cola");
  });

  it("has 'Tilbage' and 'Til betaling' navigation targets", () => {
    useCartStore.setState({
      orderType: "takeaway",
      lines: [makeLine()],
    });

    render(<BasketView slug="demo-burger" />);

    expect(screen.getByRole("link", { name: "Tilbage" })).toHaveAttribute(
      "href",
      "/kiosk/demo-burger/menu"
    );
    expect(screen.getByRole("link", { name: "Til betaling" })).toHaveAttribute(
      "href",
      "/kiosk/demo-burger/betaling"
    );
  });
});
