// Admin settings data-fetch layer (Task 10) — mirrors admin-menu-data.ts's
// shape (DI'd SupabaseClient, restaurant_id-scoped reads under RLS).
import type { SupabaseClient } from "@supabase/supabase-js";
import { readWelcomeText } from "./admin-settings";

export type AdminRestaurantSettings = {
  name: string;
  welcomeText: string;
  /** The raw `settings` jsonb value, kept around so a subsequent write can
   * merge onto it (buildSettingsPayload in admin-settings.ts) instead of
   * clobbering any other key that might live in the column. */
  settingsRaw: unknown;
};

export async function getRestaurantSettingsAdmin(
  client: SupabaseClient,
  restaurantId: string
): Promise<AdminRestaurantSettings | null> {
  const { data, error } = await client
    .from("restaurants")
    .select("name, settings")
    .eq("id", restaurantId)
    .maybeSingle();

  if (error || !data) return null;

  return {
    name: data.name,
    welcomeText: readWelcomeText(data.settings),
    settingsRaw: data.settings,
  };
}
