import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { CartLine } from "@/lib/cart";
import { useCartStore } from "@/lib/cart-store";
import { CheckoutView } from "@/app/kiosk/[slug]/betaling/checkout-view";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

const rpc = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));

function makeLine(overrides: Partial<CartLine> = {}): CartLine {
  return {
    lineId: "line-1",
    itemId: "item-classic",
    nameDa: "Classic Burger",
    unitPriceØre: 6900,
    quantity: 2,
    removedIngredientIds: [],
    extraIngredientIds: ["ing-bacon"],
    optionIds: ["opt-bbq"],
    modifierSummaryDa: "ekstra Bacon · BBQ",
    ...overrides,
  };
}

describe("CheckoutView", () => {
  beforeEach(() => {
    push.mockClear();
    rpc.mockReset();
    useCartStore.setState({ orderType: "takeaway", lines: [makeLine()] });
  });

  it("shows a friendly message and no Betal button when the cart is empty", () => {
    useCartStore.setState({ orderType: "takeaway", lines: [] });
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    expect(screen.getByText(/kurv er tom/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Betal" })).not.toBeInTheDocument();
  });

  it("shows the order type and total computed from the cart", () => {
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    expect(screen.getByText("Tag med")).toBeInTheDocument();
    // (69 kr + 8 kr extra assumed already baked into unitPriceØre) * 2 = 138,00 kr.
    expect(screen.getByTestId("checkout-total")).toHaveTextContent("138,00 kr.");
  });

  it("calls create_order with the cart mapped to the RPC's line shape and the restaurant id", async () => {
    rpc.mockResolvedValue({
      data: { order_id: "o1", order_number: 7, total_ore: 13800, status: "paid" },
      error: null,
    });
    const user = userEvent.setup();
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    await user.click(screen.getByRole("button", { name: "Betal" }));

    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    const [fnName, args] = rpc.mock.calls[0];
    expect(fnName).toBe("create_order");
    expect(args.payload).toMatchObject({
      restaurant_id: "r1",
      order_type: "takeaway",
      lines: [
        {
          item_id: "item-classic",
          quantity: 2,
          removed_ingredient_ids: [],
          extra_ingredient_ids: ["ing-bacon"],
          option_ids: ["opt-bbq"],
        },
      ],
    });
    expect(typeof args.payload.idempotency_key).toBe("string");
    expect(args.payload.idempotency_key.length).toBeGreaterThan(0);
  });

  it("disables the Betal button while the request is in flight, preventing a double-tap from firing twice", async () => {
    let resolveRpc: (value: unknown) => void;
    rpc.mockReturnValue(
      new Promise((resolve) => {
        resolveRpc = resolve;
      })
    );
    const user = userEvent.setup();
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    const button = screen.getByRole("button", { name: "Betal" });
    await user.click(button);
    expect(button).toBeDisabled();

    // A second tap while still in flight must not trigger a second call.
    await user.click(button);
    expect(rpc).toHaveBeenCalledTimes(1);

    resolveRpc!({
      data: { order_id: "o1", order_number: 1, total_ore: 13800, status: "paid" },
      error: null,
    });
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("reuses the SAME idempotency key across a failed attempt and a retry", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "item_inactive" } });
    rpc.mockResolvedValueOnce({
      data: { order_id: "o1", order_number: 3, total_ore: 13800, status: "paid" },
      error: null,
    });
    const user = userEvent.setup();
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    await user.click(screen.getByRole("button", { name: "Betal" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "Betal" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));

    const firstKey = rpc.mock.calls[0][1].payload.idempotency_key;
    const secondKey = rpc.mock.calls[1][1].payload.idempotency_key;
    expect(secondKey).toBe(firstKey);
  });

  it("maps a known RPC error to a plain-Danish message with a back-to-menu action, and re-enables the button", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "item_inactive" } });
    const user = userEvent.setup();
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    await user.click(screen.getByRole("button", { name: "Betal" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/ikke tilgængelig/i);
    expect(screen.getByRole("link", { name: /menuen/i })).toHaveAttribute(
      "href",
      "/kiosk/demo-burger/menu"
    );
    expect(screen.getByRole("button", { name: "Betal" })).not.toBeDisabled();
  });

  it("on success: clears the cart and navigates to the confirmation screen with the RPC response data", async () => {
    rpc.mockResolvedValue({
      data: { order_id: "o1", order_number: 42, total_ore: 13800, status: "paid" },
      error: null,
    });
    const user = userEvent.setup();
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    await user.click(screen.getByRole("button", { name: "Betal" }));

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(useCartStore.getState().lines).toEqual([]);
    expect(useCartStore.getState().orderType).toBeNull();

    const [url] = push.mock.calls[0];
    expect(url).toContain("/kiosk/demo-burger/bekraeftelse");
    expect(url).toContain("orderNumber=42");
    expect(url).toContain("total=13800");
    expect(url).toContain("type=takeaway");
  });
});
