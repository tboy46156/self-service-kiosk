import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getCategoryAdmin,
  getItemDetailAdmin,
  listCategoriesAdmin,
  listIngredientsAdmin,
  listItemsAdmin,
} from "@/lib/admin-menu-data";

/** Same minimal fake query-builder chain as tests/unit/menu.test.ts. */
function fakeTable(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: () => chain,
    eq: () => chain,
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

describe("listCategoriesAdmin", () => {
  it("maps every category row (including inactive), sorted by sort_order", async () => {
    const client = fakeClient({
      categories: fakeTable({
        data: [
          { id: "c1", name: { da: "Burgere", en: "Burgers" }, sort_order: 1, active: true },
          { id: "c2", name: { da: "Sider", en: "Sides" }, sort_order: 2, active: false },
        ],
        error: null,
      }),
    });

    const categories = await listCategoriesAdmin(client, "r1");

    expect(categories).toEqual([
      { id: "c1", nameDa: "Burgere", nameEn: "Burgers", sortOrder: 1, active: true },
      { id: "c2", nameDa: "Sider", nameEn: "Sides", sortOrder: 2, active: false },
    ]);
  });

  it("returns an empty array on error", async () => {
    const client = fakeClient({
      categories: fakeTable({ data: null, error: { message: "boom" } }),
    });
    expect(await listCategoriesAdmin(client, "r1")).toEqual([]);
  });
});

describe("getCategoryAdmin", () => {
  it("maps a single category row", async () => {
    const client = fakeClient({
      categories: fakeTable({
        data: { id: "c1", name: { da: "Burgere", en: "Burgers" }, sort_order: 1, active: true },
        error: null,
      }),
    });
    expect(await getCategoryAdmin(client, "r1", "c1")).toEqual({
      id: "c1",
      nameDa: "Burgere",
      nameEn: "Burgers",
      sortOrder: 1,
      active: true,
    });
  });

  it("returns null when not found", async () => {
    const client = fakeClient({ categories: fakeTable({ data: null, error: null }) });
    expect(await getCategoryAdmin(client, "r1", "missing")).toBeNull();
  });
});

describe("listItemsAdmin", () => {
  it("maps every item row for the category, including inactive (sold-out) ones", async () => {
    const client = fakeClient({
      items: fakeTable({
        data: [
          {
            id: "i1",
            category_id: "c1",
            name: { da: "Classic Burger" },
            price_ore: 6900,
            sort_order: 1,
            active: true,
          },
          {
            id: "i2",
            category_id: "c1",
            name: { da: "Trøffel Burger" },
            price_ore: 8900,
            sort_order: 2,
            active: false,
          },
        ],
        error: null,
      }),
    });

    const items = await listItemsAdmin(client, "r1", "c1");

    expect(items).toEqual([
      { id: "i1", categoryId: "c1", nameDa: "Classic Burger", priceOre: 6900, sortOrder: 1, active: true },
      { id: "i2", categoryId: "c1", nameDa: "Trøffel Burger", priceOre: 8900, sortOrder: 2, active: false },
    ]);
  });
});

describe("listIngredientsAdmin", () => {
  it("maps the restaurant's ingredient pool", async () => {
    const client = fakeClient({
      ingredients: fakeTable({
        data: [{ id: "ing1", name: { da: "Bacon", en: "Bacon" }, extra_price_ore: 800 }],
        error: null,
      }),
    });
    expect(await listIngredientsAdmin(client, "r1")).toEqual([
      { id: "ing1", nameDa: "Bacon", nameEn: "Bacon", extraPriceOre: 800 },
    ]);
  });
});

describe("getItemDetailAdmin", () => {
  it("assembles item + linked ingredients + option groups/options for editing", async () => {
    const client = fakeClient({
      items: fakeTable({
        data: {
          id: "i1",
          category_id: "c1",
          name: { da: "Classic Burger", en: "Classic Burger" },
          description: { da: "Lækker.", en: "Tasty." },
          price_ore: 6900,
          sort_order: 1,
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
            ingredients: { id: "ing1", name: { da: "Salat", en: "Lettuce" }, extra_price_ore: 0 },
          },
          {
            default_included: false,
            removable: false,
            addable_as_extra: true,
            ingredients: { id: "ing2", name: { da: "Bacon", en: "Bacon" }, extra_price_ore: 800 },
          },
        ],
        error: null,
      }),
      option_groups: fakeTable({
        data: [
          {
            id: "g1",
            name: { da: "Sauce", en: "Sauce" },
            required: true,
            sort_order: 1,
            options: [
              {
                id: "o2",
                name: { da: "BBQ", en: "BBQ" },
                price_delta_ore: 0,
                is_default: false,
                sort_order: 2,
              },
              {
                id: "o1",
                name: { da: "Dressing", en: "Dressing" },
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

    const detail = await getItemDetailAdmin(client, "r1", "i1");

    expect(detail).toEqual({
      id: "i1",
      categoryId: "c1",
      nameDa: "Classic Burger",
      nameEn: "Classic Burger",
      descriptionDa: "Lækker.",
      descriptionEn: "Tasty.",
      priceOre: 6900,
      sortOrder: 1,
      active: true,
      ingredients: [
        {
          id: "ing1",
          nameDa: "Salat",
          nameEn: "Lettuce",
          extraPriceOre: 0,
          defaultIncluded: true,
          removable: true,
          addableAsExtra: false,
        },
        {
          id: "ing2",
          nameDa: "Bacon",
          nameEn: "Bacon",
          extraPriceOre: 800,
          defaultIncluded: false,
          removable: false,
          addableAsExtra: true,
        },
      ],
      optionGroups: [
        {
          id: "g1",
          nameDa: "Sauce",
          nameEn: "Sauce",
          required: true,
          sortOrder: 1,
          options: [
            { id: "o1", nameDa: "Dressing", nameEn: "Dressing", priceDeltaOre: 0, isDefault: true, sortOrder: 1 },
            { id: "o2", nameDa: "BBQ", nameEn: "BBQ", priceDeltaOre: 0, isDefault: false, sortOrder: 2 },
          ],
        },
      ],
    });
  });

  it("returns null when the item doesn't belong to this restaurant", async () => {
    const client = fakeClient({
      items: fakeTable({ data: null, error: null }),
      item_ingredients: fakeTable({ data: [], error: null }),
      option_groups: fakeTable({ data: [], error: null }),
    });
    expect(await getItemDetailAdmin(client, "r1", "missing")).toBeNull();
  });
});
