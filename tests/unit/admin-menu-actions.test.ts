import { beforeEach, describe, expect, it, vi } from "vitest";

// Task 9 review I1: createItemAction/updateItemAction must verify the
// client-supplied categoryId belongs to the caller's OWN restaurant before
// writing (server-action layer of the two-layer fix; the composite FK
// migration is the database layer, tested in tests/db/admin-menu-rls.test.ts).
// Next.js server-only modules are mocked so the actions run under vitest.

const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => revalidatePath(...args),
}));

const redirect = vi.fn();
vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => redirect(...args),
}));

const insert = vi.fn();
const update = vi.fn();
const getCategoryAdmin = vi.fn();

vi.mock("@/lib/admin-restaurant-server", () => ({
  requireAdminRestaurant: async () => ({
    supabase: fakeSupabase,
    restaurantId: "restaurant-a",
    restaurantName: "Demo Burger",
  }),
}));

vi.mock("@/lib/admin-menu-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/admin-menu-data")>();
  return {
    ...actual,
    getCategoryAdmin: (...args: unknown[]) => getCategoryAdmin(...args),
    listCategoriesAdmin: async () => [],
    listItemsAdmin: async () => [],
  };
});

// Minimal thenable chain: covers both `.insert(row)` (awaited directly) and
// `.update(row).eq(...).eq(...)` (awaited after filters).
function chainResult() {
  const chain: Record<string, unknown> = {
    eq: () => chain,
    then: (resolve: (value: { error: null }) => unknown) =>
      Promise.resolve({ error: null }).then(resolve),
  };
  return chain;
}

const fakeSupabase = {
  from: (table: string) => ({
    insert: (row: unknown) => {
      insert(table, row);
      return chainResult();
    },
    update: (row: unknown) => {
      update(table, row);
      return chainResult();
    },
  }),
};

import { createItemAction, updateItemAction } from "@/app/admin/(protected)/menu/actions";

function itemFormData(overrides: Record<string, string> = {}): FormData {
  const formData = new FormData();
  const values: Record<string, string> = {
    categoryId: "11111111-1111-4111-8111-111111111111",
    nameDa: "Testret",
    nameEn: "",
    descriptionDa: "",
    descriptionEn: "",
    priceKr: "49,50",
    sortOrder: "0",
    itemId: "22222222-2222-4222-8222-222222222222",
    previousCategoryId: "11111111-1111-4111-8111-111111111111",
    ...overrides,
  };
  for (const [key, value] of Object.entries(values)) formData.set(key, value);
  return formData;
}

beforeEach(() => {
  insert.mockClear();
  update.mockClear();
  redirect.mockClear();
  revalidatePath.mockClear();
  getCategoryAdmin.mockReset();
});

describe("createItemAction (review I1)", () => {
  it("rejects a category that does not belong to the caller's restaurant, without writing", async () => {
    getCategoryAdmin.mockResolvedValue(null); // restaurant-scoped lookup finds nothing

    const state = await createItemAction({ error: null }, itemFormData());

    expect(state.error).toMatch(/kategori/i); // Danish validation message
    expect(insert).not.toHaveBeenCalled();
  });

  it("still creates the item when the category belongs to the caller's restaurant", async () => {
    getCategoryAdmin.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      nameDa: "Burgere",
      nameEn: "Burgers",
      sortOrder: 1,
      active: true,
    });

    const state = await createItemAction({ error: null }, itemFormData());

    expect(state.error).toBeNull();
    expect(insert).toHaveBeenCalledTimes(1);
    // The ownership check must query with the caller's restaurant id.
    expect(getCategoryAdmin).toHaveBeenCalledWith(
      fakeSupabase,
      "restaurant-a",
      "11111111-1111-4111-8111-111111111111"
    );
  });
});

describe("updateItemAction (review I1)", () => {
  it("rejects re-parenting into a category outside the caller's restaurant, without writing", async () => {
    getCategoryAdmin.mockResolvedValue(null);

    const state = await updateItemAction({ error: null }, itemFormData());

    expect(state.error).toMatch(/kategori/i);
    expect(update).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("still updates the item when the category belongs to the caller's restaurant", async () => {
    getCategoryAdmin.mockResolvedValue({
      id: "11111111-1111-4111-8111-111111111111",
      nameDa: "Burgere",
      nameEn: "Burgers",
      sortOrder: 1,
      active: true,
    });

    await updateItemAction({ error: null }, itemFormData());

    expect(update).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalled();
  });
});
