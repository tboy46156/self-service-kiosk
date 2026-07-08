import { NextResponse } from "next/server";
import { z } from "zod";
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
//
// Task 12: Zod validation (Danish messages) replaces the old manual
// typeof/regex checks, AND a rate-limit check (register_pairing_attempt(),
// supabase/migrations/20260708200000_rate_limiting.sql) runs BEFORE the code
// lookup — closes the Task 11 review's open minor: a scripted loop can now
// try at most 20 of the 1,000,000 possible codes per (restaurant, kind)
// within the code's own 10-minute TTL. The rate-limited response is
// deliberately IDENTICAL to "wrong code" (same status/body) so a caller
// gets no oracle telling them which case they hit.
const GENERIC_ERROR_DA =
  "Koden er forkert eller udløbet. Bed en medarbejder om en ny kode.";

const pairRequestSchema = z.object({
  restaurantSlug: z.string().min(1, "Ugyldig forespørgsel."),
  kind: z.enum(["kiosk", "kds"], { message: "Ugyldig forespørgsel." }),
  code: z.string().regex(/^\d{6}$/, "Koden skal være 6 cifre."),
});

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: "Ugyldig forespørgsel." }, { status: 400 });
  }

  const parsed = pairRequestSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Ugyldig forespørgsel." },
      { status: 400 }
    );
  }

  const { restaurantSlug, kind, code } = parsed.data;
  const deviceKind = kind as DeviceKind;

  const { data: restaurant } = await supabaseAdmin
    .from("restaurants")
    .select("id, active")
    .eq("slug", restaurantSlug)
    .maybeSingle();

  if (!restaurant || !restaurant.active) {
    return NextResponse.json({ error: GENERIC_ERROR_DA }, { status: 400 });
  }

  // Rate limit BEFORE the code lookup: a rate-limited caller never even
  // reaches the pairing_code_hash comparison below.
  const { data: attemptAllowed } = await supabaseAdmin.rpc(
    "register_pairing_attempt",
    { p_restaurant_id: restaurant.id, p_kind: deviceKind }
  );
  if (attemptAllowed !== true) {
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
