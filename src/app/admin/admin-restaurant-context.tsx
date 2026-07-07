"use client";

import { createContext, useContext } from "react";
import type { RestaurantMembership } from "@/lib/admin-auth";

// React Context is the documented way to pass server-resolved data down to
// client components inside a layout's `children` slot in the App Router
// (node_modules/next/dist/docs/01-app/02-guides/authentication.md, "Context
// Providers" — the provider must be a Client Component, but is fed a value
// computed on the server in layout.tsx). The membership the layout already
// resolved (single membership, or a chosen one from the switcher) is passed
// down this way so /admin/page.tsx (and later Task 9/10 pages) don't have to
// re-fetch or re-derive it.
const AdminRestaurantContext = createContext<RestaurantMembership | null>(null);

export function AdminRestaurantProvider({
  value,
  children,
}: {
  value: RestaurantMembership;
  children: React.ReactNode;
}) {
  return (
    <AdminRestaurantContext.Provider value={value}>{children}</AdminRestaurantContext.Provider>
  );
}

export function useAdminRestaurant(): RestaurantMembership {
  const value = useContext(AdminRestaurantContext);
  if (!value) {
    throw new Error("useAdminRestaurant must be used within AdminRestaurantProvider");
  }
  return value;
}
