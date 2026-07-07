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
});
