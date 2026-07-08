import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildCreateOrderPayload } from "@/lib/checkout";
import type { CartLine } from "@/lib/cart";

// Exercises the actual Task 6 cart -> RPC mapping (src/lib/checkout.ts)
// against the live local Supabase stack, the same pattern as
// tests/db/orders.test.ts: service-role client seeds/cleans up a throwaway
// restaurant. Task 11: create_order now requires a PAIRED KIOSK device
// claim, so the RPC is called through a device-scoped client (`kiosk`) —
// mirroring what the kiosk's browser client actually does after pairing.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const jwtSecret = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET!);

const admin: SupabaseClient = createClient(url, serviceRoleKey, {
  auth: { persistSession: false },
});

const runId = Date.now().toString(36);

describe("checkout: cart -> create_order RPC mapping (live stack)", () => {
  let restaurantId: string;
  let itemId: string;
  let optionId: string;
  let kiosk: SupabaseClient; // paired kiosk device client for this restaurant

  beforeAll(async () => {
    const { data: restaurant, error: rErr } = await admin
      .from("restaurants")
      .insert({ slug: `checkout-${runId}`, name: "Checkout Test", active: true })
      .select("id")
      .single();
    if (rErr) throw rErr;
    restaurantId = restaurant.id as string;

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
        name: { da: "Kurv Burger", en: "Basket Burger" },
        price_ore: 4500,
      })
      .select("id")
      .single();
    if (itemErr) throw itemErr;
    itemId = item.id as string;

    const { data: group, error: groupErr } = await admin
      .from("option_groups")
      .insert({ item_id: itemId, name: { da: "Sauce", en: "Sauce" } })
      .select("id")
      .single();
    if (groupErr) throw groupErr;

    const { data: option, error: optErr } = await admin
      .from("options")
      .insert({
        option_group_id: group.id,
        name: { da: "Normal", en: "Normal" },
        is_default: true,
        price_delta_ore: 0,
      })
      .select("id")
      .single();
    if (optErr) throw optErr;
    optionId = option.id as string;

    // Pair a kiosk device for this restaurant and build a device-scoped
    // client (the only way create_order can be called after Task 11).
    const { data: device, error: devErr } = await admin
      .from("devices")
      .insert({ restaurant_id: restaurantId, kind: "kiosk", name: `checkout-kiosk-${runId}`, status: "paired" })
      .select("id")
      .single();
    if (devErr) throw devErr;
    const token = await new SignJWT({
      role: "device",
      device_id: device.id as string,
      device_kind: "kiosk",
      restaurant_id: restaurantId,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("180d")
      .sign(jwtSecret);
    kiosk = createClient(url, anonKey, { auth: { persistSession: false }, accessToken: async () => token });
  });

  afterAll(async () => {
    await admin.from("restaurants").delete().eq("id", restaurantId);
  });

  function makeLine(overrides: Partial<CartLine> = {}): CartLine {
    return {
      lineId: "basket-line-1",
      itemId,
      nameDa: "Kurv Burger",
      unitPriceØre: 4500,
      quantity: 1,
      removedIngredientIds: [],
      extraIngredientIds: [],
      optionIds: [optionId],
      modifierSummaryDa: "",
      ...overrides,
    };
  }

  it("submits a real basket via the mapped RPC payload: correct response shape and a matching order row exists", async () => {
    const payload = buildCreateOrderPayload({
      restaurantId,
      orderType: "takeaway",
      idempotencyKey: `checkout-${runId}-happy`,
      lines: [makeLine({ quantity: 2 })],
    });

    const { data, error } = await kiosk.rpc("create_order", { payload });
    expect(error).toBeNull();
    expect(data.total_ore).toBe(9000); // 4500 * 2
    expect(data.status).toBe("paid");
    expect(typeof data.order_number).toBe("number");
    expect(data.order_number).toBeGreaterThan(0);

    const { data: orderRow, error: orderErr } = await admin
      .from("orders")
      .select("id, restaurant_id, type, total_ore")
      .eq("id", data.order_id)
      .single();
    expect(orderErr).toBeNull();
    expect(orderRow?.restaurant_id).toBe(restaurantId);
    expect(orderRow?.type).toBe("takeaway");
    expect(orderRow?.total_ore).toBe(9000);
  });

  it("double-tap: two concurrent calls sharing the SAME idempotency key (as the checkout screen guarantees) create exactly ONE order row", async () => {
    const idempotencyKey = `checkout-${runId}-double-tap`;
    const payload = buildCreateOrderPayload({
      restaurantId,
      orderType: "dine_in",
      idempotencyKey,
      lines: [makeLine()],
    });

    const [first, second] = await Promise.all([
      kiosk.rpc("create_order", { payload }),
      kiosk.rpc("create_order", { payload }),
    ]);

    expect(first.error).toBeNull();
    expect(second.error).toBeNull();
    expect(second.data.order_id).toBe(first.data.order_id);
    expect(second.data.order_number).toBe(first.data.order_number);

    const { data: matchingOrders, error: countErr } = await admin
      .from("orders")
      .select("id")
      .eq("restaurant_id", restaurantId)
      .eq("idempotency_key", idempotencyKey);
    expect(countErr).toBeNull();
    expect(matchingOrders).toHaveLength(1);
  });
});
