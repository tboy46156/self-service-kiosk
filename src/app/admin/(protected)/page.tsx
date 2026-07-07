"use client";

import Link from "next/link";
import { useAdminRestaurant } from "../admin-restaurant-context";
import { LogoutButton } from "../logout-button";

// Admin home: restaurant name + nav for Menu / Ordrer / Enheder /
// Indstillinger. Menu (Task 9) is now a real route; Ordrer/Enheder/
// Indstillinger (Task 10) stay disabled placeholder buttons rather than
// half-built routes until that task lands.
const STUB_NAV = [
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
        <Link
          href="/admin/menu"
          className="flex flex-col items-center gap-1 rounded-xl border border-zinc-200 px-4 py-6 text-center hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
        >
          <span className="font-semibold">Menu</span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">Menukort</span>
        </Link>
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
