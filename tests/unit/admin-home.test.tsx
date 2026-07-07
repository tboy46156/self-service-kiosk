import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AdminHomePage from "@/app/admin/(protected)/page";
import { AdminRestaurantProvider } from "@/app/admin/admin-restaurant-context";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/lib/supabase/browser", () => ({
  createClient: () => ({ auth: { signOut: vi.fn().mockResolvedValue({ error: null }) } }),
}));

describe("AdminHomePage", () => {
  it("shows the active restaurant's name", () => {
    render(
      <AdminRestaurantProvider value={{ restaurantId: "r1", restaurantName: "Demo Burger", role: "owner" }}>
        <AdminHomePage />
      </AdminRestaurantProvider>
    );

    expect(screen.getByText("Demo Burger")).toBeInTheDocument();
  });

  it("links Menu to /admin/menu (Task 9 built)", () => {
    render(
      <AdminRestaurantProvider value={{ restaurantId: "r1", restaurantName: "Demo Burger", role: "owner" }}>
        <AdminHomePage />
      </AdminRestaurantProvider>
    );

    const link = screen.getByRole("link", { name: /Menu/i });
    expect(link).toHaveAttribute("href", "/admin/menu");
  });

  it("shows placeholder nav for Ordrer / Enheder / Indstillinger, all disabled (Task 10 not built yet)", () => {
    render(
      <AdminRestaurantProvider value={{ restaurantId: "r1", restaurantName: "Demo Burger", role: "owner" }}>
        <AdminHomePage />
      </AdminRestaurantProvider>
    );

    for (const label of ["Ordrer", "Enheder", "Indstillinger"]) {
      const button = screen.getByRole("button", { name: new RegExp(label, "i") });
      expect(button).toBeDisabled();
    }
  });

  it("has a logout button", () => {
    render(
      <AdminRestaurantProvider value={{ restaurantId: "r1", restaurantName: "Demo Burger", role: "owner" }}>
        <AdminHomePage />
      </AdminRestaurantProvider>
    );

    expect(screen.getByRole("button", { name: "Log ud" })).toBeInTheDocument();
  });
});
