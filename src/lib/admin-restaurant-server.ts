import "server-only";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { fetchMemberships, resolveAdminAccess } from "@/lib/admin-auth";

// Shared server-side "which restaurant is this admin request scoped to"
// resolution (Task 9), reusing the exact same resolveAdminAccess logic the
// Task 8 (protected) layout already applies. Used by:
//  - src/app/admin/(protected)/menu/**/page.tsx (Server Components that
//    need restaurantId + an authenticated client for reads) — Server
//    Components can't consume the layout's React Context
//    (AdminRestaurantProvider is a client-only mechanism for handing the
//    value down to Client Component descendants), so each page re-resolves
//    it server-side instead.
//  - src/app/admin/(protected)/menu/actions.ts's Server Actions (defense in
//    depth per the bundled docs' Security section — every action
//    re-derives identity/authorization from the session, never trusts a
//    client-supplied restaurant_id).
//
// Deliberately NOT wired into the (protected) layout itself — that file is
// Task 8's own reviewed/tested gate; duplicating this one small resolution
// there is a smaller risk than modifying already-shipped auth-gating code
// for a new task.
export async function requireAdminRestaurant() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;
  if (!user) redirect("/admin/login");

  const memberships = await fetchMemberships(supabase, user.sub);
  const cookieStore = await cookies();
  const selectedRestaurantId = cookieStore.get("admin_restaurant_id")?.value ?? null;
  const access = resolveAdminAccess(memberships, selectedRestaurantId);

  if (access.kind !== "ok") {
    // Defense in depth only — the (protected) layout already blocks
    // rendering any page/form that could reach this with no/ambiguous
    // restaurant selection.
    throw new Error("no_admin_restaurant");
  }

  return {
    supabase,
    restaurantId: access.membership.restaurantId,
    restaurantName: access.membership.restaurantName,
    // Task 10: the settings page needs to know owner-vs-staff to render a
    // read-only view for staff (the settings UPDATE policy is owner-only —
    // see migration 20260708090000). Other callers (menu actions/pages)
    // simply don't destructure this field.
    role: access.membership.role,
  };
}
