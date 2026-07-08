import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Clients are built from env vars loaded by tests/setup/db-env.ts.
// Do NOT import src/lib/supabase/admin.ts here — it uses `import "server-only"`.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const jwtSecret = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET!);

const admin: SupabaseClient = createClient(url, serviceRoleKey, {
  auth: { persistSession: false },
});
const anon: SupabaseClient = createClient(url, anonKey, {
  auth: { persistSession: false },
});

// Task 11: create_order + advance_order_status + the orders read are now
// gated behind PAIRED device claims (kiosk / kds respectively). These
// helpers mint paired devices + device-scoped clients per restaurant so
// this suite exercises the real, now-gated paths. `kdsRpc.rpc(...)` is a
// drop-in for the old anon advance_order_status call — it reads
// p_restaurant_id off the args and dispatches through that restaurant's KDS
// client.
async function signDeviceToken(deviceId: string, restaurantId: string, kind: "kiosk" | "kds") {
  return new SignJWT({ role: "device", device_id: deviceId, device_kind: kind, restaurant_id: restaurantId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("180d")
    .sign(jwtSecret);
}

function makeDeviceClientFactory(kind: "kiosk" | "kds") {
  const cache = new Map<string, Promise<SupabaseClient>>();
  return (restaurantId: string): Promise<SupabaseClient> => {
    let pending = cache.get(restaurantId);
    if (!pending) {
      pending = (async () => {
        const { data, error } = await admin
          .from("devices")
          .insert({ restaurant_id: restaurantId, kind, name: `${kind}-kdstest-${runId}`, status: "paired" })
          .select("id")
          .single();
        if (error) throw error;
        const token = await signDeviceToken(data.id as string, restaurantId, kind);
        return createClient(url, anonKey, { auth: { persistSession: false }, accessToken: async () => token });
      })();
      cache.set(restaurantId, pending);
    }
    return pending;
  };
}

const kioskFor = makeDeviceClientFactory("kiosk");
const kdsFor = makeDeviceClientFactory("kds");

const kdsRpc = {
  async rpc(fn: string, args: { p_restaurant_id: string } & Record<string, unknown>) {
    const client = await kdsFor(args.p_restaurant_id);
    return client.rpc(fn, args);
  },
};

const runId = Date.now().toString(36);

type Fixture = { restaurantId: string; itemId: string };

async function seedRestaurant(tag: string): Promise<Fixture> {
  const { data: restaurant, error: rErr } = await admin
    .from("restaurants")
    .insert({ slug: `kds-${tag}-${runId}`, name: `KDS Test ${tag}`, active: true })
    .select("id")
    .single();
  if (rErr) throw rErr;
  const restaurantId = restaurant.id as string;

  const { data: category, error: catErr } = await admin
    .from("categories")
    .insert({ restaurant_id: restaurantId, name: { da: "Kat", en: "Cat" } })
    .select("id")
    .single();
  if (catErr) throw catErr;

  const { data: item, error: itemErr } = await admin
    .from("items")
    .insert({
      restaurant_id: restaurantId,
      category_id: category.id,
      name: { da: "KDS Ret", en: "KDS Dish" },
      price_ore: 1000,
    })
    .select("id")
    .single();
  if (itemErr) throw itemErr;

  return { restaurantId, itemId: item.id as string };
}

async function createPaidOrder(fx: Fixture, keySuffix: string): Promise<string> {
  const kiosk = await kioskFor(fx.restaurantId);
  const { data, error } = await kiosk.rpc("create_order", {
    payload: {
      restaurant_id: fx.restaurantId,
      order_type: "takeaway",
      idempotency_key: `kds-test-${runId}-${keySuffix}`,
      lines: [{ item_id: fx.itemId, quantity: 1 }],
    },
  });
  if (error) throw error;
  return data.order_id as string;
}

let fx: Fixture; // restaurant A
let fxOther: Fixture; // restaurant B, for cross-restaurant rejection

beforeAll(async () => {
  fx = await seedRestaurant("a");
  fxOther = await seedRestaurant("b");
});

afterAll(async () => {
  await admin.from("restaurants").delete().in("id", [fx.restaurantId, fxOther.restaurantId]);
});

describe("realtime publication", () => {
  it("includes the orders table (Part A.2)", async () => {
    const { data, error } = await admin.rpc("realtime_publication_tables");
    expect(error).toBeNull();
    expect(data).toContain("orders");
  });
});

describe("advance_order_status RPC", () => {
  it("legal transition chain: paid -> in_progress -> ready -> completed", async () => {
    const orderId = await createPaidOrder(fx, "chain");

    const step1 = await kdsRpc.rpc("advance_order_status", {
      p_order_id: orderId,
      p_restaurant_id: fx.restaurantId,
      p_from_status: "paid",
    });
    expect(step1.error).toBeNull();
    expect(step1.data.status).toBe("in_progress");

    const step2 = await kdsRpc.rpc("advance_order_status", {
      p_order_id: orderId,
      p_restaurant_id: fx.restaurantId,
      p_from_status: "in_progress",
    });
    expect(step2.error).toBeNull();
    expect(step2.data.status).toBe("ready");

    const step3 = await kdsRpc.rpc("advance_order_status", {
      p_order_id: orderId,
      p_restaurant_id: fx.restaurantId,
      p_from_status: "ready",
    });
    expect(step3.error).toBeNull();
    expect(step3.data.status).toBe("completed");

    const { data: row } = await admin.from("orders").select("status").eq("id", orderId).single();
    expect(row!.status).toBe("completed");
  });

  it("rejects a from_status outside the chain (pending_payment, completed, cancelled, garbage)", async () => {
    const orderId = await createPaidOrder(fx, "illegal");

    for (const badFromStatus of ["pending_payment", "completed", "cancelled", "garbage"]) {
      const { data, error } = await kdsRpc.rpc("advance_order_status", {
        p_order_id: orderId,
        p_restaurant_id: fx.restaurantId,
        p_from_status: badFromStatus,
      });
      expect(data).toBeNull();
      expect(error).not.toBeNull();
      expect(error!.message).toMatch(/invalid_transition/);
    }

    // Untouched — still paid.
    const { data: row } = await admin.from("orders").select("status").eq("id", orderId).single();
    expect(row!.status).toBe("paid");
  });

  it("rejects a stale from_status (optimistic concurrency)", async () => {
    const orderId = await createPaidOrder(fx, "stale");

    const first = await kdsRpc.rpc("advance_order_status", {
      p_order_id: orderId,
      p_restaurant_id: fx.restaurantId,
      p_from_status: "paid",
    });
    expect(first.error).toBeNull();
    expect(first.data.status).toBe("in_progress");

    // The order has already moved to in_progress; retrying with the stale
    // "paid" from_status must be rejected, not silently reapplied.
    const stale = await kdsRpc.rpc("advance_order_status", {
      p_order_id: orderId,
      p_restaurant_id: fx.restaurantId,
      p_from_status: "paid",
    });
    expect(stale.data).toBeNull();
    expect(stale.error).not.toBeNull();
    expect(stale.error!.message).toMatch(/stale_order_status/);

    const { data: row } = await admin.from("orders").select("status").eq("id", orderId).single();
    expect(row!.status).toBe("in_progress"); // unchanged by the rejected call
  });

  it("rejects a cross-restaurant order_id", async () => {
    const orderId = await createPaidOrder(fx, "cross-restaurant");

    const { data, error } = await kdsRpc.rpc("advance_order_status", {
      p_order_id: orderId,
      p_restaurant_id: fxOther.restaurantId, // wrong restaurant for this order
      p_from_status: "paid",
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/order_wrong_restaurant/);

    const { data: row } = await admin.from("orders").select("status").eq("id", orderId).single();
    expect(row!.status).toBe("paid"); // untouched
  });

  it("rejects an unknown order_id", async () => {
    const { data, error } = await kdsRpc.rpc("advance_order_status", {
      p_order_id: "00000000-0000-0000-0000-000000000000",
      p_restaurant_id: fx.restaurantId,
      p_from_status: "paid",
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/order_not_found/);
  });
});

describe("KDS device read access: today's working-status orders (Task 11)", () => {
  it("a paired KDS device reads a freshly created order plus its items and modifications", async () => {
    const orderId = await createPaidOrder(fx, "kds-read");
    const kdsA = await kdsFor(fx.restaurantId);

    const { data: order, error: orderErr } = await kdsA
      .from("orders")
      .select("id, status, order_number, type, total_ore")
      .eq("id", orderId)
      .maybeSingle();
    expect(orderErr).toBeNull();
    expect(order?.id).toBe(orderId);

    const { data: items, error: itemsErr } = await kdsA
      .from("order_items")
      .select("id, name_snapshot, quantity, order_item_modifications(kind, name_snapshot)")
      .eq("order_id", orderId);
    expect(itemsErr).toBeNull();
    expect(items).toHaveLength(1);
    expect(items![0].name_snapshot.da).toBe("KDS Ret");
  });

  it("a KDS device CANNOT read a DIFFERENT restaurant's order (Task 11 closed the v1 cross-restaurant window)", async () => {
    const orderId = await createPaidOrder(fxOther, "kds-read-other");

    // fx's KDS device queries fxOther's order — the device-scoped RLS policy
    // (device_claim_valid('kds', restaurant_id)) restricts it to its own
    // restaurant, so the row is invisible.
    const kdsA = await kdsFor(fx.restaurantId);
    const { data, error } = await kdsA
      .from("orders")
      .select("id")
      .eq("id", orderId)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it("a KDS device can no longer read an order once it reaches completed", async () => {
    const orderId = await createPaidOrder(fx, "kds-read-completed");

    for (const fromStatus of ["paid", "in_progress", "ready"]) {
      const { error } = await kdsRpc.rpc("advance_order_status", {
        p_order_id: orderId,
        p_restaurant_id: fx.restaurantId,
        p_from_status: fromStatus,
      });
      expect(error).toBeNull();
    }

    const kdsA = await kdsFor(fx.restaurantId);
    const { data, error } = await kdsA.from("orders").select("id").eq("id", orderId).maybeSingle();
    expect(error).toBeNull();
    expect(data).toBeNull(); // filtered out — completed is not a working status
  });

  it("plain anon (no token) can no longer read orders at all (Task 11 regression pin)", async () => {
    const orderId = await createPaidOrder(fx, "anon-denied-read");

    // Task 11 revoked anon's SELECT grant on orders + dropped its RLS
    // policy, so a plain anon client is denied at the grant level (42501).
    const { data, error } = await anon.from("orders").select("id").eq("id", orderId);
    expect(error).not.toBeNull();
    expect(error!.code).toBe("42501");
    expect(data).toBeNull();
  });

  it("anon still cannot write orders directly — advance_order_status is the only write path", async () => {
    const orderId = await createPaidOrder(fx, "anon-write-guard");

    // Anon has no UPDATE grant on orders, so this fails at the grant level
    // (42501).
    const { error: updateErr } = await anon
      .from("orders")
      .update({ status: "completed" })
      .eq("id", orderId);
    expect(updateErr).not.toBeNull();
    expect(updateErr!.code).toBe("42501");

    const { data: row } = await admin.from("orders").select("status").eq("id", orderId).single();
    expect(row!.status).toBe("paid");
  });
});
