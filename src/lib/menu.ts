// Menu data-fetch layer for the kiosk UI. Factored out of the page components
// so it's independently testable/mockable (tests/unit/menu.test.ts) with a
// fake Supabase client, and separately exercised against the real local stack
// in tests/db/menu-query.test.ts.
//
// Every read here goes through the given Supabase client (the shared anon
// client from src/lib/supabase/client.ts in real usage) whose RLS policies
// already restrict rows to active restaurants/categories/items — the explicit
// `active` filters/checks below are defense in depth, not the only guard.
import type { SupabaseClient } from "@supabase/supabase-js";
import { readWelcomeText } from "./admin-settings";
import { isNetworkErrorMessage } from "./retry";

/** Thrown by the menu-load functions below (Task 12) when a query fails for
 * a NETWORK-class reason (Supabase unreachable, e.g. Docker hung — see
 * HANDOVER.md's documented landmine), as opposed to a genuine "not found" /
 * RLS-denied case (which continue to resolve to null/[] as before, per the
 * existing "don't leak existence info" contract). Caught by
 * src/app/kiosk/[slug]/menu/error.tsx (Next's error-boundary file
 * convention) to show a friendly Danish/English retry screen instead of a
 * silently-empty menu or a misleading 404.
 */
export class MenuNetworkError extends Error {
  constructor(cause: string) {
    super(`menu_network_error: ${cause}`);
    this.name = "MenuNetworkError";
  }
}

function throwIfNetworkError(error: { message?: string } | null): void {
  if (error?.message && isNetworkErrorMessage(error.message)) {
    throw new MenuNetworkError(error.message);
  }
}

export type Restaurant = {
  id: string;
  slug: string;
  nameDa: string;
  active: boolean;
  /** From `settings.welcome_text` (Task 10's admin settings page) — empty
   * string when unset, never null, so the kiosk start screen can render it
   * unconditionally without extra null-checks. */
  welcomeText: string;
};

export type MenuItemSummary = {
  id: string;
  nameDa: string;
  /** Task 12: undefined when the item has no English name set — components
   * resolve the displayed name via pickLocalized(nameDa, nameEn, locale)
   * (src/lib/i18n.ts), which falls back to nameDa. */
  nameEn?: string;
  priceOre: number;
  imageUrl: string | null;
  sortOrder: number;
};

export type MenuCategory = {
  id: string;
  nameDa: string;
  nameEn?: string;
  sortOrder: number;
  items: MenuItemSummary[];
};

export type ItemIngredient = {
  id: string;
  nameDa: string;
  nameEn?: string;
  defaultIncluded: boolean;
  removable: boolean;
  addableAsExtra: boolean;
  extraPriceOre: number;
};

export type ItemOption = {
  id: string;
  nameDa: string;
  nameEn?: string;
  priceDeltaOre: number;
  isDefault: boolean;
  sortOrder: number;
};

export type ItemOptionGroup = {
  id: string;
  nameDa: string;
  nameEn?: string;
  required: boolean;
  sortOrder: number;
  options: ItemOption[];
};

export type ItemDetail = {
  id: string;
  nameDa: string;
  nameEn?: string;
  descriptionDa: string;
  descriptionEn?: string;
  priceOre: number;
  imageUrl: string | null;
  ingredients: ItemIngredient[];
  optionGroups: ItemOptionGroup[];
};

type LocalizedName = { da?: string; en?: string } | null | undefined;

/** Every `name`/`description` column is jsonb `{"da": "...", "en": "..."}`. */
function pickDa(value: LocalizedName): string {
  return value?.da ?? "";
}

/** Raw English string, or undefined when missing/blank — the fallback to
 * Danish happens at render time via pickLocalized (src/lib/i18n.ts), not
 * here, so that fallback logic stays in one pure, unit-tested place. */
function pickEnRaw(value: LocalizedName): string | undefined {
  const en = value?.en;
  return en && en.trim().length > 0 ? en : undefined;
}

export async function getRestaurantBySlug(
  client: SupabaseClient,
  slug: string
): Promise<Restaurant | null> {
  const { data, error } = await client
    .from("restaurants")
    .select("id, slug, name, active, settings")
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();

  throwIfNetworkError(error);
  if (error || !data) return null;

  return {
    id: data.id,
    slug: data.slug,
    nameDa: data.name,
    active: data.active,
    welcomeText: readWelcomeText(data.settings),
  };
}

export async function getMenuCategories(
  client: SupabaseClient,
  restaurantId: string
): Promise<MenuCategory[]> {
  const [categoriesResult, itemsResult] = await Promise.all([
    client
      .from("categories")
      .select("id, name, sort_order, active")
      .eq("restaurant_id", restaurantId)
      .eq("active", true)
      .order("sort_order"),
    client
      .from("items")
      .select("id, category_id, name, price_ore, image_url, sort_order, active")
      .eq("restaurant_id", restaurantId)
      .eq("active", true)
      .order("sort_order"),
  ]);

  throwIfNetworkError(categoriesResult.error);
  throwIfNetworkError(itemsResult.error);
  if (categoriesResult.error || !categoriesResult.data) return [];

  const items = itemsResult.data ?? [];

  return categoriesResult.data
    .filter((category) => category.active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((category) => ({
      id: category.id,
      nameDa: pickDa(category.name),
      nameEn: pickEnRaw(category.name),
      sortOrder: category.sort_order,
      items: items
        .filter((item) => item.category_id === category.id && item.active)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((item) => ({
          id: item.id,
          nameDa: pickDa(item.name),
          nameEn: pickEnRaw(item.name),
          priceOre: item.price_ore,
          imageUrl: item.image_url,
          sortOrder: item.sort_order,
        })),
    }));
}

export async function getItemDetail(
  client: SupabaseClient,
  restaurantId: string,
  itemId: string
): Promise<ItemDetail | null> {
  // Tenant scoping: filter by restaurant_id as well as item id, so one
  // restaurant's kiosk can never render (or add to cart) another
  // restaurant's item, no matter how valid the item id is. RLS alone does
  // not prevent this — every active restaurant's menu is public-read.
  const { data: item, error: itemError } = await client
    .from("items")
    .select("id, name, description, price_ore, image_url, active")
    .eq("id", itemId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  throwIfNetworkError(itemError);
  if (itemError || !item || !item.active) return null;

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

  // Supabase's untyped query builder can't infer that `ingredients`/`options`
  // are single-object (to-one) vs array (to-many) embeds without a generated
  // Database type, so we assert the actual runtime shape explicitly here.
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

  const ingredients: ItemIngredient[] = ingredientRows
    .filter((row) => row.ingredients)
    .map((row) => ({
      id: row.ingredients!.id,
      nameDa: pickDa(row.ingredients!.name),
      nameEn: pickEnRaw(row.ingredients!.name),
      defaultIncluded: row.default_included,
      removable: row.removable,
      addableAsExtra: row.addable_as_extra,
      extraPriceOre: row.ingredients!.extra_price_ore,
    }));

  const optionGroups: ItemOptionGroup[] = optionGroupRows
    .map((group) => ({
      id: group.id,
      nameDa: pickDa(group.name),
      nameEn: pickEnRaw(group.name),
      required: group.required,
      sortOrder: group.sort_order,
      options: (group.options ?? [])
        .map((option) => ({
          id: option.id,
          nameDa: pickDa(option.name),
          nameEn: pickEnRaw(option.name),
          priceDeltaOre: option.price_delta_ore,
          isDefault: option.is_default,
          sortOrder: option.sort_order,
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder),
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    id: item.id,
    nameDa: pickDa(item.name),
    nameEn: pickEnRaw(item.name),
    descriptionDa: pickDa(item.description),
    descriptionEn: pickEnRaw(item.description),
    priceOre: item.price_ore,
    imageUrl: item.image_url,
    ingredients,
    optionGroups,
  };
}
