import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getItemDetail,
  getMenuCategories,
  getRestaurantBySlug,
  MenuNetworkError,
} from "@/lib/menu";

/**
 * Minimal fake of the Supabase query-builder chain: every chain method
 * (select/eq/order/maybeSingle) returns the same thenable object, mirroring
 * how PostgrestFilterBuilder resolves to `{ data, error }` when awaited —
 * regardless of how many filters were chained before it. An optional
 * `eqCalls` array records every `.eq(column, value)` so tests can assert
 * which filters a query applied (the fake itself never filters `data`).
 */
function fakeTable(
  result: { data: unknown; error: unknown },
  eqCalls?: [string, unknown][]
) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: (column: string, value: unknown) => {
      eqCalls?.push([column, value]);
      return chain;
    },
    order: () => chain,
    maybeSingle: () => Promise.resolve(result),
    then: (resolve: (value: typeof result) => unknown) =>
      Promise.resolve(result).then(resolve),
  };
  return chain;
}

function fakeClient(tables: Record<string, ReturnType<typeof fakeTable>>) {
  return {
    from: (table: string) => {
      const found = tables[table];
      if (!found) throw new Error(`no fake table registered for "${table}"`);
      return found;
    },
  } as unknown as SupabaseClient;
}

describe("getRestaurantBySlug", () => {
  it("maps an active restaurant row to the Restaurant shape", async () => {
    const client = fakeClient({
      restaurants: fakeTable({
        data: { id: "r1", slug: "demo-burger", name: "Demo Burger", active: true, settings: {} },
        error: null,
      }),
    });

    const restaurant = await getRestaurantBySlug(client, "demo-burger");

    expect(restaurant).toEqual({
      id: "r1",
      slug: "demo-burger",
      nameDa: "Demo Burger",
      active: true,
      welcomeText: "",
    });
  });

  it("surfaces settings.welcome_text as welcomeText", async () => {
    const client = fakeClient({
      restaurants: fakeTable({
        data: {
          id: "r1",
          slug: "demo-burger",
          name: "Demo Burger",
          active: true,
          settings: { welcome_text: "Velkommen til Demo Burger!" },
        },
        error: null,
      }),
    });

    const restaurant = await getRestaurantBySlug(client, "demo-burger");

    expect(restaurant?.welcomeText).toBe("Velkommen til Demo Burger!");
  });

  it("returns null when no restaurant is found", async () => {
    const client = fakeClient({
      restaurants: fakeTable({ data: null, error: null }),
    });

    expect(await getRestaurantBySlug(client, "missing")).toBeNull();
  });

  it("returns null on a query error", async () => {
    const client = fakeClient({
      restaurants: fakeTable({ data: null, error: { message: "boom" } }),
    });

    expect(await getRestaurantBySlug(client, "demo-burger")).toBeNull();
  });

  // Task 12: a NETWORK-class error (Supabase unreachable) must be
  // distinguishable from a genuine "not found" — thrown instead of silently
  // returning null, so error.tsx can show a friendly retry screen instead of
  // a misleading 404.
  it("throws MenuNetworkError on a network-class query error, instead of returning null", async () => {
    const client = fakeClient({
      restaurants: fakeTable({ data: null, error: { message: "Failed to fetch" } }),
    });

    await expect(getRestaurantBySlug(client, "demo-burger")).rejects.toThrow(
      MenuNetworkError
    );
  });
});

describe("getMenuCategories", () => {
  it("groups active items under active categories, sorted, and filters out inactive rows", async () => {
    const client = fakeClient({
      categories: fakeTable({
        data: [
          { id: "cat-burgere", name: { da: "Burgere", en: "Burgers" }, sort_order: 1, active: true },
          { id: "cat-sider", name: { da: "Sider", en: "Sides" }, sort_order: 2, active: true },
        ],
        error: null,
      }),
      items: fakeTable({
        data: [
          {
            id: "item-classic",
            category_id: "cat-burgere",
            name: { da: "Classic Burger", en: "Classic Burger" },
            price_ore: 6900,
            image_url: null,
            sort_order: 1,
            active: true,
          },
          {
            id: "item-truffle",
            category_id: "cat-burgere",
            name: { da: "Trøffel Burger", en: "Truffle Burger" },
            price_ore: 8900,
            image_url: null,
            sort_order: 5,
            active: false,
          },
          {
            id: "item-fries",
            category_id: "cat-sider",
            name: { da: "Pommes Frites", en: "French Fries" },
            price_ore: 3500,
            image_url: null,
            sort_order: 1,
            active: true,
          },
        ],
        error: null,
      }),
    });

    const categories = await getMenuCategories(client, "r1");

    expect(categories).toHaveLength(2);
    expect(categories[0]).toMatchObject({ id: "cat-burgere", nameDa: "Burgere" });
    expect(categories[0].items).toHaveLength(1);
    expect(categories[0].items[0]).toMatchObject({
      id: "item-classic",
      nameDa: "Classic Burger",
      priceOre: 6900,
    });
    // The inactive "Trøffel Burger" must never appear.
    expect(categories[0].items.some((i) => i.nameDa.includes("Trøffel"))).toBe(false);
    expect(categories[1]).toMatchObject({ id: "cat-sider", nameDa: "Sider" });
  });

  it("returns an empty array when the categories query errors", async () => {
    const client = fakeClient({
      categories: fakeTable({ data: null, error: { message: "boom" } }),
      items: fakeTable({ data: [], error: null }),
    });

    expect(await getMenuCategories(client, "r1")).toEqual([]);
  });

  it("throws MenuNetworkError on a network-class categories query error", async () => {
    const client = fakeClient({
      categories: fakeTable({ data: null, error: { message: "NetworkError when attempting to fetch resource" } }),
      items: fakeTable({ data: [], error: null }),
    });

    await expect(getMenuCategories(client, "r1")).rejects.toThrow(MenuNetworkError);
  });
});

describe("getItemDetail", () => {
  it("maps ingredients and option groups (sorted) for an active item", async () => {
    const client = fakeClient({
      items: fakeTable({
        data: {
          id: "item-classic",
          name: { da: "Classic Burger", en: "Classic Burger" },
          description: { da: "Lækker burger", en: "Tasty burger" },
          price_ore: 6900,
          image_url: null,
          active: true,
        },
        error: null,
      }),
      item_ingredients: fakeTable({
        data: [
          {
            default_included: true,
            removable: true,
            addable_as_extra: false,
            ingredients: { id: "ing-loeg", name: { da: "Løg", en: "Onion" }, extra_price_ore: 0 },
          },
          {
            default_included: false,
            removable: false,
            addable_as_extra: true,
            ingredients: { id: "ing-bacon", name: { da: "Bacon", en: "Bacon" }, extra_price_ore: 800 },
          },
        ],
        error: null,
      }),
      option_groups: fakeTable({
        data: [
          {
            id: "group-sauce",
            name: { da: "Sauce", en: "Sauce" },
            required: true,
            sort_order: 1,
            options: [
              {
                id: "opt-bbq",
                name: { da: "BBQ", en: "BBQ" },
                price_delta_ore: 0,
                is_default: false,
                sort_order: 2,
              },
              {
                id: "opt-dressing",
                name: { da: "Burgerdressing", en: "Burger Dressing" },
                price_delta_ore: 0,
                is_default: true,
                sort_order: 1,
              },
            ],
          },
        ],
        error: null,
      }),
    });

    const detail = await getItemDetail(client, "r1", "item-classic");

    expect(detail).not.toBeNull();
    expect(detail?.nameDa).toBe("Classic Burger");
    expect(detail?.descriptionDa).toBe("Lækker burger");
    expect(detail?.priceOre).toBe(6900);

    expect(detail?.ingredients).toEqual([
      {
        id: "ing-loeg",
        nameDa: "Løg",
        nameEn: "Onion",
        defaultIncluded: true,
        removable: true,
        addableAsExtra: false,
        extraPriceOre: 0,
      },
      {
        id: "ing-bacon",
        nameDa: "Bacon",
        nameEn: "Bacon",
        defaultIncluded: false,
        removable: false,
        addableAsExtra: true,
        extraPriceOre: 800,
      },
    ]);

    expect(detail?.optionGroups).toHaveLength(1);
    const [group] = detail!.optionGroups;
    expect(group.required).toBe(true);
    // Options must come back sorted by sort_order, not insertion order.
    expect(group.options.map((o) => o.id)).toEqual(["opt-dressing", "opt-bbq"]);
    expect(group.options.find((o) => o.isDefault)?.id).toBe("opt-dressing");
  });

  it("returns null for an inactive item", async () => {
    const client = fakeClient({
      items: fakeTable({
        data: { id: "item-truffle", name: { da: "Trøffel" }, description: {}, price_ore: 8900, image_url: null, active: false },
        error: null,
      }),
      item_ingredients: fakeTable({ data: [], error: null }),
      option_groups: fakeTable({ data: [], error: null }),
    });

    expect(await getItemDetail(client, "r1", "item-truffle")).toBeNull();
  });

  it("returns null when the item does not exist", async () => {
    const client = fakeClient({
      items: fakeTable({ data: null, error: null }),
      item_ingredients: fakeTable({ data: [], error: null }),
      option_groups: fakeTable({ data: [], error: null }),
    });

    expect(await getItemDetail(client, "r1", "missing")).toBeNull();
  });

  it("scopes the item query to the given restaurant (tenant scoping)", async () => {
    const eqCalls: [string, unknown][] = [];
    const client = fakeClient({
      items: fakeTable(
        {
          data: {
            id: "item-classic",
            name: { da: "Classic Burger" },
            description: {},
            price_ore: 6900,
            image_url: null,
            active: true,
          },
          error: null,
        },
        eqCalls
      ),
      item_ingredients: fakeTable({ data: [], error: null }),
      option_groups: fakeTable({ data: [], error: null }),
    });

    await getItemDetail(client, "r1", "item-classic");

    // The items query must filter by BOTH the item id and the restaurant id;
    // an item belonging to another restaurant must never resolve, no matter
    // how valid its id is (the db-integration test proves the live behavior).
    expect(eqCalls).toContainEqual(["id", "item-classic"]);
    expect(eqCalls).toContainEqual(["restaurant_id", "r1"]);
  });

  it("throws MenuNetworkError on a network-class item query error", async () => {
    const client = fakeClient({
      items: fakeTable({ data: null, error: { message: "fetch failed" } }),
      item_ingredients: fakeTable({ data: [], error: null }),
      option_groups: fakeTable({ data: [], error: null }),
    });

    await expect(getItemDetail(client, "r1", "item-classic")).rejects.toThrow(
      MenuNetworkError
    );
  });
});
