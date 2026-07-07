"use client";

import { useRouter } from "next/navigation";
import type { RestaurantMembership } from "@/lib/admin-auth";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

// Plain (non-component, non-hook) module-level function — writing to
// document.cookie from inside the component function itself trips the
// react-hooks/immutability lint rule ("modifying a variable defined outside
// a component"), which can't tell a user-triggered event-handler write from
// a render-time mutation. Factoring the actual write out here sidesteps that
// false positive without disabling the rule.
function setAdminRestaurantCookie(restaurantId: string) {
  document.cookie = `admin_restaurant_id=${restaurantId}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
}

// Shown by the /admin layout when the logged-in user has more than one
// restaurant_members row and no (or a stale) `admin_restaurant_id` cookie
// selection yet (resolveAdminAccess's "select-restaurant" branch, Task 8
// brief: "Multiple memberships -> simple switcher"). Picking one writes the
// cookie client-side and refreshes so the server layout re-reads it and
// resolves straight to "ok" on the next render.
export function RestaurantSwitcher({ memberships }: { memberships: RestaurantMembership[] }) {
  const router = useRouter();

  function choose(restaurantId: string) {
    setAdminRestaurantCookie(restaurantId);
    router.refresh();
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-2xl font-semibold">Vælg restaurant</h1>
      <div className="flex flex-col gap-3">
        {memberships.map((membership) => (
          <button
            key={membership.restaurantId}
            type="button"
            onClick={() => choose(membership.restaurantId)}
            className="rounded-lg bg-zinc-900 px-6 py-3 font-semibold text-white dark:bg-white dark:text-zinc-900"
          >
            {membership.restaurantName}
          </button>
        ))}
      </div>
    </div>
  );
}
