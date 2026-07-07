// Admin menu read layer (Task 9): every query the /admin/menu/** pages need,
// factored out for independent testability with a fake Supabase client
// (tests/unit/admin-menu-data.test.ts), same DI'd-client shape as
// src/lib/menu.ts / src/lib/kds-data.ts.
//
// Unlike src/lib/menu.ts (kiosk-facing, active-only), these queries return
// EVERY row for the restaurant — including inactive categories/items — since
// the owner needs to see (and re-activate) what they've turned off. Every
// query is still explicitly scoped by `.eq("restaurant_id", restaurantId)`;
// RLS (the new member-write policies, Task 9 migration) is the actual
// enforcement layer, this is defense in depth, same convention as menu.ts.
import type { SupabaseClient } from "@supabase/supabase-js";

type LocalizedName = { da?: string; en?: string } | null | undefined;

function pickDa(value: LocalizedName): string {
  return value?.da ?? "";
}
function pickEn(value: LocalizedName): string {
  return value?.en ?? "";
}

export type AdminCategory = {
  id: string;
  nameDa: string;
  nameEn: string;
  sortOrder: number;
  active: boolean;
};

export type AdminItemSummary = {
  id: string;
  categoryId: string;
  nameDa: string;
  priceOre: number;
  sortOrder: number;
  active: boolean;
};

export type AdminIngredient = {
  id: string;
  nameDa: string;
  nameEn: string;
  extraPriceOre: number;
};

export type AdminItemIngredientLink = AdminIngredient & {
  defaultIncluded: boolean;
  removable: boolean;
  addableAsExtra: boolean;
};

export type AdminOption = {
  id: string;
  nameDa: string;
  nameEn: string;
  priceDeltaOre: number;
  isDefault: boolean;
  sortOrder: number;
};

export type AdminOptionGroup = {
  id: string;
  nameDa: string;
  nameEn: string;
  required: boolean;
  sortOrder: number;
  options: AdminOption[];
};

export type AdminItemDetail = {
  id: string;
  categoryId: string;
  nameDa: string;
  nameEn: string;
  descriptionDa: string;
  descriptionEn: string;
  priceOre: number;
  sortOrder: number;
  active: boolean;
  ingredients: AdminItemIngredientLink[];
  optionGroups: AdminOptionGroup[];
};

export async function listCategoriesAdmin(
  client: SupabaseClient,
  restaurantId: string
): Promise<AdminCategory[]> {
  const { data, error } = await client
    .from("categories")
    .select("id, name, sort_order, active")
    .eq("restaurant_id", restaurantId)
    .order("sort_order");

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    nameDa: pickDa(row.name),
    nameEn: pickEn(row.name),
    sortOrder: row.sort_order,
    active: row.active,
  }));
}

export async function getCategoryAdmin(
  client: SupabaseClient,
  restaurantId: string,
  categoryId: string
): Promise<AdminCategory | null> {
  const { data, error } = await client
    .from("categories")
    .select("id, name, sort_order, active")
    .eq("id", categoryId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (error || !data) return null;

  return {
    id: data.id,
    nameDa: pickDa(data.name),
    nameEn: pickEn(data.name),
    sortOrder: data.sort_order,
    active: data.active,
  };
}

export async function listItemsAdmin(
  client: SupabaseClient,
  restaurantId: string,
  categoryId: string
): Promise<AdminItemSummary[]> {
  const { data, error } = await client
    .from("items")
    .select("id, category_id, name, price_ore, sort_order, active")
    .eq("restaurant_id", restaurantId)
    .eq("category_id", categoryId)
    .order("sort_order");

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    categoryId: row.category_id,
    nameDa: pickDa(row.name),
    priceOre: row.price_ore,
    sortOrder: row.sort_order,
    active: row.active,
  }));
}

export async function listIngredientsAdmin(
  client: SupabaseClient,
  restaurantId: string
): Promise<AdminIngredient[]> {
  const { data, error } = await client
    .from("ingredients")
    .select("id, name, extra_price_ore")
    .eq("restaurant_id", restaurantId)
    .order("id");

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    nameDa: pickDa(row.name),
    nameEn: pickEn(row.name),
    extraPriceOre: row.extra_price_ore,
  }));
}

export async function getItemDetailAdmin(
  client: SupabaseClient,
  restaurantId: string,
  itemId: string
): Promise<AdminItemDetail | null> {
  const { data: item, error: itemError } = await client
    .from("items")
    .select("id, category_id, name, description, price_ore, sort_order, active")
    .eq("id", itemId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (itemError || !item) return null;

  const [ingredientsResult, optionGroupsResult] = await Promise.all([
    client
      .from("item_ingredients")
      .select(
        "default_included, removable, addable_as_extra, ingredients(id, name, extra_price_ore)"
      )
      .eq("item_id", itemId),
    client
      .from("option_groups")
      .select(
        "id, name, required, sort_order, options(id, name, price_delta_ore, is_default, sort_order)"
      )
      .eq("item_id", itemId),
  ]);

  // Same untyped-embed caveat as src/lib/menu.ts's getItemDetail — the
  // query builder can't infer to-one vs to-many embeds without generated
  // Database types, so the runtime shape is asserted explicitly.
  const ingredientRows = (ingredientsResult.data ?? []) as unknown as {
    default_included: boolean;
    removable: boolean;
    addable_as_extra: boolean;
    ingredients: { id: string; name: LocalizedName; extra_price_ore: number } | null;
  }[];

  const optionGroupRows = (optionGroupsResult.data ?? []) as unknown as {
    id: string;
    name: LocalizedName;
    required: boolean;
    sort_order: number;
    options: {
      id: string;
      name: LocalizedName;
      price_delta_ore: number;
      is_default: boolean;
      sort_order: number;
    }[];
  }[];

  const ingredients: AdminItemIngredientLink[] = ingredientRows
    .filter((row) => row.ingredients)
    .map((row) => ({
      id: row.ingredients!.id,
      nameDa: pickDa(row.ingredients!.name),
      nameEn: pickEn(row.ingredients!.name),
      extraPriceOre: row.ingredients!.extra_price_ore,
      defaultIncluded: row.default_included,
      removable: row.removable,
      addableAsExtra: row.addable_as_extra,
    }));

  const optionGroups: AdminOptionGroup[] = optionGroupRows
    .map((group) => ({
      id: group.id,
      nameDa: pickDa(group.name),
      nameEn: pickEn(group.name),
      required: group.required,
      sortOrder: group.sort_order,
      options: (group.options ?? [])
        .map((option) => ({
          id: option.id,
          nameDa: pickDa(option.name),
          nameEn: pickEn(option.name),
          priceDeltaOre: option.price_delta_ore,
          isDefault: option.is_default,
          sortOrder: option.sort_order,
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder),
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    id: item.id,
    categoryId: item.category_id,
    nameDa: pickDa(item.name),
    nameEn: pickEn(item.name),
    descriptionDa: pickDa(item.description),
    descriptionEn: pickEn(item.description),
    priceOre: item.price_ore,
    sortOrder: item.sort_order,
    active: item.active,
    ingredients,
    optionGroups,
  };
}
