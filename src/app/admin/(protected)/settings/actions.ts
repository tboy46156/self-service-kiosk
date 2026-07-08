"use server";

// Restaurant settings mutation (Task 10 brief part 2). Same Server Action
// pattern as ../menu/actions.ts: every action re-derives the caller's
// restaurant from their session via requireAdminRestaurant (never trusts a
// client-supplied restaurant id), writes through the cookie-backed
// AUTHENTICATED client so RLS is the real enforcement boundary (migration
// 20260708090000: owner-only UPDATE, column-scoped grant restricted to
// `name`/`settings`), and only ever writes the two whitelisted fields this
// form collects — `name` and a merged `settings` payload built by
// buildSettingsPayload. There is deliberately no `slug`/`active` field in
// this form or in the update payload below (brief: "no update path for
// slug/active from this UI").
import { revalidatePath } from "next/cache";
import { requireAdminRestaurant } from "@/lib/admin-restaurant-server";
import { buildSettingsPayload, parseSettingsInput } from "@/lib/admin-settings";
import { getRestaurantSettingsAdmin } from "@/lib/admin-settings-data";
import type { ActionState } from "./action-state";

const GENERIC_ERROR_DA = "Der opstod en fejl — prøv igen.";
const OWNER_ONLY_ERROR_DA =
  "Kun ejeren kan ændre indstillinger. Kontakt en ejer af restauranten.";

export async function updateRestaurantSettingsAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();

  const name = formData.get("name");
  const welcomeText = formData.get("welcomeText");

  const parsed = parseSettingsInput({
    name: typeof name === "string" ? name : "",
    welcomeText: typeof welcomeText === "string" ? welcomeText : "",
  });
  if (!parsed.ok) return { error: parsed.error };

  const current = await getRestaurantSettingsAdmin(supabase, restaurantId);
  const settingsPayload = buildSettingsPayload(current?.settingsRaw ?? {}, parsed.value.welcomeText);

  const { error } = await supabase
    .from("restaurants")
    // WHITELIST: name + settings only. Never slug/active — see file header.
    .update({ name: parsed.value.name, settings: settingsPayload })
    .eq("id", restaurantId);

  if (error) {
    // A staff (non-owner) member's write is rejected by RLS (no matching
    // row for the update's `using` clause) — supabase-js reports that as
    // either a permission error or a 0-row no-op depending on the exact
    // RLS/grant shape; treat any failure here as the owner-only message
    // since that's the only write policy on this table.
    return { error: error.code === "42501" ? OWNER_ONLY_ERROR_DA : GENERIC_ERROR_DA };
  }

  revalidatePath("/admin/settings");
  revalidatePath("/kiosk/[slug]", "page"); // kiosk start screen shows name/welcome text
  return { error: null };
}
