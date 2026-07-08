import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { hashPairingCode } from "@/lib/devices/pairing-code";
import { signDeviceToken, type DeviceKind } from "@/lib/device-jwt";

// Pairing endpoint (Task 11): the ONLY place an unauthenticated kiosk/KDS
// device can turn a 6-digit code into a device credential. Runs entirely
// server-side using the service-role client (src/lib/supabase/admin.ts,
// `import "server-only"`, never bundled to the browser) because the lookup
// (matching a pairing_code_hash before the device has any credential at
// all) cannot go through a Data API grant without exposing pairing-code
// hashes to anon — see the migration's own comment on why `devices` has no
// anon grant.
//
// Per node_modules/next/dist/docs/01-app/01-getting-started/
// 15-route-handlers.md: a plain `export async function POST(request:
// Request)` route handler under `app/**/route.ts`.
const GENERIC_ERROR_DA =
  "Koden er forkert eller udløbet. Bed en medarbejder om en ny kode.";

type PairRequestBody = {
  restaurantSlug?: unknown;
  kind?: unknown;
  code?: unknown;
};

export async function POST(request: Request) {
  let body: PairRequestBody;
  try {
    body = (await request.json()) as PairRequestBody;
  } catch {
    return NextResponse.json({ error: "Ugyldig forespørgsel." }, { status: 400 });
  }

  const { restaurantSlug, kind, code } = body;

  if (
    typeof restaurantSlug !== "string" ||
    restaurantSlug.length === 0 ||
    (kind !== "kiosk" && kind !== "kds") ||
    typeof code !== "string" ||
    !/^\d{6}$/.test(code)
  ) {
    return NextResponse.json({ error: GENERIC_ERROR_DA }, { status: 400 });
  }

  const deviceKind = kind as DeviceKind;

  const { data: restaurant } = await supabaseAdmin
    .from("restaurants")
    .select("id, active")
    .eq("slug", restaurantSlug)
    .maybeSingle();

  if (!restaurant || !restaurant.active) {
    return NextResponse.json({ error: GENERIC_ERROR_DA }, { status: 400 });
  }

  const codeHash = hashPairingCode(code);

  const { data: device } = await supabaseAdmin
    .from("devices")
    .select("id, name, pairing_code_expires_at")
    .eq("restaurant_id", restaurant.id)
    .eq("kind", deviceKind)
    .eq("pairing_code_hash", codeHash)
    .eq("status", "pending")
    .maybeSingle();

  if (!device) {
    return NextResponse.json({ error: GENERIC_ERROR_DA }, { status: 400 });
  }

  if (
    !device.pairing_code_expires_at ||
    new Date(device.pairing_code_expires_at as string).getTime() < Date.now()
  ) {
    return NextResponse.json({ error: GENERIC_ERROR_DA }, { status: 400 });
  }

  // Single-use: flip to paired and clear the code hash/expiry in the same
  // update, guarded by `.eq("status", "pending")` so a concurrent second
  // request racing on the same code cannot both succeed (whichever loses
  // the race updates 0 rows — `.select().single()` then errors with
  // PGRST116, treated as the generic failure below).
  const { data: updated, error: updateError } = await supabaseAdmin
    .from("devices")
    .update({
      status: "paired",
      paired_at: new Date().toISOString(),
      pairing_code_hash: null,
      pairing_code_expires_at: null,
    })
    .eq("id", device.id)
    .eq("status", "pending")
    .select("id, name")
    .single();

  if (updateError || !updated) {
    return NextResponse.json({ error: GENERIC_ERROR_DA }, { status: 400 });
  }

  const token = await signDeviceToken({
    deviceId: updated.id as string,
    restaurantId: restaurant.id as string,
    kind: deviceKind,
  });

  return NextResponse.json({
    token,
    deviceId: updated.id,
    name: updated.name,
    kind: deviceKind,
    restaurantId: restaurant.id,
  });
}
