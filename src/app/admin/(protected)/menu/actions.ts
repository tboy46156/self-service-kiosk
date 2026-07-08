"use server";

// Every mutation the /admin/menu/** pages perform (Task 9). Server Actions
// per the bundled docs (node_modules/next/dist/docs/01-app/02-guides/
// server-actions.md + .../01-getting-started/07-mutating-data.md): plain
// exported async functions from a "use server" file, invoked either
// directly as a Server Component `<form action={fn}>` (progressive
// enhancement, no client JS needed) for simple id-only mutations, or
// through `useActionState` (see ./action-form.tsx) for the forms that need
// to show a validation error inline.
//
// Security (per server-actions.md's "Security" section — "treat every
// action as an untrasted entry point", "authenticate and authorize inside
// every action", "derive identity from session, don't trust client input
// for ownership"): every action re-derives the caller's restaurant from
// their session + the admin_restaurant_id cookie via requireAdminRestaurant
// (same resolution the (protected) layout already did), NOT from a
// client-supplied restaurant_id. The Supabase client used is the
// cookie-backed AUTHENTICATED client (src/lib/supabase/server.ts) — never
// the service-role client — so every write still passes through the Task 9
// migration's member-write RLS policies. That RLS is the actual enforcement
// boundary (brief part 3): even if requireAdminRestaurant's cookie-derived
// restaurantId were somehow stale, a write to a category/item/etc. the
// caller isn't a member of is rejected at the database, not just here.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminRestaurant } from "@/lib/admin-restaurant-server";
import type { ActionState } from "./action-state";
import {
  parseCategoryInput,
  parseCheckbox,
  parseIngredientInput,
  parseItemInput,
  parseOptionGroupInput,
  parseOptionInput,
  computeSortOrderMove,
  toggleActiveState,
} from "@/lib/admin-menu";
import { getCategoryAdmin, listCategoriesAdmin, listItemsAdmin } from "@/lib/admin-menu-data";

const GENERIC_ERROR_DA = "Der opstod en fejl — prøv igen.";
const DUPLICATE_LINK_ERROR_DA = "Denne ingrediens er allerede tilknyttet varen.";
const CATEGORY_NOT_OURS_ERROR_DA = "Vælg en gyldig kategori.";

/** Every mutation revalidates the kiosk paths that read menu data so
 * customers see changes on next navigation (brief part 4). Route-pattern
 * form per revalidatePath.md's "Revalidating a Page path" example, since
 * both routes have dynamic segments — this invalidates the page file for
 * every restaurant/item, not one specific slug/id (a deliberate, documented
 * over-invalidation: menu changes are rare admin actions, not a hot path,
 * so the blunt/simple form is preferred over threading the exact slug
 * through every action here). */
function revalidateKioskMenuPaths() {
  revalidatePath("/kiosk/[slug]/menu", "page");
  revalidatePath("/kiosk/[slug]/item/[itemId]", "page");
}

function str(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}
function optStr(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function createCategoryAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();

  const parsed = parseCategoryInput({ nameDa: str(formData, "nameDa"), nameEn: str(formData, "nameEn") });
  if (!parsed.ok) return { error: parsed.error };

  const existing = await listCategoriesAdmin(supabase, restaurantId);
  const nextSortOrder = existing.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 1;

  const { error } = await supabase.from("categories").insert({
    restaurant_id: restaurantId,
    name: { da: parsed.value.nameDa, en: parsed.value.nameEn },
    sort_order: nextSortOrder,
  });
  if (error) return { error: GENERIC_ERROR_DA };

  revalidatePath("/admin/menu");
  revalidateKioskMenuPaths();
  return { error: null };
}

export async function renameCategoryAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();
  const categoryId = str(formData, "categoryId");

  const parsed = parseCategoryInput({ nameDa: str(formData, "nameDa"), nameEn: str(formData, "nameEn") });
  if (!parsed.ok) return { error: parsed.error };

  const { error } = await supabase
    .from("categories")
    .update({ name: { da: parsed.value.nameDa, en: parsed.value.nameEn } })
    .eq("id", categoryId)
    .eq("restaurant_id", restaurantId);
  if (error) return { error: GENERIC_ERROR_DA };

  revalidatePath("/admin/menu");
  revalidateKioskMenuPaths();
  return { error: null };
}

export async function toggleCategoryActiveAction(formData: FormData): Promise<void> {
  const { supabase, restaurantId } = await requireAdminRestaurant();
  const categoryId = str(formData, "categoryId");
  const currentlyActive = parseCheckbox(optStr(formData, "currentlyActive"));

  await supabase
    .from("categories")
    .update({ active: toggleActiveState(currentlyActive) })
    .eq("id", categoryId)
    .eq("restaurant_id", restaurantId);

  revalidatePath("/admin/menu");
  revalidateKioskMenuPaths();
}

export async function moveCategoryAction(formData: FormData): Promise<void> {
  const { supabase, restaurantId } = await requireAdminRestaurant();
  const categoryId = str(formData, "categoryId");
  const direction = str(formData, "direction") === "up" ? "up" : "down";

  const categories = await listCategoriesAdmin(supabase, restaurantId);
  const move = computeSortOrderMove(categories, categoryId, direction);
  if (move) {
    await Promise.all(
      move.map((row) =>
        supabase.from("categories").update({ sort_order: row.sortOrder }).eq("id", row.id)
      )
    );
  }

  revalidatePath("/admin/menu");
  revalidateKioskMenuPaths();
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

export async function createItemAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();

  const parsed = parseItemInput({
    categoryId: str(formData, "categoryId"),
    nameDa: str(formData, "nameDa"),
    nameEn: str(formData, "nameEn"),
    descriptionDa: str(formData, "descriptionDa"),
    descriptionEn: str(formData, "descriptionEn"),
    priceKr: str(formData, "priceKr"),
    sortOrder: str(formData, "sortOrder") || "0",
  });
  if (!parsed.ok) return { error: parsed.error };

  // Review I1: the client-supplied categoryId must belong to the caller's
  // OWN restaurant — a foreign category id would silently orphan the item
  // from this restaurant's kiosk. getCategoryAdmin is restaurant-scoped, so
  // a foreign/unknown id resolves to null. The composite FK added by the
  // 20260707191500 migration enforces the same invariant at the database.
  const category = await getCategoryAdmin(supabase, restaurantId, parsed.value.categoryId);
  if (!category) return { error: CATEGORY_NOT_OURS_ERROR_DA };

  const { error } = await supabase.from("items").insert({
    restaurant_id: restaurantId,
    category_id: parsed.value.categoryId,
    name: { da: parsed.value.nameDa, en: parsed.value.nameEn },
    description: { da: parsed.value.descriptionDa, en: parsed.value.descriptionEn },
    price_ore: parsed.value.priceOre,
    sort_order: parsed.value.sortOrder,
  });
  if (error) return { error: GENERIC_ERROR_DA };

  revalidatePath(`/admin/menu/${parsed.value.categoryId}`);
  revalidateKioskMenuPaths();
  return { error: null };
}

export async function updateItemAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();
  const itemId = str(formData, "itemId");
  const previousCategoryId = str(formData, "previousCategoryId");

  const parsed = parseItemInput({
    categoryId: str(formData, "categoryId"),
    nameDa: str(formData, "nameDa"),
    nameEn: str(formData, "nameEn"),
    descriptionDa: str(formData, "descriptionDa"),
    descriptionEn: str(formData, "descriptionEn"),
    priceKr: str(formData, "priceKr"),
    sortOrder: str(formData, "sortOrder") || "0",
  });
  if (!parsed.ok) return { error: parsed.error };

  // Review I1: same ownership check as createItemAction — re-parenting an
  // item into another restaurant's category must be rejected here (and is
  // also blocked at the database by the composite FK).
  const category = await getCategoryAdmin(supabase, restaurantId, parsed.value.categoryId);
  if (!category) return { error: CATEGORY_NOT_OURS_ERROR_DA };

  const { error } = await supabase
    .from("items")
    .update({
      category_id: parsed.value.categoryId,
      name: { da: parsed.value.nameDa, en: parsed.value.nameEn },
      description: { da: parsed.value.descriptionDa, en: parsed.value.descriptionEn },
      price_ore: parsed.value.priceOre,
      sort_order: parsed.value.sortOrder,
    })
    .eq("id", itemId)
    .eq("restaurant_id", restaurantId);
  if (error) return { error: GENERIC_ERROR_DA };

  revalidatePath(`/admin/menu/${previousCategoryId}`);
  if (previousCategoryId !== parsed.value.categoryId) {
    revalidatePath(`/admin/menu/${parsed.value.categoryId}`);
  }
  revalidateKioskMenuPaths();
  redirect(`/admin/menu/${parsed.value.categoryId}/${itemId}`);
}

export async function toggleItemActiveAction(formData: FormData): Promise<void> {
  const { supabase, restaurantId } = await requireAdminRestaurant();
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");
  const currentlyActive = parseCheckbox(optStr(formData, "currentlyActive"));

  await supabase
    .from("items")
    .update({ active: toggleActiveState(currentlyActive) })
    .eq("id", itemId)
    .eq("restaurant_id", restaurantId);

  revalidatePath(`/admin/menu/${categoryId}`);
  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
}

export async function moveItemAction(formData: FormData): Promise<void> {
  const { supabase, restaurantId } = await requireAdminRestaurant();
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");
  const direction = str(formData, "direction") === "up" ? "up" : "down";

  const items = await listItemsAdmin(supabase, restaurantId, categoryId);
  const move = computeSortOrderMove(items, itemId, direction);
  if (move) {
    await Promise.all(
      move.map((row) => supabase.from("items").update({ sort_order: row.sortOrder }).eq("id", row.id))
    );
  }

  revalidatePath(`/admin/menu/${categoryId}`);
  revalidateKioskMenuPaths();
}

// ---------------------------------------------------------------------------
// Ingredients (restaurant-wide pool) + item_ingredients links
// ---------------------------------------------------------------------------

export async function createIngredientAndLinkAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase, restaurantId } = await requireAdminRestaurant();
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");

  const parsed = parseIngredientInput({
    nameDa: str(formData, "nameDa"),
    nameEn: str(formData, "nameEn"),
    extraPriceKr: str(formData, "extraPriceKr") || "0",
  });
  if (!parsed.ok) return { error: parsed.error };

  const { data: ingredient, error: ingredientError } = await supabase
    .from("ingredients")
    .insert({
      restaurant_id: restaurantId,
      name: { da: parsed.value.nameDa, en: parsed.value.nameEn },
      extra_price_ore: parsed.value.extraPriceOre,
    })
    .select("id")
    .single();
  if (ingredientError || !ingredient) return { error: GENERIC_ERROR_DA };

  const { error: linkError } = await supabase.from("item_ingredients").insert({
    item_id: itemId,
    ingredient_id: ingredient.id,
    default_included: parseCheckbox(optStr(formData, "defaultIncluded")),
    removable: parseCheckbox(optStr(formData, "removable")),
    addable_as_extra: parseCheckbox(optStr(formData, "addableAsExtra")),
  });
  if (linkError) return { error: GENERIC_ERROR_DA };

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
  return { error: null };
}

export async function linkIngredientAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase } = await requireAdminRestaurant();
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");
  const ingredientId = str(formData, "ingredientId");

  if (!ingredientId) return { error: "Vælg en ingrediens." };

  const { error } = await supabase.from("item_ingredients").insert({
    item_id: itemId,
    ingredient_id: ingredientId,
    default_included: parseCheckbox(optStr(formData, "defaultIncluded")),
    removable: parseCheckbox(optStr(formData, "removable")),
    addable_as_extra: parseCheckbox(optStr(formData, "addableAsExtra")),
  });
  if (error) {
    return { error: error.code === "23505" ? DUPLICATE_LINK_ERROR_DA : GENERIC_ERROR_DA };
  }

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
  return { error: null };
}

/** Updates both the item-specific link flags (default/removable/extra) AND
 * the ingredient's own extra_price_ore — the brief groups these together
 * ("linked ingredients (default/removable/extra flags + extra price)") even
 * though they live on two different tables (item_ingredients vs.
 * ingredients). Editing the price here is a restaurant-wide change (the
 * ingredient row is shared across every item that links it), same as the
 * schema already implies. Uses ActionState (unlike the other flag-only
 * mutations) because the price field needs Danish validation feedback. */
export async function updateItemIngredientAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase } = await requireAdminRestaurant();
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");
  const ingredientId = str(formData, "ingredientId");

  const parsed = parseIngredientInput({
    nameDa: str(formData, "nameDa"),
    nameEn: str(formData, "nameEn"),
    extraPriceKr: str(formData, "extraPriceKr") || "0",
  });
  if (!parsed.ok) return { error: parsed.error };

  const { error: linkError } = await supabase
    .from("item_ingredients")
    .update({
      default_included: parseCheckbox(optStr(formData, "defaultIncluded")),
      removable: parseCheckbox(optStr(formData, "removable")),
      addable_as_extra: parseCheckbox(optStr(formData, "addableAsExtra")),
    })
    .eq("item_id", itemId)
    .eq("ingredient_id", ingredientId);
  if (linkError) return { error: GENERIC_ERROR_DA };

  const { error: ingredientError } = await supabase
    .from("ingredients")
    .update({
      name: { da: parsed.value.nameDa, en: parsed.value.nameEn },
      extra_price_ore: parsed.value.extraPriceOre,
    })
    .eq("id", ingredientId);
  if (ingredientError) return { error: GENERIC_ERROR_DA };

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
  return { error: null };
}

export async function unlinkIngredientAction(formData: FormData): Promise<void> {
  const { supabase } = await requireAdminRestaurant();
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");
  const ingredientId = str(formData, "ingredientId");

  await supabase.from("item_ingredients").delete().eq("item_id", itemId).eq("ingredient_id", ingredientId);

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
}

// ---------------------------------------------------------------------------
// Option groups + options
// ---------------------------------------------------------------------------

export async function createOptionGroupAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase } = await requireAdminRestaurant();
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");

  const parsed = parseOptionGroupInput({
    nameDa: str(formData, "nameDa"),
    nameEn: str(formData, "nameEn"),
    required: optStr(formData, "required"),
  });
  if (!parsed.ok) return { error: parsed.error };

  const { error } = await supabase.from("option_groups").insert({
    item_id: itemId,
    name: { da: parsed.value.nameDa, en: parsed.value.nameEn },
    required: parsed.value.required,
  });
  if (error) return { error: GENERIC_ERROR_DA };

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
  return { error: null };
}

export async function toggleOptionGroupRequiredAction(formData: FormData): Promise<void> {
  const { supabase } = await requireAdminRestaurant();
  const optionGroupId = str(formData, "optionGroupId");
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");
  const currentlyRequired = parseCheckbox(optStr(formData, "currentlyRequired"));

  await supabase.from("option_groups").update({ required: !currentlyRequired }).eq("id", optionGroupId);

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
}

export async function deleteOptionGroupAction(formData: FormData): Promise<void> {
  const { supabase } = await requireAdminRestaurant();
  const optionGroupId = str(formData, "optionGroupId");
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");

  await supabase.from("option_groups").delete().eq("id", optionGroupId);

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
}

export async function createOptionAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { supabase } = await requireAdminRestaurant();
  const optionGroupId = str(formData, "optionGroupId");
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");

  const parsed = parseOptionInput({
    nameDa: str(formData, "nameDa"),
    nameEn: str(formData, "nameEn"),
    priceDeltaKr: str(formData, "priceDeltaKr") || "0",
    isDefault: optStr(formData, "isDefault"),
  });
  if (!parsed.ok) return { error: parsed.error };

  const { error } = await supabase.from("options").insert({
    option_group_id: optionGroupId,
    name: { da: parsed.value.nameDa, en: parsed.value.nameEn },
    price_delta_ore: parsed.value.priceDeltaOre,
    is_default: parsed.value.isDefault,
  });
  if (error) return { error: GENERIC_ERROR_DA };

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
  return { error: null };
}

export async function deleteOptionAction(formData: FormData): Promise<void> {
  const { supabase } = await requireAdminRestaurant();
  const optionId = str(formData, "optionId");
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");

  await supabase.from("options").delete().eq("id", optionId);

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
}

export async function setDefaultOptionAction(formData: FormData): Promise<void> {
  const { supabase } = await requireAdminRestaurant();
  const optionGroupId = str(formData, "optionGroupId");
  const optionId = str(formData, "optionId");
  const itemId = str(formData, "itemId");
  const categoryId = str(formData, "categoryId");

  // Not transactional across the two calls (supabase-js has no client-side
  // transaction API), but both are cheap, RLS-scoped updates on the same
  // small option_groups row set — acceptable for v1's admin tool (same
  // tradeoff the KDS board already accepts for optimistic, non-atomic UI
  // writes). A partial failure just leaves an inconsistent default, fixed
  // by pressing the button again.
  await supabase.from("options").update({ is_default: false }).eq("option_group_id", optionGroupId);
  await supabase.from("options").update({ is_default: true }).eq("id", optionId);

  revalidatePath(`/admin/menu/${categoryId}/${itemId}`);
  revalidateKioskMenuPaths();
}
