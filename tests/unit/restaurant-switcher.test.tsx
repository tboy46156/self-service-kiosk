import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RestaurantSwitcher } from "@/app/admin/restaurant-switcher";
import type { RestaurantMembership } from "@/lib/admin-auth";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const memberships: RestaurantMembership[] = [
  { restaurantId: "r1", restaurantName: "Demo Burger", role: "owner" },
  { restaurantId: "r2", restaurantName: "Burger Klubben", role: "staff" },
];

describe("RestaurantSwitcher", () => {
  beforeEach(() => {
    refresh.mockClear();
    document.cookie = "admin_restaurant_id=; path=/; max-age=0";
  });

  it("lists every membership's restaurant name", () => {
    render(<RestaurantSwitcher memberships={memberships} />);
    expect(screen.getByRole("button", { name: "Demo Burger" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Burger Klubben" })).toBeInTheDocument();
  });

  it("picking a restaurant sets the admin_restaurant_id cookie and refreshes", async () => {
    const user = userEvent.setup();
    render(<RestaurantSwitcher memberships={memberships} />);

    await user.click(screen.getByRole("button", { name: "Burger Klubben" }));

    await waitFor(() => expect(document.cookie).toContain("admin_restaurant_id=r2"));
    expect(refresh).toHaveBeenCalled();
  });
});
