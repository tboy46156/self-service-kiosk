import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

// Clients are built from env vars loaded by tests/setup/db-env.ts.
// Do NOT import src/lib/supabase/admin.ts here — it uses `import "server-only"`.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const anon: SupabaseClient = createClient(url, anonKey, {
  auth: { persistSession: false },
});
const admin: SupabaseClient = createClient(url, serviceRoleKey, {
  auth: { persistSession: false },
});

let restaurantId: string;

describe("demo seed data (Demo Burger)", () => {
  beforeAll(async () => {
    const { data, error } = await anon
      .from("restaurants")
      .select("id, slug, name, active")
      .eq("slug", "demo-burger")
      .single();
    expect(error).toBeNull();
    expect(data?.active).toBe(true);
    expect(data?.name).toBe("Burger Palace");
    restaurantId = data!.id;
  });

  it("has the three demo categories in order", async () => {
    const { data, error } = await anon
      .from("categories")
      .select("name, sort_order")
      .eq("restaurant_id", restaurantId)
      .order("sort_order");
    expect(error).toBeNull();
    expect(data).toHaveLength(3);
    expect(data!.map((c) => c.name.da)).toEqual(["Burgere", "Sider", "Drikkevarer"]);
  });

  it("has 10 active demo items, including a priced Classic Burger", async () => {
    const { data, error } = await anon
      .from("items")
      .select("name, price_ore")
      .eq("restaurant_id", restaurantId);
    expect(error).toBeNull();
    expect(data).toHaveLength(10);

    const classicBurger = data!.find((i) => i.name.da === "Classic Burger");
    expect(classicBurger?.price_ore).toBe(6900);
  });

  it("has ingredients with a paid extra (Bacon = 8 kr)", async () => {
    const { data, error } = await anon
      .from("ingredients")
      .select("name, extra_price_ore")
      .eq("restaurant_id", restaurantId);
    expect(error).toBeNull();

    const bacon = data!.find((i) => i.name.da === "Bacon");
    expect(bacon?.extra_price_ore).toBe(800);
    const cheddar = data!.find((i) => i.name.da === "Cheddar Ost");
    expect(cheddar?.extra_price_ore).toBe(700);
  });

  it("Classic Burger has default removable ingredients and Bacon as a paid extra", async () => {
    const { data: items } = await anon
      .from("items")
      .select("id, item_ingredients(default_included, removable, addable_as_extra, ingredients(name))")
      .eq("name->>da", "Classic Burger")
      .single();

    const links = items!.item_ingredients as unknown as Array<{
      default_included: boolean;
      removable: boolean;
      addable_as_extra: boolean;
      ingredients: { name: { da: string } };
    }>;

    const lettuce = links.find((l) => l.ingredients.name.da === "Salat");
    expect(lettuce?.default_included).toBe(true);
    expect(lettuce?.removable).toBe(true);

    const bacon = links.find((l) => l.ingredients.name.da === "Bacon");
    expect(bacon?.default_included).toBe(false);
    expect(bacon?.addable_as_extra).toBe(true);
  });

  it("Classic Burger has a required Sauce option group with a default option", async () => {
    const { data: item } = await anon
      .from("items")
      .select("id")
      .eq("name->>da", "Classic Burger")
      .single();

    const { data: groups, error } = await anon
      .from("option_groups")
      .select("name, required, options(name, price_delta_ore, is_default)")
      .eq("item_id", item!.id);
    expect(error).toBeNull();
    expect(groups).toHaveLength(1);
    expect(groups![0].name.da).toBe("Sauce");
    expect(groups![0].required).toBe(true);

    const options = groups![0].options as Array<{
      name: { da: string };
      price_delta_ore: number;
      is_default: boolean;
    }>;
    expect(options).toHaveLength(3);
    expect(options.filter((o) => o.is_default)).toHaveLength(1);
  });

  it("Cola has a Størrelse option group with a priced Large option", async () => {
    const { data: item } = await anon
      .from("items")
      .select("id")
      .eq("name->>da", "Cola")
      .single();

    const { data: groups, error } = await anon
      .from("option_groups")
      .select("name, required, options(name, price_delta_ore, is_default)")
      .eq("item_id", item!.id);
    expect(error).toBeNull();
    expect(groups).toHaveLength(1);
    expect(groups![0].name.da).toBe("Størrelse");

    const options = groups![0].options as Array<{
      name: { da: string };
      price_delta_ore: number;
      is_default: boolean;
    }>;
    const large = options.find((o) => o.name.da === "Large");
    expect(large?.price_delta_ore).toBe(500);
  });

  it("has an inactive (sold-out) item that exists but is hidden from anon", async () => {
    // Service role bypasses RLS: the inactive item must be seeded.
    const { data: adminItems, error: adminErr } = await admin
      .from("items")
      .select("id, name, active")
      .eq("restaurant_id", restaurantId)
      .eq("active", false);
    expect(adminErr).toBeNull();
    expect(adminItems!.length).toBeGreaterThanOrEqual(1);

    const soldOut = adminItems!.find((i) => i.name.da === "Trøffel Burger");
    expect(soldOut).toBeDefined();

    // public_read_items filters on `active`, so anon must NOT see it.
    const { data: anonItem, error: anonErr } = await anon
      .from("items")
      .select("id")
      .eq("id", soldOut!.id)
      .maybeSingle();
    expect(anonErr).toBeNull();
    expect(anonItem).toBeNull();
  });
});
