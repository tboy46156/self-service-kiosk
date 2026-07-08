import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Task 11: device pairing + the CLOSED anon surface. These tests pin, live
// against the local stack, that:
//  - create_order requires a paired KIOSK device claim for that restaurant
//  - advance_order_status requires a paired KDS device claim for that restaurant
//  - KDS devices read ONLY their restaurant's TODAY, WORKING-STATUS orders
//    (M1: paid/in_progress/ready only; M2: today boundary pinned)
//  - revoked devices are denied
//  - plain anon (no token) is denied ALL of the above (regression pins the
//    closure of the Task 4 / Task 7 open surface)
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const jwtSecret = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET!);

const admin: SupabaseClient = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
const anon: SupabaseClient = createClient(url, anonKey, { auth: { persistSession: false } });

async function signDeviceToken(deviceId: string, restaurantId: string, kind: "kiosk" | "kds") {
  return new SignJWT({ role: "device", device_id: deviceId, device_kind: kind, restaurant_id: restaurantId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("180d")
    .sign(jwtSecret);
}

function deviceClient(token: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: { persistSession: false },
    accessToken: async () => token,
  });
}

const runId = Date.now().toString(36);

type Fixture = { restaurantId: string; itemId: string };

async function seedRestaurant(tag: string): Promise<Fixture> {
  const { data: r, error: rErr } = await admin
    .from("restaurants")
    .insert({ slug: `dev-${tag}-${runId}`, name: `Dev ${tag}`, active: true })
    .select("id")
    .single();
  if (rErr) throw rErr;
  const { data: c, error: cErr } = await admin
    .from("categories")
    .insert({ restaurant_id: r.id, name: { da: "Kat", en: "Cat" } })
    .select("id")
    .single();
  if (cErr) throw cErr;
  const { data: i, error: iErr } = await admin
    .from("items")
    .insert({ restaurant_id: r.id, category_id: c.id, name: { da: "Ret", en: "Dish" }, price_ore: 5000 })
    .select("id")
    .single();
  if (iErr) throw iErr;
  return { restaurantId: r.id as string, itemId: i.id as string };
}

async function makeDevice(
  restaurantId: string,
  kind: "kiosk" | "kds",
  status: "pending" | "paired" | "revoked" = "paired"
): Promise<string> {
  const { data, error } = await admin
    .from("devices")
    .insert({ restaurant_id: restaurantId, kind, name: `${kind}-${runId}`, status })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

function payload(fx: Fixture, key: string) {
  return {
    restaurant_id: fx.restaurantId,
    order_type: "takeaway",
    idempotency_key: `dev-${runId}-${key}`,
    lines: [{ item_id: fx.itemId, quantity: 1 }],
  };
}

let A: Fixture;
let B: Fixture;
let kioskAToken: string;
let kdsAToken: string;
let revokedKioskAToken: string;

beforeAll(async () => {
  A = await seedRestaurant("a");
  B = await seedRestaurant("b");
  kioskAToken = await signDeviceToken(await makeDevice(A.restaurantId, "kiosk"), A.restaurantId, "kiosk");
  kdsAToken = await signDeviceToken(await makeDevice(A.restaurantId, "kds"), A.restaurantId, "kds");
  revokedKioskAToken = await signDeviceToken(
    await makeDevice(A.restaurantId, "kiosk", "revoked"),
    A.restaurantId,
    "kiosk"
  );
});

afterAll(async () => {
  await admin.from("restaurants").delete().in("id", [A.restaurantId, B.restaurantId]);
});

describe("create_order device-claim gating (Task 4 closure)", () => {
  it("plain anon (no token) is DENIED create_order", async () => {
    const { error } = await anon.rpc("create_order", { payload: payload(A, "anon") });
    expect(error).not.toBeNull();
  });

  it("a paired kiosk device CAN create_order for its own restaurant", async () => {
    const { data, error } = await deviceClient(kioskAToken).rpc("create_order", {
      payload: payload(A, "kioskA-own"),
    });
    expect(error).toBeNull();
    expect(data?.order_id).toBeTruthy();
  });

  it("a paired kiosk device CANNOT create_order for a DIFFERENT restaurant", async () => {
    const { error } = await deviceClient(kioskAToken).rpc("create_order", {
      payload: payload(B, "kioskA-cross"),
    });
    expect(error?.message).toContain("device_not_authorized");
  });

  it("a KDS device CANNOT create_order (wrong kind)", async () => {
    const { error } = await deviceClient(kdsAToken).rpc("create_order", {
      payload: payload(A, "kds-create"),
    });
    expect(error?.message).toContain("device_not_authorized");
  });

  it("a REVOKED kiosk device is DENIED create_order", async () => {
    const { error } = await deviceClient(revokedKioskAToken).rpc("create_order", {
      payload: payload(A, "revoked-create"),
    });
    expect(error?.message).toContain("device_not_authorized");
  });
});

describe("orders read device-claim gating (Task 7 closure + M1/M2)", () => {
  it("plain anon (no token) reads ZERO orders", async () => {
    const { data } = await anon.from("orders").select("id").eq("restaurant_id", A.restaurantId);
    expect(data ?? []).toHaveLength(0);
  });

  it("a paired KDS device reads its own restaurant's working orders", async () => {
    // Ensure at least one paid order exists for A.
    await deviceClient(kioskAToken).rpc("create_order", { payload: payload(A, "kds-read") });
    const { data, error } = await deviceClient(kdsAToken)
      .from("orders")
      .select("id, status")
      .eq("restaurant_id", A.restaurantId);
    expect(error).toBeNull();
    expect((data ?? []).length).toBeGreaterThanOrEqual(1);
  });

  it("a paired KDS device CANNOT read a DIFFERENT restaurant's orders", async () => {
    const kioskB = await signDeviceToken(await makeDevice(B.restaurantId, "kiosk"), B.restaurantId, "kiosk");
    await deviceClient(kioskB).rpc("create_order", { payload: payload(B, "kdsA-crossread") });
    const { data } = await deviceClient(kdsAToken).from("orders").select("id").eq("restaurant_id", B.restaurantId);
    expect(data ?? []).toHaveLength(0);
  });

  it("M1: a KDS device CANNOT read a today order in a NON-working status (cancelled/completed/pending_payment)", async () => {
    const { data: created } = await deviceClient(kioskAToken).rpc("create_order", {
      payload: payload(A, "m1-nonworking"),
    });
    const orderId = created.order_id as string;

    for (const status of ["pending_payment", "cancelled", "completed"] as const) {
      await admin.from("orders").update({ status }).eq("id", orderId);
      const { data } = await deviceClient(kdsAToken).from("orders").select("id").eq("id", orderId);
      expect(data ?? []).toHaveLength(0);
    }

    // sanity: back to a working status → visible again
    await admin.from("orders").update({ status: "in_progress" }).eq("id", orderId);
    const { data: visible } = await deviceClient(kdsAToken).from("orders").select("id").eq("id", orderId);
    expect((visible ?? []).length).toBe(1);
  });

  it("M2: a KDS device CANNOT read an order created BEFORE today's Copenhagen boundary", async () => {
    const { data: created } = await deviceClient(kioskAToken).rpc("create_order", {
      payload: payload(A, "m2-boundary"),
    });
    const orderId = created.order_id as string;

    // Move it to yesterday (well before any Copenhagen day boundary) while
    // keeping a working status.
    const yesterday = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();
    await admin.from("orders").update({ created_at: yesterday, status: "paid" }).eq("id", orderId);

    const { data } = await deviceClient(kdsAToken).from("orders").select("id").eq("id", orderId);
    expect(data ?? []).toHaveLength(0);

    // sanity: a fresh (today) order in the same restaurant IS visible
    const { data: today } = await deviceClient(kioskAToken).rpc("create_order", {
      payload: payload(A, "m2-today"),
    });
    const { data: todayVisible } = await deviceClient(kdsAToken)
      .from("orders")
      .select("id")
      .eq("id", today.order_id);
    expect((todayVisible ?? []).length).toBe(1);
  });
});

describe("advance_order_status device-claim gating (Task 7 closure)", () => {
  it("plain anon (no token) is DENIED advance_order_status", async () => {
    const { data: created } = await deviceClient(kioskAToken).rpc("create_order", {
      payload: payload(A, "adv-anon"),
    });
    const { error } = await anon.rpc("advance_order_status", {
      p_order_id: created.order_id,
      p_restaurant_id: A.restaurantId,
      p_from_status: "paid",
    });
    expect(error).not.toBeNull();
  });

  it("a paired KDS device CAN advance its own restaurant's order", async () => {
    const { data: created } = await deviceClient(kioskAToken).rpc("create_order", {
      payload: payload(A, "adv-kds"),
    });
    const { data, error } = await deviceClient(kdsAToken).rpc("advance_order_status", {
      p_order_id: created.order_id,
      p_restaurant_id: A.restaurantId,
      p_from_status: "paid",
    });
    expect(error).toBeNull();
    expect(data?.status).toBe("in_progress");
  });

  it("a kiosk device CANNOT advance (wrong kind)", async () => {
    const { data: created } = await deviceClient(kioskAToken).rpc("create_order", {
      payload: payload(A, "adv-kiosk-kind"),
    });
    const { error } = await deviceClient(kioskAToken).rpc("advance_order_status", {
      p_order_id: created.order_id,
      p_restaurant_id: A.restaurantId,
      p_from_status: "paid",
    });
    expect(error?.message).toContain("device_not_authorized");
  });

  it("a KDS device CANNOT advance a DIFFERENT restaurant's order", async () => {
    const kioskB = await signDeviceToken(await makeDevice(B.restaurantId, "kiosk"), B.restaurantId, "kiosk");
    const { data: created } = await deviceClient(kioskB).rpc("create_order", {
      payload: payload(B, "adv-cross"),
    });
    // kdsA passes device_claim_valid for A, but the order belongs to B →
    // rejected by the order_wrong_restaurant guard.
    const { error } = await deviceClient(kdsAToken).rpc("advance_order_status", {
      p_order_id: created.order_id,
      p_restaurant_id: A.restaurantId,
      p_from_status: "paid",
    });
    expect(error).not.toBeNull();
  });

  it("a REVOKED device is DENIED advance_order_status", async () => {
    const { data: created } = await deviceClient(kioskAToken).rpc("create_order", {
      payload: payload(A, "adv-revoked"),
    });
    const revokedKds = await signDeviceToken(
      await makeDevice(A.restaurantId, "kds", "revoked"),
      A.restaurantId,
      "kds"
    );
    const { error } = await deviceClient(revokedKds).rpc("advance_order_status", {
      p_order_id: created.order_id,
      p_restaurant_id: A.restaurantId,
      p_from_status: "paid",
    });
    expect(error?.message).toContain("device_not_authorized");
  });
});

describe("devices table RLS", () => {
  it("plain anon cannot read the devices table (no grant)", async () => {
    const { data } = await anon.from("devices").select("id").eq("restaurant_id", A.restaurantId);
    expect(data ?? []).toHaveLength(0);
  });
});
