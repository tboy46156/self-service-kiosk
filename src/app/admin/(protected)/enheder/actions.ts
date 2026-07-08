"use server";

// Every mutation the /admin/enheder page performs (Task 11). Same Server
// Action security model as ../menu/actions.ts and ../settings/actions.ts
// (per node_modules/next/dist/docs/01-app/02-guides/server-actions.md's
// "Security" section): every action re-derives the caller's restaurant from
// their session via requireAdminRestaurant (never trusts a client-supplied
// restaurant_id), and writes through the cookie-backed AUTHENTICATED client
// so the Task 11 migration's RLS (members insert, owner-only update/delete)
// is the real enforcement boundary — not these checks.
//
// Pairing codes: generated + hashed server-side here; only the HASH is
// stored (devices.pairing_code_hash). The plaintext code is returned to the
// page exactly once (createDeviceAction's CreateDeviceState.code) and never
// persisted.
import { revalidatePath } from "next/cache";
import { requireAdminRestaurant } from "@/lib/admin-restaurant-server";
import { parseDeviceInput } from "@/lib/admin-devices";
import {
  generatePairingCode,
  hashPairingCode,
  PAIRING_CODE_TTL_MS,
} from "@/lib/devices/pairing-code";
import type { ActionState, CreateDeviceState } from "./action-state";

const GENERIC_ERROR_DA = "Der opstod en fejl — prøv igen.";
const OWNER_ONLY_ERROR_DA = "Kun ejeren kan ændre enheder.";

export async function createDeviceAction(
  _prevState: CreateDeviceState,
  formData: FormData
): Promise<CreateDeviceState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();

  const name = formData.get("name");
  const kind = formData.get("kind");

  const parsed = parseDeviceInput({
    name: typeof name === "string" ? name : "",
    kind: typeof kind === "string" ? kind : "",
  });
  if (!parsed.ok) return { error: parsed.error, code: null, deviceName: null };

  const code = generatePairingCode();
  const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS).toISOString();

  const { error } = await supabase.from("devices").insert({
    restaurant_id: restaurantId,
    kind: parsed.value.kind,
    name: parsed.value.name,
    status: "pending",
    pairing_code_hash: hashPairingCode(code),
    pairing_code_expires_at: expiresAt,
  });

  if (error) {
    return { error: GENERIC_ERROR_DA, code: null, deviceName: null };
  }

  revalidatePath("/admin/enheder");
  return { error: null, code, deviceName: parsed.value.name };
}

// Re-issue a pairing code for an existing device (re-pair a revoked or
// already-paired one). Flips it back to `pending` with a fresh code+expiry.
// Owner-only via RLS (devices_owner_update).
export async function regenerateCodeAction(
  _prevState: CreateDeviceState,
  formData: FormData
): Promise<CreateDeviceState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();

  const deviceId = formData.get("deviceId");
  if (typeof deviceId !== "string" || deviceId.length === 0) {
    return { error: GENERIC_ERROR_DA, code: null, deviceName: null };
  }

  const code = generatePairingCode();
  const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS).toISOString();

  const { data, error } = await supabase
    .from("devices")
    .update({
      status: "pending",
      pairing_code_hash: hashPairingCode(code),
      pairing_code_expires_at: expiresAt,
      paired_at: null,
    })
    .eq("id", deviceId)
    .eq("restaurant_id", restaurantId)
    .select("name")
    .maybeSingle();

  if (error) {
    return {
      error: error.code === "42501" ? OWNER_ONLY_ERROR_DA : GENERIC_ERROR_DA,
      code: null,
      deviceName: null,
    };
  }
  if (!data) {
    // 0 rows updated — RLS blocked it (staff, not owner) or the id is
    // foreign to this restaurant.
    return { error: OWNER_ONLY_ERROR_DA, code: null, deviceName: null };
  }

  revalidatePath("/admin/enheder");
  return { error: null, code, deviceName: data.name as string };
}

export async function revokeDeviceAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();

  const deviceId = formData.get("deviceId");
  if (typeof deviceId !== "string" || deviceId.length === 0) {
    return { error: GENERIC_ERROR_DA };
  }

  const { data, error } = await supabase
    .from("devices")
    .update({ status: "revoked", pairing_code_hash: null, pairing_code_expires_at: null })
    .eq("id", deviceId)
    .eq("restaurant_id", restaurantId)
    .select("id")
    .maybeSingle();

  if (error) return { error: error.code === "42501" ? OWNER_ONLY_ERROR_DA : GENERIC_ERROR_DA };
  if (!data) return { error: OWNER_ONLY_ERROR_DA };

  revalidatePath("/admin/enheder");
  return { error: null };
}

export async function deleteDeviceAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();

  const deviceId = formData.get("deviceId");
  if (typeof deviceId !== "string" || deviceId.length === 0) {
    return { error: GENERIC_ERROR_DA };
  }

  const { data, error } = await supabase
    .from("devices")
    .delete()
    .eq("id", deviceId)
    .eq("restaurant_id", restaurantId)
    .select("id")
    .maybeSingle();

  if (error) return { error: error.code === "42501" ? OWNER_ONLY_ERROR_DA : GENERIC_ERROR_DA };
  if (!data) return { error: OWNER_ONLY_ERROR_DA };

  revalidatePath("/admin/enheder");
  return { error: null };
}
