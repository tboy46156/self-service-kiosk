import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { getItemDetail, getMenuCategories, getRestaurantBySlug } from "@/lib/menu";

// Live-DB integration test of the menu data-fetch layer (src/lib/menu.ts)
// against the seeded "Demo Burger" restaurant, using the same anon client the
// real kiosk UI uses (RLS-restricted). Do NOT import src/lib/supabase/admin.ts
// here — it uses `import "server-only"`; the admin client below is only used
// to look up ids that anon isn't allowed to see (the inactive item).
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const anon: SupabaseClient = createClient(url, anonKey, {
  auth: { persistSession: false },
});
const admin: SupabaseClient = createClient(url, serviceRoleKey, {
  auth: { persistSession: false },
});

describe("menu query layer against the seeded Demo Burger restaurant", () => {
  it("getRestaurantBySlug finds the active seeded restaurant", async () => {
    const restaurant = await getRestaurantBySlug(anon, "demo-burger");
    expect(restaurant).not.toBeNull();
    expect(restaurant?.nameDa).toBe("Burger Palace");
    expect(restaurant?.active).toBe(true);
  });

  it("getRestaurantBySlug returns null for an unknown slug", async () => {
    expect(await getRestaurantBySlug(anon, "does-not-exist")).toBeNull();
  });

  it("getMenuCategories returns the seeded categories sorted, with the inactive Trøffel Burger absent", async () => {
    const restaurant = await getRestaurantBySlug(anon, "demo-burger");
    const categories = await getMenuCategories(anon, restaurant!.id);

    expect(categories.map((c) => c.nameDa)).toEqual([
      "Burgere",
      "Sider",
      "Drikkevarer",
    ]);

    const burgere = categories.find((c) => c.nameDa === "Burgere")!;
    const names = burgere.items.map((i) => i.nameDa);
    expect(names).toContain("Classic Burger");
    expect(names).not.toContain("Trøffel Burger");

    // Sorted by sort_order (Classic, Bacon Cheeseburger, Chicken, Veggie).
    expect(names).toEqual([
      "Classic Burger",
      "Bacon Cheeseburger",
      "Chicken Burger",
      "Vegetar Burger",
    ]);
  });

  it("getItemDetail returns ingredients and a preselectable required option group for Classic Burger", async () => {
    const restaurant = await getRestaurantBySlug(anon, "demo-burger");
    const categories = await getMenuCategories(anon, restaurant!.id);
    const classic = categories
      .flatMap((c) => c.items)
      .find((i) => i.nameDa === "Classic Burger")!;

    const detail = await getItemDetail(anon, restaurant!.id, classic.id);

    expect(detail).not.toBeNull();
    expect(detail?.priceOre).toBe(6900);

    const removableDefaults = detail!.ingredients.filter(
      (i) => i.defaultIncluded && i.removable
    );
    expect(removableDefaults.map((i) => i.nameDa).sort()).toEqual(
      ["Løg", "Salat", "Syltede Agurker", "Tomat"].sort()
    );

    const extras = detail!.ingredients.filter((i) => i.addableAsExtra);
    expect(extras.map((i) => i.nameDa).sort()).toEqual(["Bacon", "Cheddar Ost"]);
    expect(extras.find((i) => i.nameDa === "Bacon")?.extraPriceOre).toBe(800);

    expect(detail!.optionGroups).toHaveLength(1);
    const [sauceGroup] = detail!.optionGroups;
    expect(sauceGroup.nameDa).toBe("Sauce");
    expect(sauceGroup.required).toBe(true);
    expect(sauceGroup.options.map((o) => o.nameDa)).toEqual([
      "Burgerdressing",
      "BBQ",
      "Chipotle Mayo",
    ]);
    expect(sauceGroup.options.find((o) => o.isDefault)?.nameDa).toBe(
      "Burgerdressing"
    );
  });

  it("getItemDetail returns null for the inactive Trøffel Burger, even though the row exists", async () => {
    const { data: truffle, error } = await admin
      .from("items")
      .select("id, restaurant_id")
      .eq("name->>da", "Trøffel Burger")
      .single();
    expect(error).toBeNull();

    expect(
      await getItemDetail(anon, truffle!.restaurant_id, truffle!.id)
    ).toBeNull();
  });

  it("getItemDetail returns null for a nonexistent item id", async () => {
    const restaurant = await getRestaurantBySlug(anon, "demo-burger");
    expect(
      await getItemDetail(
        anon,
        restaurant!.id,
        "00000000-0000-0000-0000-000000000000"
      )
    ).toBeNull();
  });

  it("getItemDetail never resolves another restaurant's item (tenant scoping)", async () => {
    // Second minimal restaurant fixture, self-cleaning (same pattern as
    // tests/db/menu-rls.test.ts): a valid, active, public-readable item that
    // simply belongs to a DIFFERENT restaurant than Demo Burger.
    const runId = Date.now().toString(36);
    const otherSlug = `tenant-scope-${runId}`;

    const { data: other, error: rErr } = await admin
      .from("restaurants")
      .insert({ slug: otherSlug, name: "Other Restaurant", active: true })
      .select("id")
      .single();
    expect(rErr).toBeNull();

    try {
      const { data: otherCat, error: cErr } = await admin
        .from("categories")
        .insert({ restaurant_id: other!.id, name: { da: "Andet", en: "Other" } })
        .select("id")
        .single();
      expect(cErr).toBeNull();

      const { data: otherItem, error: iErr } = await admin
        .from("items")
        .insert({
          restaurant_id: other!.id,
          category_id: otherCat!.id,
          name: { da: "Fremmed Ret", en: "Foreign Dish" },
          price_ore: 12300,
        })
        .select("id")
        .single();
      expect(iErr).toBeNull();

      const demo = await getRestaurantBySlug(anon, "demo-burger");

      // Demo Burger's kiosk must NOT resolve the other restaurant's item...
      expect(await getItemDetail(anon, demo!.id, otherItem!.id)).toBeNull();
      // ...while the other restaurant's own kiosk resolves it fine.
      const own = await getItemDetail(anon, other!.id, otherItem!.id);
      expect(own?.nameDa).toBe("Fremmed Ret");
      // And the other kiosk equally can't resolve a Demo Burger item.
      const demoCategories = await getMenuCategories(anon, demo!.id);
      const demoItem = demoCategories[0].items[0];
      expect(await getItemDetail(anon, other!.id, demoItem.id)).toBeNull();
    } finally {
      // Cascade-deletes the category and item created above.
      await admin.from("restaurants").delete().eq("slug", otherSlug);
    }
  });
});
