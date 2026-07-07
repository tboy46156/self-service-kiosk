import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { fetchMemberships, resolveAdminAccess } from "@/lib/admin-auth";
import { NoAccessScreen } from "../no-access-screen";
import { RestaurantSwitcher } from "../restaurant-switcher";
import { AdminRestaurantProvider } from "../admin-restaurant-context";

// Protects every route under /admin/** (Task 8 brief, part 3): unauthenticated
// -> redirect to /admin/login. Authenticated but no restaurant_members row
// -> "ingen adgang". Multiple memberships with no (or a stale) selection ->
// the switcher, which blocks `children` entirely until one is chosen — this
// is deliberate: Task 9/10 pages under /admin/** all need to know which
// restaurant they're scoped to, so resolving that here (not per-page) keeps
// every future admin page automatically tenant-scoped.
//
// The actual decision logic (no-access / select-restaurant / ok) lives in
// the unit-tested resolveAdminAccess() (src/lib/admin-auth.ts) — this file
// is thin wiring around next/headers + next/navigation that can't
// meaningfully be exercised under vitest (cookies()/redirect() both require
// a real Next.js request context) and is instead verified by the manual dev
// server walkthrough (task-8-report.md).
//
// This layout lives inside the `(protected)` route group
// (src/app/admin/(protected)/), NOT at src/app/admin/layout.tsx directly —
// a layout there would also wrap src/app/admin/login/page.tsx (a route
// segment does not opt out of its ancestors' layouts just because it's a
// sibling folder), which would infinite-redirect: unauthenticated visitor
// hits /admin/login -> this layout -> no session -> redirect("/admin/login")
// -> same layout again. The route group's URL is invisible (`(protected)`
// contributes no path segment), so this still resolves at exactly `/admin`.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  if (!user) redirect("/admin/login");

  const memberships = await fetchMemberships(supabase, user.sub);
  const cookieStore = await cookies();
  const selectedRestaurantId = cookieStore.get("admin_restaurant_id")?.value ?? null;
  const access = resolveAdminAccess(memberships, selectedRestaurantId);

  if (access.kind === "no-access") {
    return <NoAccessScreen />;
  }

  if (access.kind === "select-restaurant") {
    return <RestaurantSwitcher memberships={access.memberships} />;
  }

  return <AdminRestaurantProvider value={access.membership}>{children}</AdminRestaurantProvider>;
}
