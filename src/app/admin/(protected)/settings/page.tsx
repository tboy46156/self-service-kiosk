import Link from "next/link";
import { requireAdminRestaurant } from "@/lib/admin-restaurant-server";
import { getRestaurantSettingsAdmin } from "@/lib/admin-settings-data";
import { SettingsForm } from "./settings-form";

// Restaurant settings page (Task 10 brief part 2): edit restaurant name +
// the kiosk welcome text, owner-only per the migration
// 20260708090000_owner_restaurant_settings_write.sql RLS policy. Staff
// (role='staff') see the same values in a read-only view — the write would
// be rejected by RLS anyway, but showing a disabled form up front avoids a
// staff member filling it out only to hit an error on submit.
export default async function AdminSettingsPage() {
  const { supabase, restaurantId, restaurantName, role } = await requireAdminRestaurant();
  const settings = await getRestaurantSettingsAdmin(supabase, restaurantId);

  const name = settings?.name ?? restaurantName;
  const welcomeText = settings?.welcomeText ?? "";

  return (
    <div className="flex flex-1 flex-col gap-8 p-8">
      <div>
        <Link href="/admin" className="text-sm text-zinc-500 hover:underline dark:text-zinc-400">
          ← {restaurantName}
        </Link>
        <h1 className="text-2xl font-semibold">Indstillinger</h1>
      </div>

      {role === "owner" ? (
        <SettingsForm name={name} welcomeText={welcomeText} />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Kun ejeren kan ændre indstillinger. Du kan se de nuværende værdier herunder.
          </p>
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Restaurantnavn</span>
            <span>{name}</span>
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-semibold">Velkomsttekst</span>
            <span>{welcomeText || "(ingen)"}</span>
          </div>
        </div>
      )}
    </div>
  );
}
