import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { signDeviceToken, type DeviceKind } from "@/lib/device-jwt";

// DEV-ONLY auto-pairing (Task 11): mints a device token for a seeded,
// already-paired device so the demo URLs (/kiosk/demo-burger,
// /kds/demo-burger) work in `next dev` with no manual code entry (see
// scripts/seed-devices.ts + task-11-report.md). This is NOT a production
// path — it hard-404s outside development, so a real deployment has no way
// to obtain a device credential except entering a valid one-time pairing
// code at /api/devices/pair.
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: { restaurantSlug?: unknown; kind?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const { restaurantSlug, kind } = body;
  if (
    typeof restaurantSlug !== "string" ||
    (kind !== "kiosk" && kind !== "kds")
  ) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const deviceKind = kind as DeviceKind;

  const { data: restaurant } = await supabaseAdmin
    .from("restaurants")
    .select("id")
    .eq("slug", restaurantSlug)
    .maybeSingle();
  if (!restaurant) {
    return NextResponse.json({ error: "No device" }, { status: 404 });
  }

  // Pick the seeded paired device of this kind (oldest first — stable).
  const { data: device } = await supabaseAdmin
    .from("devices")
    .select("id, name")
    .eq("restaurant_id", restaurant.id)
    .eq("kind", deviceKind)
    .eq("status", "paired")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!device) {
    return NextResponse.json({ error: "No device" }, { status: 404 });
  }

  const token = await signDeviceToken({
    deviceId: device.id as string,
    restaurantId: restaurant.id as string,
    kind: deviceKind,
  });

  return NextResponse.json({
    token,
    deviceId: device.id,
    name: device.name,
    kind: deviceKind,
    restaurantId: restaurant.id,
  });
}
