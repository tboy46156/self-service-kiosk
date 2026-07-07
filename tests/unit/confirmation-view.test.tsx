import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useCartStore } from "@/lib/cart-store";
import { ConfirmationView } from "@/app/kiosk/[slug]/bekraeftelse/confirmation-view";

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
}));

describe("ConfirmationView", () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
    useCartStore.setState({
      orderType: null,
      lines: [
        {
          lineId: "l1",
          itemId: "item-1",
          nameDa: "Classic Burger",
          unitPriceØre: 6900,
          quantity: 1,
          removedIngredientIds: [],
          extraIngredientIds: [],
          optionIds: [],
          modifierSummaryDa: "",
        },
      ],
    });
  });

  it("shows the order number very large, the order type and the total from the RPC response", () => {
    render(
      <ConfirmationView
        slug="demo-burger"
        orderNumber={42}
        totalOre={13800}
        orderType="takeaway"
      />
    );

    expect(screen.getByTestId("order-number")).toHaveTextContent("42");
    expect(screen.getByText("Tag med")).toBeInTheDocument();
    expect(screen.getByText("138,00 kr.")).toBeInTheDocument();
  });

  it("shows 'Spis her' for dine_in orders", () => {
    render(
      <ConfirmationView
        slug="demo-burger"
        orderNumber={1}
        totalOre={5000}
        orderType="dine_in"
      />
    );

    expect(screen.getByText("Spis her")).toBeInTheDocument();
  });

  it("'Ny bestilling' clears the cart and returns to the start screen", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmationView
        slug="demo-burger"
        orderNumber={42}
        totalOre={13800}
        orderType="takeaway"
      />
    );

    await user.click(screen.getByRole("button", { name: "Ny bestilling" }));

    expect(useCartStore.getState().lines).toEqual([]);
    expect(useCartStore.getState().orderType).toBeNull();
    expect(push).toHaveBeenCalledWith("/kiosk/demo-burger");
  });

  it("redirects to the start screen when there is no order number (e.g. direct navigation)", () => {
    render(
      <ConfirmationView
        slug="demo-burger"
        orderNumber={null}
        totalOre={null}
        orderType={null}
      />
    );

    expect(replace).toHaveBeenCalledWith("/kiosk/demo-burger");
    expect(screen.queryByTestId("order-number")).not.toBeInTheDocument();
  });
});
