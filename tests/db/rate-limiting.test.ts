import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SignJWT } from "jose";
import { afterAll, describe, expect, it } from "vitest";

// Task 12: rate limiting, live against the local stack.
//  - create_order()'s per-device counter (20 orders/60s) — a scripted loop
//    hammering the RPC as one paired kiosk device gets cut off.
//  - register_pairing_attempt() (20 attempts/10min per restaurant+kind) —
//    closes the Task 11 review's open minor (pairing code brute force).
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const jwtSecret = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET!);

const admin: SupabaseClient = createClient(url, serviceRoleKey, { auth: { persistSession: false } });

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

async function seedRestaurant(tag: string) {
  const { data: r, error: rErr } = await admin
    .from("restaurants")
    .insert({ slug: `rl-${tag}-${runId}`, name: `RL ${tag}`, active: true })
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

async function makeDevice(restaurantId: string, kind: "kiosk" | "kds") {
  const { data, error } = await admin
    .from("devices")
    .insert({ restaurant_id: restaurantId, kind, name: `${kind}-${runId}`, status: "paired" })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

let fx: { restaurantId: string; itemId: string };
const restaurantIds: string[] = [];

afterAll(async () => {
  if (restaurantIds.length > 0) {
    await admin.from("restaurants").delete().in("id", restaurantIds);
  }
});

describe("create_order rate limiting (per paired kiosk device)", () => {
  it("allows the first 20 orders in a window, then rejects the 21st with rate_limited", async () => {
    fx = await seedRestaurant("order");
    restaurantIds.push(fx.restaurantId);
    const deviceId = await makeDevice(fx.restaurantId, "kiosk");
    const token = await signDeviceToken(deviceId, fx.restaurantId, "kiosk");
    const client = deviceClient(token);

    let lastError: { message: string } | null = null;
    for (let i = 0; i < 21; i++) {
      const { error } = await client.rpc("create_order", {
        payload: {
          restaurant_id: fx.restaurantId,
          order_type: "takeaway",
          idempotency_key: `rl-order-${runId}-${i}`,
          lines: [{ item_id: fx.itemId, quantity: 1 }],
        },
      });
      lastError = error;
      if (i < 20) {
        expect(error).toBeNull();
      }
    }

    expect(lastError?.message).toContain("rate_limited");
  }, 30000);

  it("a DIFFERENT device is unaffected by another device's rate limit", async () => {
    const otherDeviceId = await makeDevice(fx.restaurantId, "kiosk");
    const otherToken = await signDeviceToken(otherDeviceId, fx.restaurantId, "kiosk");
    const { error } = await deviceClient(otherToken).rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: `rl-order-other-${runId}`,
        lines: [{ item_id: fx.itemId, quantity: 1 }],
      },
    });
    expect(error).toBeNull();
  });

  // Review FIX (Task 12): idempotency MUST win over the rate limiter. A
  // replay of an ALREADY-succeeded idempotency key must return the original
  // order, never `rate_limited` — even when the device is currently over its
  // rate limit. Otherwise the core invariant "a retry of an already-placed
  // order always returns that same order" breaks the moment a busy kiosk is
  // rate-limited and a customer's network retry lands.
  it("a replay of an already-succeeded key returns the ORIGINAL order even when the device is over its rate limit", async () => {
    const local = await seedRestaurant("replay");
    restaurantIds.push(local.restaurantId);
    const deviceId = await makeDevice(local.restaurantId, "kiosk");
    const token = await signDeviceToken(deviceId, local.restaurantId, "kiosk");
    const client = deviceClient(token);

    // Order #1 with a key we'll replay later.
    const firstKey = `rl-replay-first-${runId}`;
    const { data: firstData, error: firstError } = await client.rpc("create_order", {
      payload: {
        restaurant_id: local.restaurantId,
        order_type: "takeaway",
        idempotency_key: firstKey,
        lines: [{ item_id: local.itemId, quantity: 1 }],
      },
    });
    expect(firstError).toBeNull();
    const originalOrderId = firstData.order_id as string;

    // Fill the rest of the window (orders 2..20), then confirm the device is
    // now genuinely over the limit with a brand-new key (order 21 -> denied).
    for (let i = 1; i < 20; i++) {
      const { error } = await client.rpc("create_order", {
        payload: {
          restaurant_id: local.restaurantId,
          order_type: "takeaway",
          idempotency_key: `rl-replay-fill-${runId}-${i}`,
          lines: [{ item_id: local.itemId, quantity: 1 }],
        },
      });
      expect(error).toBeNull();
    }
    const { error: overLimitError } = await client.rpc("create_order", {
      payload: {
        restaurant_id: local.restaurantId,
        order_type: "takeaway",
        idempotency_key: `rl-replay-new-${runId}`,
        lines: [{ item_id: local.itemId, quantity: 1 }],
      },
    });
    expect(overLimitError?.message).toContain("rate_limited");

    // Now replay the FIRST key while over the limit — must short-circuit to
    // the original order, not fail with rate_limited.
    const { data: replayData, error: replayError } = await client.rpc("create_order", {
      payload: {
        restaurant_id: local.restaurantId,
        order_type: "takeaway",
        idempotency_key: firstKey,
        lines: [{ item_id: local.itemId, quantity: 1 }],
      },
    });
    expect(replayError).toBeNull();
    expect(replayData.order_id).toBe(originalOrderId);
  }, 30000);
});

describe("register_pairing_attempt (pairing endpoint brute-force limiter)", () => {
  it("allows 20 attempts per (restaurant, kind) window, then denies further attempts", async () => {
    const target = await seedRestaurant("pair");
    restaurantIds.push(target.restaurantId);

    let lastAllowed: boolean | null = null;
    for (let i = 0; i < 25; i++) {
      const { data, error } = await admin.rpc("register_pairing_attempt", {
        p_restaurant_id: target.restaurantId,
        p_kind: "kiosk",
      });
      expect(error).toBeNull();
      lastAllowed = data as boolean;
      if (i < 20) {
        expect(data).toBe(true);
      }
    }

    expect(lastAllowed).toBe(false);
  }, 30000);

  it("a DIFFERENT device kind on the same restaurant has its own independent limit", async () => {
    const target = await seedRestaurant("pair-kind");
    restaurantIds.push(target.restaurantId);

    for (let i = 0; i < 20; i++) {
      await admin.rpc("register_pairing_attempt", {
        p_restaurant_id: target.restaurantId,
        p_kind: "kiosk",
      });
    }
    const { data: kioskExhausted } = await admin.rpc("register_pairing_attempt", {
      p_restaurant_id: target.restaurantId,
      p_kind: "kiosk",
    });
    const { data: kdsStillAllowed } = await admin.rpc("register_pairing_attempt", {
      p_restaurant_id: target.restaurantId,
      p_kind: "kds",
    });

    expect(kioskExhausted).toBe(false);
    expect(kdsStillAllowed).toBe(true);
  }, 30000);

  it("plain anon cannot call register_pairing_attempt directly (service_role-only grant)", async () => {
    const anon: SupabaseClient = createClient(url, anonKey, { auth: { persistSession: false } });
    const target = await seedRestaurant("pair-anon");
    restaurantIds.push(target.restaurantId);
    const { error } = await anon.rpc("register_pairing_attempt", {
      p_restaurant_id: target.restaurantId,
      p_kind: "kiosk",
    });
    expect(error).not.toBeNull();
  });
});
