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
// Task 11: CheckoutView now builds a device-scoped client per render via
// createDeviceClient("kiosk", slug) instead of importing the shared anon
// singleton — mock that factory instead.
vi.mock("@/lib/supabase/device-client", () => ({
  createDeviceClient: () => ({ rpc: (...args: unknown[]) => rpc(...args) }),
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
    useCartStore.setState({
      orderType: "takeaway",
      lines: [makeLine()],
      checkoutKey: null,
      checkoutInFlight: false,
    });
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

  // ---------------------------------------------------------------------
  // Review I1 reproductions: the idempotency key must be scoped to the
  // CART SESSION (survive unmount/remount), and an in-flight request whose
  // component has unmounted must never set state, navigate, or touch the
  // cart. Both scenarios below were traced in task-6-review.md.
  // ---------------------------------------------------------------------

  it("creates the checkout key in the store when the screen opens (before any tap)", async () => {
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    await waitFor(() =>
      expect(useCartStore.getState().checkoutKey).toEqual(expect.any(String))
    );
  });

  it("I1(a): remount with the same cart reuses the SAME idempotency key — navigate-away-and-back mid-request cannot mint a second key", async () => {
    // Request A never resolves inside the first mount's lifetime.
    let resolveFirst: (value: unknown) => void;
    rpc.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      })
    );
    rpc.mockResolvedValueOnce({
      data: { order_id: "o2", order_number: 2, total_ore: 13800, status: "paid" },
      error: null,
    });
    const user = userEvent.setup();

    const { unmount } = render(<CheckoutView slug="demo-burger" restaurantId="r1" />);
    await user.click(screen.getByRole("button", { name: "Betal" })); // request A, key K

    unmount(); // customer navigated away mid-request (back-nav / URL change)

    // Request A settles while no checkout screen is mounted (orphaned).
    resolveFirst!({
      data: { order_id: "o1", order_number: 1, total_ore: 13800, status: "paid" },
      error: null,
    });
    await waitFor(() =>
      expect(useCartStore.getState().checkoutInFlight).toBe(false)
    );

    // ...and back to checkout with the SAME cart.
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);
    await user.click(screen.getByRole("button", { name: "Betal" })); // request B

    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    const keyA = rpc.mock.calls[0][1].payload.idempotency_key;
    const keyB = rpc.mock.calls[1][1].payload.idempotency_key;
    // Same key -> create_order's idempotency short-circuit returns the SAME
    // order instead of creating a second one (proven at the db level in
    // tests/db/checkout.test.ts).
    expect(keyB).toBe(keyA);
  });

  it("I1(b): an orphaned response resolving after unmount never navigates, never clears the cart, and never sets state — no stale-confirmation hijack", async () => {
    let resolveRpc: (value: unknown) => void;
    rpc.mockReturnValue(
      new Promise((resolve) => {
        resolveRpc = resolve;
      })
    );
    const user = userEvent.setup();

    const { unmount } = render(<CheckoutView slug="demo-burger" restaurantId="r1" />);
    await user.click(screen.getByRole("button", { name: "Betal" })); // request in flight

    unmount(); // e.g. idle reset navigated the kiosk back to the start screen

    // The orphaned request now succeeds on the server.
    resolveRpc!({
      data: { order_id: "o1", order_number: 9, total_ore: 13800, status: "paid" },
      error: null,
    });
    // The finally-block must still clear the in-flight flag (store, not React
    // state) so idle reset is never deferred forever...
    await waitFor(() =>
      expect(useCartStore.getState().checkoutInFlight).toBe(false)
    );

    // ...but the continuation must be fully inert: no navigation to a stale
    // confirmation, and the cart (the NEXT customer's, potentially) untouched.
    expect(push).not.toHaveBeenCalled();
    expect(useCartStore.getState().lines).toHaveLength(1);
  });

  it("marks checkoutInFlight in the store while the request is pending (so idle reset can defer)", async () => {
    let resolveRpc: (value: unknown) => void;
    rpc.mockReturnValue(
      new Promise((resolve) => {
        resolveRpc = resolve;
      })
    );
    const user = userEvent.setup();
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    expect(useCartStore.getState().checkoutInFlight).toBe(false);
    await user.click(screen.getByRole("button", { name: "Betal" }));
    expect(useCartStore.getState().checkoutInFlight).toBe(true);

    resolveRpc!({
      data: { order_id: "o1", order_number: 1, total_ore: 13800, status: "paid" },
      error: null,
    });
    await waitFor(() =>
      expect(useCartStore.getState().checkoutInFlight).toBe(false)
    );
  });

  // ---------------------------------------------------------------------
  // Task 12: network-class auto-retry (safety-critical boundary — ONLY
  // network-class errors get auto-retried, with the SAME idempotency key).
  // ---------------------------------------------------------------------

  it("auto-retries a network-class failure and succeeds, reusing the SAME idempotency key, showing 'Prøver igen' meanwhile", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Failed to fetch" } });
    rpc.mockResolvedValueOnce({
      data: { order_id: "o1", order_number: 5, total_ore: 13800, status: "paid" },
      error: null,
    });
    const user = userEvent.setup();
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    await user.click(screen.getByRole("button", { name: "Betal" }));

    // Shows the retrying state while the backoff/second attempt is pending.
    expect(await screen.findByText(/Prøver igen/)).toBeInTheDocument();

    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    const firstKey = rpc.mock.calls[0][1].payload.idempotency_key;
    const secondKey = rpc.mock.calls[1][1].payload.idempotency_key;
    expect(secondKey).toBe(firstKey);

    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("does NOT auto-retry a business-rule rejection (item_inactive) — shows the error immediately, only one call", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "item_inactive" } });
    const user = userEvent.setup();
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    await user.click(screen.getByRole("button", { name: "Betal" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/ikke tilgængelig/i);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Prøver igen/)).not.toBeInTheDocument();
  });

  it("stops auto-retrying after MAX_AUTO_RETRIES network failures and shows the final error", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "Failed to fetch" } });
    const user = userEvent.setup();
    render(<CheckoutView slug="demo-burger" restaurantId="r1" />);

    await user.click(screen.getByRole("button", { name: "Betal" }));

    await waitFor(
      () => expect(screen.getByRole("alert")).toBeInTheDocument(),
      { timeout: 5000 }
    );
    // Initial attempt + MAX_AUTO_RETRIES (2) retries = 3 total calls.
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("button", { name: "Betal" })).not.toBeDisabled();
  }, 10000);
});
