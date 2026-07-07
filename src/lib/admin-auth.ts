// Admin auth support: restaurant-membership lookup + pure access-resolution
// logic for the protected /admin/** layout (Task 8), and Supabase Auth error
// -> plain-Danish message mapping for the login form. Mirrors the shape of
// src/lib/menu.ts / src/lib/kds-data.ts (DI'd SupabaseClient, pure functions
// factored out so they're unit-testable without a real client or React) and
// src/lib/checkout.ts (message-substring error mapping).
import type { SupabaseClient } from "@supabase/supabase-js";

export type RestaurantMembership = {
  restaurantId: string;
  restaurantName: string;
  role: "owner" | "staff";
};

type RawMembershipRow = {
  role: string;
  restaurants: { id: string; name: string } | null;
};

/** Every restaurant the given user belongs to. RLS (`members_read_own`,
 * `TO authenticated`, Task 4 + Task 7's `TO authenticated` fix) already
 * restricts rows to the caller's own memberships when `client` is an
 * authenticated user's client — the explicit `.eq("user_id", userId)` below
 * is defense in depth, not the only guard, same convention as menu.ts. */
export async function fetchMemberships(
  client: SupabaseClient,
  userId: string
): Promise<RestaurantMembership[]> {
  const { data, error } = await client
    .from("restaurant_members")
    .select("role, restaurants(id, name)")
    .eq("user_id", userId);

  if (error || !data) return [];

  return (data as unknown as RawMembershipRow[])
    .filter((row): row is RawMembershipRow & { restaurants: { id: string; name: string } } =>
      row.restaurants !== null
    )
    .map((row) => ({
      restaurantId: row.restaurants.id,
      restaurantName: row.restaurants.name,
      role: row.role === "owner" ? "owner" : "staff",
    }));
}

export type AdminAccessResult =
  | { kind: "no-access" }
  | { kind: "select-restaurant"; memberships: RestaurantMembership[] }
  | { kind: "ok"; membership: RestaurantMembership };

/** Decides what the protected /admin/** layout should render, given the
 * caller's memberships and a previously-selected restaurant id (from the
 * `admin_restaurant_id` cookie, or null if unset). Zero memberships -> the
 * "ingen adgang" screen. Exactly one -> straight in, no switcher needed
 * (matches the brief: "multiple memberships -> switcher; single ->
 * straight in"). Multiple with no/stale selection -> the switcher. */
export function resolveAdminAccess(
  memberships: RestaurantMembership[],
  selectedRestaurantId: string | null
): AdminAccessResult {
  if (memberships.length === 0) return { kind: "no-access" };
  if (memberships.length === 1) return { kind: "ok", membership: memberships[0] };

  const selected = selectedRestaurantId
    ? memberships.find((m) => m.restaurantId === selectedRestaurantId)
    : undefined;

  return selected ? { kind: "ok", membership: selected } : { kind: "select-restaurant", memberships };
}

// Known Supabase Auth (GoTrue) error messages for password-based login.
// Message-only substring match, same convention as checkout.ts's
// mapOrderErrorToDanish (GoTrue sometimes wraps the base message).
const AUTH_ERROR_MESSAGES_DA: Record<string, string> = {
  "Invalid login credentials": "Forkert e-mail eller adgangskode.",
  "Email not confirmed": "E-mailen er ikke bekræftet endnu. Kontakt os for hjælp.",
};

const AUTH_FALLBACK_ERROR_DA = "Der opstod en fejl — prøv igen.";

/** Maps a Supabase Auth error message to a plain-Danish, owner-facing
 * message for the login form. No self-signup in v1 — wrong credentials are
 * the expected/common case, not a system error. */
export function mapAuthErrorToDanish(message: string | null | undefined): string {
  if (!message) return AUTH_FALLBACK_ERROR_DA;

  const matchedCode = Object.keys(AUTH_ERROR_MESSAGES_DA).find((code) =>
    message.includes(code)
  );

  return matchedCode ? AUTH_ERROR_MESSAGES_DA[matchedCode] : AUTH_FALLBACK_ERROR_DA;
}
