"use client";

import { useAdminRestaurant } from "../admin-restaurant-context";
import { LogoutButton } from "../logout-button";

// Admin home: restaurant name + placeholder nav for Menu / Ordrer / Enheder
// / Indstillinger (Task 8 brief — Menu CRUD is Task 9, orders/pairing/
// settings is Task 10; both stay disabled buttons rather than real routes
// until those tasks land, so there is nothing half-built to 404 into).
const STUB_NAV = [
  { label: "Menu", hint: "Menukort (kommer snart)" },
  { label: "Ordrer", hint: "Ordrehistorik (kommer snart)" },
  { label: "Enheder", hint: "Enhedsparring (kommer snart)" },
  { label: "Indstillinger", hint: "Restaurantindstillinger (kommer snart)" },
] as const;

export default function AdminHomePage() {
  const restaurant = useAdminRestaurant();

  return (
    <div className="flex flex-1 flex-col gap-8 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{restaurant.restaurantName}</h1>
        <LogoutButton />
      </div>

      <nav className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {STUB_NAV.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled
            title={item.hint}
            className="flex flex-col items-center gap-1 rounded-xl border border-zinc-200 px-4 py-6 text-center opacity-50 dark:border-zinc-800"
          >
            <span className="font-semibold">{item.label}</span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{item.hint}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
