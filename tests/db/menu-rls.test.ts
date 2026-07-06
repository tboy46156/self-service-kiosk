import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Clients are built from env vars loaded by tests/setup/db-env.ts.
// Do NOT import src/lib/supabase/admin.ts here — it uses `import "server-only"`.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const admin: SupabaseClient = createClient(url, serviceRoleKey, {
  auth: { persistSession: false },
});
const anon: SupabaseClient = createClient(url, anonKey, {
  auth: { persistSession: false },
});

// Unique slugs so a crashed previous run can't collide with this one.
const runId = Date.now().toString(36);
const activeSlug = `rls-active-${runId}`;
const inactiveSlug = `rls-inactive-${runId}`;

let activeRestaurantId: string;
let inactiveRestaurantId: string;
let activeItemId: string;

async function seedMenu(restaurantId: string, tag: string) {
  const { data: category, error: catErr } = await admin
    .from("categories")
    .insert({ restaurant_id: restaurantId, name: { da: `Kat ${tag}`, en: `Cat ${tag}` } })
    .select("id")
    .single();
  if (catErr) throw catErr;

  const { data: item, error: itemErr } = await admin
    .from("items")
    .insert({
      restaurant_id: restaurantId,
      category_id: category.id,
      name: { da: `Ret ${tag}`, en: `Dish ${tag}` },
      price_ore: 9500,
    })
    .select("id")
    .single();
  if (itemErr) throw itemErr;

  const { data: ingredient, error: ingErr } = await admin
    .from("ingredients")
    .insert({ restaurant_id: restaurantId, name: { da: `Ost ${tag}`, en: `Cheese ${tag}` } })
    .select("id")
    .single();
  if (ingErr) throw ingErr;

  const { error: iiErr } = await admin
    .from("item_ingredients")
    .insert({ item_id: item.id, ingredient_id: ingredient.id });
  if (iiErr) throw iiErr;

  const { data: group, error: groupErr } = await admin
    .from("option_groups")
    .insert({ item_id: item.id, name: { da: `Størrelse ${tag}`, en: `Size ${tag}` } })
    .select("id")
    .single();
  if (groupErr) throw groupErr;

  const { error: optErr } = await admin
    .from("options")
    .insert({ option_group_id: group.id, name: { da: "Stor", en: "Large" }, is_default: true });
  if (optErr) throw optErr;

  return { itemId: item.id as string };
}

beforeAll(async () => {
  const { data: active, error: activeErr } = await admin
    .from("restaurants")
    .insert({ slug: activeSlug, name: "Active Test Restaurant", active: true })
    .select("id")
    .single();
  if (activeErr) throw activeErr;
  activeRestaurantId = active.id;

  const { data: inactive, error: inactiveErr } = await admin
    .from("restaurants")
    .insert({ slug: inactiveSlug, name: "Inactive Test Restaurant", active: false })
    .select("id")
    .single();
  if (inactiveErr) throw inactiveErr;
  inactiveRestaurantId = inactive.id;

  const activeSeed = await seedMenu(activeRestaurantId, "A");
  activeItemId = activeSeed.itemId;
  await seedMenu(inactiveRestaurantId, "B");
});

afterAll(async () => {
  // Deleting the restaurants cascades to all menu rows created above.
  await admin
    .from("restaurants")
    .delete()
    .in("slug", [activeSlug, inactiveSlug]);
});

describe("public-read RLS on menu tables", () => {
  it("anon sees only the active restaurant", async () => {
    const { data, error } = await anon
      .from("restaurants")
      .select("id, slug")
      .in("slug", [activeSlug, inactiveSlug]);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].slug).toBe(activeSlug);
  });

  it("anon sees categories only for the active restaurant", async () => {
    const { data, error } = await anon
      .from("categories")
      .select("id, restaurant_id")
      .in("restaurant_id", [activeRestaurantId, inactiveRestaurantId]);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].restaurant_id).toBe(activeRestaurantId);
  });

  it("anon sees items only for the active restaurant", async () => {
    const { data, error } = await anon
      .from("items")
      .select("id, restaurant_id")
      .in("restaurant_id", [activeRestaurantId, inactiveRestaurantId]);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].restaurant_id).toBe(activeRestaurantId);
  });

  it("anon sees ingredients only for the active restaurant", async () => {
    const { data, error } = await anon
      .from("ingredients")
      .select("id, restaurant_id")
      .in("restaurant_id", [activeRestaurantId, inactiveRestaurantId]);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].restaurant_id).toBe(activeRestaurantId);
  });

  it("anon sees item_ingredients, option_groups and options only via the active item", async () => {
    const { data: itemIngredients, error: iiErr } = await anon
      .from("item_ingredients")
      .select("item_id, items!inner(restaurant_id)")
      .in("items.restaurant_id", [activeRestaurantId, inactiveRestaurantId]);
    expect(iiErr).toBeNull();
    expect(itemIngredients).toHaveLength(1);
    expect(itemIngredients![0].item_id).toBe(activeItemId);

    const { data: groups, error: gErr } = await anon
      .from("option_groups")
      .select("id, item_id, items!inner(restaurant_id)")
      .in("items.restaurant_id", [activeRestaurantId, inactiveRestaurantId]);
    expect(gErr).toBeNull();
    expect(groups).toHaveLength(1);
    expect(groups![0].item_id).toBe(activeItemId);

    const groupId = groups![0].id;
    const { data: options, error: oErr } = await anon
      .from("options")
      .select("id, option_group_id")
      .eq("option_group_id", groupId);
    expect(oErr).toBeNull();
    expect(options).toHaveLength(1);
  });

  it("anon cannot insert into items", async () => {
    const { data, error } = await anon
      .from("items")
      .insert({
        restaurant_id: activeRestaurantId,
        category_id: activeRestaurantId, // value irrelevant; insert must be rejected
        name: { da: "Hacket", en: "Hacked" },
        price_ore: 1,
      })
      .select();
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    // 42501 = insufficient_privilege (RLS denies writes for anon)
    expect(error!.code).toBe("42501");
  });
});
