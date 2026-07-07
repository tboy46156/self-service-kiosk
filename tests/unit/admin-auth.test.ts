import { describe, expect, it, vi } from "vitest";
import {
  fetchMemberships,
  mapAuthErrorToDanish,
  resolveAdminAccess,
  type RestaurantMembership,
} from "@/lib/admin-auth";

function membership(overrides: Partial<RestaurantMembership> = {}): RestaurantMembership {
  return {
    restaurantId: "r1",
    restaurantName: "Demo Burger",
    role: "owner",
    ...overrides,
  };
}

describe("resolveAdminAccess", () => {
  it("no memberships -> no-access", () => {
    expect(resolveAdminAccess([], null)).toEqual({ kind: "no-access" });
  });

  it("exactly one membership -> ok with that membership, regardless of selection", () => {
    const only = membership();
    expect(resolveAdminAccess([only], null)).toEqual({ kind: "ok", membership: only });
    expect(resolveAdminAccess([only], "some-other-id")).toEqual({ kind: "ok", membership: only });
  });

  it("multiple memberships, no selection -> select-restaurant with all memberships", () => {
    const a = membership({ restaurantId: "r1", restaurantName: "Demo Burger" });
    const b = membership({ restaurantId: "r2", restaurantName: "Burger Klubben" });
    expect(resolveAdminAccess([a, b], null)).toEqual({
      kind: "select-restaurant",
      memberships: [a, b],
    });
  });

  it("multiple memberships, valid selection -> ok with the selected membership", () => {
    const a = membership({ restaurantId: "r1", restaurantName: "Demo Burger" });
    const b = membership({ restaurantId: "r2", restaurantName: "Burger Klubben" });
    expect(resolveAdminAccess([a, b], "r2")).toEqual({ kind: "ok", membership: b });
  });

  it("multiple memberships, selection matches neither -> select-restaurant (stale cookie)", () => {
    const a = membership({ restaurantId: "r1" });
    const b = membership({ restaurantId: "r2" });
    expect(resolveAdminAccess([a, b], "r-unknown")).toEqual({
      kind: "select-restaurant",
      memberships: [a, b],
    });
  });
});

describe("mapAuthErrorToDanish", () => {
  it("maps invalid login credentials to a Danish message", () => {
    expect(mapAuthErrorToDanish("Invalid login credentials")).toBe(
      "Forkert e-mail eller adgangskode."
    );
  });

  it("maps unconfirmed email to a Danish message", () => {
    expect(mapAuthErrorToDanish("Email not confirmed")).toBe(
      "E-mailen er ikke bekræftet endnu. Kontakt os for hjælp."
    );
  });

  it("falls back to a generic Danish message for unknown errors", () => {
    expect(mapAuthErrorToDanish("some unexpected gotrue error")).toBe(
      "Der opstod en fejl — prøv igen."
    );
  });

  it("falls back for null/undefined", () => {
    expect(mapAuthErrorToDanish(null)).toBe("Der opstod en fejl — prøv igen.");
    expect(mapAuthErrorToDanish(undefined)).toBe("Der opstod en fejl — prøv igen.");
  });
});

describe("fetchMemberships", () => {
  it("maps restaurant_members rows (joined with restaurants) to RestaurantMembership[]", async () => {
    const eq = vi.fn().mockResolvedValue({
      data: [
        { role: "owner", restaurants: { id: "r1", name: "Demo Burger" } },
        { role: "staff", restaurants: { id: "r2", name: "Burger Klubben" } },
      ],
      error: null,
    });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const client = { from } as unknown as Parameters<typeof fetchMemberships>[0];

    const result = await fetchMemberships(client, "user-1");

    expect(from).toHaveBeenCalledWith("restaurant_members");
    expect(eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(result).toEqual([
      { restaurantId: "r1", restaurantName: "Demo Burger", role: "owner" },
      { restaurantId: "r2", restaurantName: "Burger Klubben", role: "staff" },
    ]);
  });

  it("returns an empty array on error", async () => {
    const eq = vi.fn().mockResolvedValue({ data: null, error: { message: "boom" } });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const client = { from } as unknown as Parameters<typeof fetchMemberships>[0];

    const result = await fetchMemberships(client, "user-1");
    expect(result).toEqual([]);
  });

  it("skips rows whose joined restaurant is missing (defense in depth)", async () => {
    const eq = vi.fn().mockResolvedValue({
      data: [
        { role: "owner", restaurants: null },
        { role: "staff", restaurants: { id: "r2", name: "Burger Klubben" } },
      ],
      error: null,
    });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const client = { from } as unknown as Parameters<typeof fetchMemberships>[0];

    const result = await fetchMemberships(client, "user-1");
    expect(result).toEqual([{ restaurantId: "r2", restaurantName: "Burger Klubben", role: "staff" }]);
  });
});
