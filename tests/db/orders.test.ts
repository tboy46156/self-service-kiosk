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

// Task 11: create_order now requires a PAIRED KIOSK device claim for the
// order's restaurant. These helpers mint a paired kiosk device + a
// device-scoped client per restaurant (memoized on the restaurant id, the
// promise cached so concurrent callers share one creation) so the create_order
// tests below exercise the real, now-gated write path. `kioskRpc.rpc(...)`
// is a drop-in for the old anon create_order call: it reads the restaurant
// id off the payload and dispatches through that restaurant's kiosk client.
async function signDeviceToken(deviceId: string, restaurantId: string, kind: "kiosk" | "kds") {
  return new SignJWT({ role: "device", device_id: deviceId, device_kind: kind, restaurant_id: restaurantId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("180d")
    .sign(jwtSecret);
}

const kioskClientCache = new Map<string, Promise<SupabaseClient>>();
function kioskFor(restaurantId: string): Promise<SupabaseClient> {
  let pending = kioskClientCache.get(restaurantId);
  if (!pending) {
    pending = (async () => {
      const { data, error } = await admin
        .from("devices")
        .insert({ restaurant_id: restaurantId, kind: "kiosk", name: `kiosk-test-${runId}`, status: "paired" })
        .select("id")
        .single();
      if (error) throw error;
      const token = await signDeviceToken(data.id as string, restaurantId, "kiosk");
      return createClient(url, anonKey, {
        auth: { persistSession: false },
        accessToken: async () => token,
      });
    })();
    kioskClientCache.set(restaurantId, pending);
  }
  return pending;
}

const kioskRpc = {
  async rpc(
    fn: string,
    args: { payload: { restaurant_id: string } & Record<string, unknown> }
  ) {
    const client = await kioskFor(args.payload.restaurant_id);
    return client.rpc(fn, args);
  },
};

// Unique slugs so a crashed previous run can't collide with this one.
const runId = Date.now().toString(36);

type MenuFixture = {
  restaurantId: string;
  itemId: string; // Burger: 5000 ore, one removable+non-extra ingredient, one addable-as-extra ingredient, one option group
  removableIngredientId: string; // default_included, removable, NOT addable_as_extra
  nonRemovableIngredientId: string; // default_included, NOT removable
  extraIngredientId: string; // addable_as_extra, extra_price_ore = 300
  optionGroupId: string; // required (schema default), single-select
  defaultOptionId: string; // price_delta_ore = 0, is_default
  optionId: string; // price_delta_ore = 150, not default
  otherItemId: string; // second item, own option group (for cross-item rejection)
  otherOptionId: string;
  inactiveCategoryItemId: string; // item in an inactive category
};

async function seedMenu(tag: string): Promise<MenuFixture> {
  const { data: restaurant, error: rErr } = await admin
    .from("restaurants")
    .insert({ slug: `orders-${tag}-${runId}`, name: `Orders Test ${tag}`, active: true })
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

  const { data: inactiveCategory, error: inactiveCatErr } = await admin
    .from("categories")
    .insert({ restaurant_id: restaurantId, name: { da: "Skjult", en: "Hidden" }, active: false })
    .select("id")
    .single();
  if (inactiveCatErr) throw inactiveCatErr;

  const { data: item, error: itemErr } = await admin
    .from("items")
    .insert({
      restaurant_id: restaurantId,
      category_id: category.id,
      name: { da: "Test Burger", en: "Test Burger" },
      price_ore: 5000,
    })
    .select("id")
    .single();
  if (itemErr) throw itemErr;
  const itemId = item.id as string;

  const { data: otherItem, error: otherItemErr } = await admin
    .from("items")
    .insert({
      restaurant_id: restaurantId,
      category_id: category.id,
      name: { da: "Anden Ret", en: "Other Dish" },
      price_ore: 3000,
    })
    .select("id")
    .single();
  if (otherItemErr) throw otherItemErr;
  const otherItemId = otherItem.id as string;

  const { data: inactiveCategoryItem, error: inactiveCategoryItemErr } = await admin
    .from("items")
    .insert({
      restaurant_id: restaurantId,
      category_id: inactiveCategory.id,
      name: { da: "Skjult Ret", en: "Hidden Dish" },
      price_ore: 4000,
    })
    .select("id")
    .single();
  if (inactiveCategoryItemErr) throw inactiveCategoryItemErr;

  const { data: removableIngredient, error: riErr } = await admin
    .from("ingredients")
    .insert({ restaurant_id: restaurantId, name: { da: "Salat", en: "Lettuce" } })
    .select("id")
    .single();
  if (riErr) throw riErr;

  const { data: nonRemovableIngredient, error: nriErr } = await admin
    .from("ingredients")
    .insert({ restaurant_id: restaurantId, name: { da: "Bolle", en: "Bun" } })
    .select("id")
    .single();
  if (nriErr) throw nriErr;

  const { data: extraIngredient, error: eiErr } = await admin
    .from("ingredients")
    .insert({ restaurant_id: restaurantId, name: { da: "Bacon", en: "Bacon" }, extra_price_ore: 300 })
    .select("id")
    .single();
  if (eiErr) throw eiErr;

  const { error: liErr } = await admin.from("item_ingredients").insert([
    {
      item_id: itemId,
      ingredient_id: removableIngredient.id,
      default_included: true,
      removable: true,
      addable_as_extra: false,
    },
    {
      item_id: itemId,
      ingredient_id: nonRemovableIngredient.id,
      default_included: true,
      removable: false,
      addable_as_extra: false,
    },
    {
      item_id: itemId,
      ingredient_id: extraIngredient.id,
      default_included: false,
      removable: false,
      addable_as_extra: true,
    },
  ]);
  if (liErr) throw liErr;

  const { data: group, error: groupErr } = await admin
    .from("option_groups")
    .insert({ item_id: itemId, name: { da: "Størrelse", en: "Size" } })
    .select("id")
    .single();
  if (groupErr) throw groupErr;

  const { data: defaultOption, error: defOptErr } = await admin
    .from("options")
    .insert({ option_group_id: group.id, name: { da: "Normal", en: "Normal" }, is_default: true, price_delta_ore: 0 })
    .select("id")
    .single();
  if (defOptErr) throw defOptErr;

  const { data: option, error: optErr } = await admin
    .from("options")
    .insert({ option_group_id: group.id, name: { da: "Stor", en: "Large" }, price_delta_ore: 150 })
    .select("id")
    .single();
  if (optErr) throw optErr;

  const { data: otherGroup, error: otherGroupErr } = await admin
    .from("option_groups")
    .insert({ item_id: otherItemId, name: { da: "Type", en: "Type" } })
    .select("id")
    .single();
  if (otherGroupErr) throw otherGroupErr;

  const { data: otherOption, error: otherOptErr } = await admin
    .from("options")
    .insert({ option_group_id: otherGroup.id, name: { da: "A", en: "A" }, price_delta_ore: 0 })
    .select("id")
    .single();
  if (otherOptErr) throw otherOptErr;

  return {
    restaurantId,
    itemId,
    removableIngredientId: removableIngredient.id,
    nonRemovableIngredientId: nonRemovableIngredient.id,
    extraIngredientId: extraIngredient.id,
    optionGroupId: group.id,
    defaultOptionId: defaultOption.id,
    optionId: option.id,
    otherItemId,
    otherOptionId: otherOption.id,
    inactiveCategoryItemId: inactiveCategoryItem.id,
  };
}

let fx: MenuFixture;
let fx2: MenuFixture; // second restaurant, for daily-numbering independence + wrong-restaurant test
let demoBurgerRestaurantId: string;
let truffelBurgerId: string;

function idKey(suffix: string) {
  return `orders-test-${runId}-${suffix}`;
}

beforeAll(async () => {
  fx = await seedMenu("a");
  fx2 = await seedMenu("b");

  const { data: demoRestaurant, error: demoErr } = await admin
    .from("restaurants")
    .select("id")
    .eq("slug", "demo-burger")
    .single();
  if (demoErr) throw demoErr;
  demoBurgerRestaurantId = demoRestaurant.id as string;

  const { data: truffelBurger, error: truffelErr } = await admin
    .from("items")
    .select("id")
    .eq("restaurant_id", demoBurgerRestaurantId)
    .eq("active", false)
    .eq("name->>da", "Trøffel Burger")
    .single();
  if (truffelErr) throw truffelErr;
  truffelBurgerId = truffelBurger.id as string;
});

afterAll(async () => {
  await admin.from("restaurants").delete().in("id", [fx.restaurantId, fx2.restaurantId]);
  // The Trøffel (inactive-item) test calls create_order for the SHARED
  // demo-burger restaurant, which lazily mints a paired kiosk device there
  // via kioskFor — and demo-burger is NOT deleted in cleanup (it's seed
  // data). Delete this run's device so repeated `npm run test:db` runs don't
  // accumulate stray kiosk devices on the demo restaurant.
  await admin.from("devices").delete().eq("name", `kiosk-test-${runId}`);
});

describe("create_order RPC", () => {
  it("happy path: item + paid extra + option delta, quantity 2, correct total and snapshots", async () => {
    const { data, error } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("happy"),
        lines: [
          {
            item_id: fx.itemId,
            quantity: 2,
            extra_ingredient_ids: [fx.extraIngredientId],
            option_ids: [fx.optionId],
          },
        ],
      },
    });
    expect(error).toBeNull();
    // (5000 base + 300 extra + 150 option) * 2 = 10900
    expect(data.total_ore).toBe(10900);
    expect(data.status).toBe("paid");
    expect(data.order_number).toBeGreaterThan(0);

    const { data: orderItems, error: oiErr } = await admin
      .from("order_items")
      .select("id, name_snapshot, unit_price_ore, quantity, order_item_modifications(kind, name_snapshot, price_delta_ore)")
      .eq("order_id", data.order_id);
    expect(oiErr).toBeNull();
    expect(orderItems).toHaveLength(1);
    expect(orderItems![0].name_snapshot.da).toBe("Test Burger");
    expect(orderItems![0].unit_price_ore).toBe(5000);
    expect(orderItems![0].quantity).toBe(2);

    const mods = orderItems![0].order_item_modifications as Array<{
      kind: string;
      name_snapshot: { da: string };
      price_delta_ore: number;
    }>;
    expect(mods).toHaveLength(2);
    const extraMod = mods.find((m) => m.kind === "add_extra");
    expect(extraMod?.name_snapshot.da).toBe("Bacon");
    expect(extraMod?.price_delta_ore).toBe(300);
    const optionMod = mods.find((m) => m.kind === "option");
    expect(optionMod?.name_snapshot.da).toBe("Stor");
    expect(optionMod?.price_delta_ore).toBe(150);
  });

  it("removing a removable ingredient: allowed, price unchanged, modification row recorded", async () => {
    const { data, error } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "dine_in",
        idempotency_key: idKey("remove"),
        lines: [
          {
            item_id: fx.itemId,
            quantity: 1,
            removed_ingredient_ids: [fx.removableIngredientId],
            option_ids: [fx.defaultOptionId], // required group, free default
          },
        ],
      },
    });
    expect(error).toBeNull();
    expect(data.total_ore).toBe(5000);

    const { data: orderItems } = await admin
      .from("order_items")
      .select("id, order_item_modifications(kind, name_snapshot, price_delta_ore)")
      .eq("order_id", data.order_id);
    const mods = orderItems![0].order_item_modifications as Array<{
      kind: string;
      name_snapshot: { da: string };
      price_delta_ore: number;
    }>;
    // Two rows: the removal + the (free, required) default option.
    expect(mods).toHaveLength(2);
    const removal = mods.find((m) => m.kind === "remove_ingredient");
    expect(removal).toBeDefined();
    expect(removal!.name_snapshot.da).toBe("Salat");
    expect(removal!.price_delta_ore).toBe(0);
  });

  it("idempotency: same key twice returns the same order, no duplicate created", async () => {
    const key = idKey("idempotent");
    const payload = {
      restaurant_id: fx.restaurantId,
      order_type: "takeaway",
      idempotency_key: key,
      lines: [{ item_id: fx.itemId, quantity: 1, option_ids: [fx.defaultOptionId] }],
    };

    const { data: first, error: firstErr } = await kioskRpc.rpc("create_order", { payload });
    expect(firstErr).toBeNull();

    const { data: second, error: secondErr } = await kioskRpc.rpc("create_order", { payload });
    expect(secondErr).toBeNull();

    expect(second.order_id).toBe(first.order_id);
    expect(second.order_number).toBe(first.order_number);
    expect(second.total_ore).toBe(first.total_ore);

    const { data: matchingOrders, error: countErr } = await admin
      .from("orders")
      .select("id")
      .eq("restaurant_id", fx.restaurantId)
      .eq("idempotency_key", key);
    expect(countErr).toBeNull();
    expect(matchingOrders).toHaveLength(1);
  });

  it("daily numbering: two orders in the same restaurant get numbers 1 and 2; a second restaurant starts at 1 independently", async () => {
    const { data: first, error: firstErr } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx2.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("numbering-1"),
        lines: [{ item_id: fx2.itemId, quantity: 1, option_ids: [fx2.defaultOptionId] }],
      },
    });
    expect(firstErr).toBeNull();
    expect(first.order_number).toBe(1);

    const { data: second, error: secondErr } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx2.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("numbering-2"),
        lines: [{ item_id: fx2.itemId, quantity: 1, option_ids: [fx2.defaultOptionId] }],
      },
    });
    expect(secondErr).toBeNull();
    expect(second.order_number).toBe(2);

    // fx (the first restaurant) already has orders from earlier tests in this
    // file, so we only assert fx2's own numbering is independent (starts at 1),
    // not that fx and fx2 share the same sequence.
  });

  it("idempotency race does not burn daily order numbers (next order stays contiguous)", async () => {
    // Fresh restaurant with a bare item (no option groups) so order numbers
    // are deterministic: the concurrent batch must produce order #1 and the
    // follow-up order must be #2 — any counter increment "burned" by a
    // losing duplicate call would surface as a gap (#3+).
    const { data: restaurant, error: rErr } = await admin
      .from("restaurants")
      .insert({ slug: `orders-race-${runId}`, name: "Orders Race Test", active: true })
      .select("id")
      .single();
    expect(rErr).toBeNull();
    const { data: category } = await admin
      .from("categories")
      .insert({ restaurant_id: restaurant!.id, name: { da: "Kat", en: "Cat" } })
      .select("id")
      .single();
    const { data: item } = await admin
      .from("items")
      .insert({
        restaurant_id: restaurant!.id,
        category_id: category!.id,
        name: { da: "Race Ret", en: "Race Dish" },
        price_ore: 1000,
      })
      .select("id")
      .single();

    try {
      const payload = {
        restaurant_id: restaurant!.id,
        order_type: "takeaway",
        idempotency_key: idKey("race"),
        lines: [{ item_id: item!.id, quantity: 1 }],
      };
      // Fire the same request 8 times concurrently: some will race past the
      // fast-path select and hit the unique_violation fallback.
      const results = await Promise.all(
        Array.from({ length: 8 }, () => kioskRpc.rpc("create_order", { payload }))
      );
      for (const r of results) {
        expect(r.error).toBeNull();
        expect(r.data.order_id).toBe(results[0].data.order_id);
        expect(r.data.order_number).toBe(1);
      }

      const { data: followUp, error: fuErr } = await kioskRpc.rpc("create_order", {
        payload: {
          restaurant_id: restaurant!.id,
          order_type: "takeaway",
          idempotency_key: idKey("race-follow-up"),
          lines: [{ item_id: item!.id, quantity: 1 }],
        },
      });
      expect(fuErr).toBeNull();
      expect(followUp.order_number).toBe(2); // no gap: losers must not consume a number
    } finally {
      await admin.from("restaurants").delete().eq("id", restaurant!.id);
    }
  });

  it("rejects an order that skips a required option group", async () => {
    const { data, error } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("missing-required-option"),
        lines: [{ item_id: fx.itemId, quantity: 1 }], // no option_ids, but Størrelse is required
      },
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/missing_required_option/);
  });

  it("rejects an inactive item (seeded Trøffel Burger)", async () => {
    const { data, error } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: demoBurgerRestaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("inactive-item"),
        lines: [{ item_id: truffelBurgerId, quantity: 1 }],
      },
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/item_inactive/);
  });

  it("rejects removing a non-removable ingredient", async () => {
    const { data, error } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("non-removable"),
        lines: [
          {
            item_id: fx.itemId,
            quantity: 1,
            removed_ingredient_ids: [fx.nonRemovableIngredientId],
          },
        ],
      },
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/invalid_modifier/);
  });

  it("rejects an option from another item's option group", async () => {
    const { data, error } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("cross-item-option"),
        lines: [
          {
            item_id: fx.itemId,
            quantity: 1,
            option_ids: [fx.otherOptionId],
          },
        ],
      },
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/invalid_modifier/);
  });

  it("rejects two options from the same single-select group", async () => {
    const { data, error } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("double-option"),
        lines: [
          {
            item_id: fx.itemId,
            quantity: 1,
            option_ids: [fx.defaultOptionId, fx.optionId], // both from Størrelse
          },
        ],
      },
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/invalid_modifier/);
  });

  it("rejects quantity 0 and negative quantity", async () => {
    const { data: zeroData, error: zeroErr } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("qty-zero"),
        lines: [{ item_id: fx.itemId, quantity: 0 }],
      },
    });
    expect(zeroData).toBeNull();
    expect(zeroErr).not.toBeNull();
    expect(zeroErr!.message).toMatch(/invalid_quantity/);

    const { data: negData, error: negErr } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("qty-negative"),
        lines: [{ item_id: fx.itemId, quantity: -1 }],
      },
    });
    expect(negData).toBeNull();
    expect(negErr).not.toBeNull();
    expect(negErr!.message).toMatch(/invalid_quantity/);
  });

  it("rejects an item that belongs to a different restaurant than the one specified", async () => {
    const { data, error } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("wrong-restaurant"),
        lines: [{ item_id: fx2.itemId, quantity: 1 }],
      },
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/item_wrong_restaurant/);
  });

  it("rejects an item whose category is inactive", async () => {
    const { data, error } = await kioskRpc.rpc("create_order", {
      payload: {
        restaurant_id: fx.restaurantId,
        order_type: "takeaway",
        idempotency_key: idKey("inactive-category"),
        lines: [{ item_id: fx.inactiveCategoryItemId, quantity: 1 }],
      },
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/item_inactive/);
  });
});

describe("security: anon cannot write orders directly", () => {
  it("anon cannot insert into orders", async () => {
    const { data, error } = await anon
      .from("orders")
      .insert({
        restaurant_id: fx.restaurantId,
        order_number: 999,
        type: "takeaway",
        total_ore: 100,
        idempotency_key: "hack-attempt",
      })
      .select();
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.code).toBe("42501");
  });

  it("anon cannot insert into order_items", async () => {
    const { data: existingOrder } = await admin
      .from("orders")
      .select("id")
      .eq("restaurant_id", fx.restaurantId)
      .limit(1)
      .single();

    const { data, error } = await anon
      .from("order_items")
      .insert({
        order_id: existingOrder!.id,
        item_id: fx.itemId,
        name_snapshot: { da: "Hacket", en: "Hacked" },
        unit_price_ore: 1,
        quantity: 1,
      })
      .select();
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    expect(error!.code).toBe("42501");
  });

  it("anon can no longer select orders directly (Task 11 closed the Task 7 anon-read window)", async () => {
    // Task 11 re-closed the deliberately-open Task 7 anon-read surface: the
    // anon SELECT grant on orders was REVOKED and the anon RLS policy
    // dropped, replaced by a device-role-only (paired KDS) policy. So a
    // plain anon client is back to zero access — now at the grant level
    // (42501), the same wall order_daily_counters has always had. The
    // device-scoped read matrix is covered by tests/db/devices.test.ts.
    const { data, error } = await anon.from("orders").select("id").eq("restaurant_id", fx.restaurantId);
    expect(error).not.toBeNull();
    expect(error!.code).toBe("42501");
    expect(data).toBeNull();
  });

  it("anon still cannot update or delete orders directly (writes only via the RPCs)", async () => {
    const { data: existingOrder } = await admin
      .from("orders")
      .select("id, status")
      .eq("restaurant_id", fx.restaurantId)
      .limit(1)
      .single();

    // Anon has no UPDATE/DELETE grant on orders (and after Task 11, no
    // SELECT either), so both fail at the grant level (42501).
    const { error: updateErr } = await anon
      .from("orders")
      .update({ status: "completed" })
      .eq("id", existingOrder!.id);
    expect(updateErr).not.toBeNull();
    expect(updateErr!.code).toBe("42501");

    const { data: unchanged } = await admin
      .from("orders")
      .select("status")
      .eq("id", existingOrder!.id)
      .single();
    expect(unchanged!.status).toBe(existingOrder!.status);

    const { error: deleteErr } = await anon.from("orders").delete().eq("id", existingOrder!.id);
    expect(deleteErr).not.toBeNull();
    expect(deleteErr!.code).toBe("42501");

    const { data: stillThere } = await admin.from("orders").select("id").eq("id", existingOrder!.id).maybeSingle();
    expect(stillThere).not.toBeNull();
  });
});
