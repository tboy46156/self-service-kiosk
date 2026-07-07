import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { useCartStore } from "@/lib/cart-store";
import { IdleResetController } from "@/app/kiosk/[slug]/idle-reset-controller";

const push = vi.fn();
let pathname = "/kiosk/demo-burger/menu";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => pathname,
}));

describe("IdleResetController", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    push.mockClear();
    useCartStore.setState({
      orderType: "dine_in",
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
      checkoutKey: null,
      checkoutInFlight: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses the 60s default timeout, clears the cart, and returns to the start screen on idle", () => {
    pathname = "/kiosk/demo-burger/menu";
    render(<IdleResetController slug="demo-burger" />);

    vi.advanceTimersByTime(59_999);
    expect(push).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(push).toHaveBeenCalledWith("/kiosk/demo-burger");
    expect(useCartStore.getState().lines).toEqual([]);
    expect(useCartStore.getState().orderType).toBeNull();
  });

  it("uses a shorter 15s timeout on the confirmation screen", () => {
    pathname = "/kiosk/demo-burger/bekraeftelse";
    render(<IdleResetController slug="demo-burger" />);

    vi.advanceTimersByTime(14_999);
    expect(push).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(push).toHaveBeenCalledWith("/kiosk/demo-burger");
  });

  it("resets the timer on pointer activity", () => {
    pathname = "/kiosk/demo-burger/menu";
    render(<IdleResetController slug="demo-burger" />);

    vi.advanceTimersByTime(59_000);
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(59_000);
    expect(push).not.toHaveBeenCalled();
  });

  it("defers the idle reset while a checkout request is in flight, then resets on a later idle period", () => {
    // Policy (review I1 / brief invariant): never yank the kiosk away from a
    // customer whose payment request is still being processed — the reset is
    // skipped while checkoutInFlight is set and retried by the re-armed
    // timer once the request has settled.
    pathname = "/kiosk/demo-burger/betaling";
    useCartStore.setState({ checkoutInFlight: true });
    render(<IdleResetController slug="demo-burger" />);

    vi.advanceTimersByTime(60_000);
    expect(push).not.toHaveBeenCalled();
    expect(useCartStore.getState().lines).toHaveLength(1); // cart untouched

    // The request settles; the customer walks away without touching anything.
    useCartStore.setState({ checkoutInFlight: false });

    vi.advanceTimersByTime(60_000); // the re-armed timer fires again
    expect(push).toHaveBeenCalledWith("/kiosk/demo-burger");
    expect(useCartStore.getState().lines).toEqual([]);
  });
});
