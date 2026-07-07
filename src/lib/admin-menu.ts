// Pure helpers for the admin menu-management UI (Task 9): kr<->øre
// conversion for editable price inputs, sort-order "op/ned" move logic, and
// Zod-based input validation with Danish error messages for every mutation
// the admin menu pages perform. Kept framework/Supabase-free (no client, no
// React) so it's unit-testable in isolation, same convention as
// src/lib/cart.ts / src/lib/checkout.ts.
//
// Display formatting (øre -> "49,00 kr.") is NOT duplicated here — reuse
// formatPriceOre from src/lib/cart.ts per the brief. This module only adds
// what's new: parsing a kr string BACK into øre (an editable <input>'s raw
// text, e.g. "49,50"), and the matching "plain" formatter for prefilling
// that same input (no " kr." suffix).

import { z } from "zod";

// ---------------------------------------------------------------------------
// kr <-> øre
// ---------------------------------------------------------------------------

/**
 * Parses a kroner string (as typed into an editable price input) into an
 * integer øre amount. Accepts a comma or dot decimal separator and 0-2
 * decimal places ("49", "49,5", "49,50", "49.50"). Rejects anything else
 * (empty, negative, more than 2 decimals, non-numeric) by returning null —
 * callers turn that into a Danish validation error.
 */
export function parseKrToOre(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+([.,]\d{1,2})?$/.test(trimmed)) return null;

  const kr = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(kr)) return null;

  return Math.round(kr * 100);
}

/** Formats an øre integer as a plain kr string for prefilling an editable
 * price input, e.g. 4950 -> "49,50". No " kr." suffix (see formatPriceOre
 * in cart.ts for the customer-facing display format). */
export function formatOreAsKrInput(ore: number): string {
  return (ore / 100).toFixed(2).replace(".", ",");
}

// ---------------------------------------------------------------------------
// Sold-out toggle (item `active`)
// ---------------------------------------------------------------------------

/** `active=true` means "på menuen" (on the menu); `active=false` means
 * "udsolgt" (sold out) — a member submits the CURRENT value and the action
 * flips it. Pulled into a pure function since the direction of this flip is
 * exactly the kind of thing that's easy to get backwards by accident. */
export function toggleActiveState(currentlyActive: boolean): boolean {
  return !currentlyActive;
}

export function soldOutStatusLabel(active: boolean): string {
  return active ? "På menuen" : "Udsolgt";
}

export function soldOutButtonLabel(active: boolean): string {
  return active ? "Marker udsolgt" : "Marker på menuen";
}

// ---------------------------------------------------------------------------
// Sort-order "op/ned" move logic
// ---------------------------------------------------------------------------

export type Sortable = { id: string; sortOrder: number };

/**
 * Given a list of sortable rows (a restaurant's categories, or one
 * category's items), returns the two rows whose sort_order should be
 * swapped to move `id` one step up or down — or null if `id` is already at
 * that end of the list (or not found at all). Ties in sortOrder are broken
 * by the given array order (stable sort).
 */
export function computeSortOrderMove(
  items: Sortable[],
  id: string,
  direction: "up" | "down"
): [Sortable, Sortable] | null {
  const sorted = [...items].sort((a, b) => a.sortOrder - b.sortOrder);
  const index = sorted.findIndex((item) => item.id === id);
  if (index === -1) return null;

  const swapIndex = direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= sorted.length) return null;

  const current = sorted[index];
  const neighbor = sorted[swapIndex];

  return [
    { id: current.id, sortOrder: neighbor.sortOrder },
    { id: neighbor.id, sortOrder: current.sortOrder },
  ];
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

const NAME_DA_REQUIRED = "Navn (dansk) skal udfyldes.";
const PRICE_INVALID = "Angiv en gyldig pris (fx 49,50).";
const CATEGORY_REQUIRED = "Vælg en kategori.";
const SORT_ORDER_INVALID = "Sorteringsrækkefølge skal være et heltal, 0 eller derover.";

const uuidSchema = z.string().uuid();
const nameDaSchema = z.string().trim().min(1, NAME_DA_REQUIRED);

/** English name falls back to the Danish name when left blank — every
 * `name` column is `not null` jsonb, and nothing renders the English name
 * yet (kiosk only reads `.da`, per src/lib/menu.ts's pickDa), but a blank
 * `en` key would still be a data-quality trap for Stage 5 i18n. */
function resolveNameEn(nameEn: string, nameDa: string): string {
  const trimmed = nameEn.trim();
  return trimmed.length > 0 ? trimmed : nameDa;
}

function parsePrice(raw: string): ParseResult<number> {
  const ore = parseKrToOre(raw);
  if (ore === null || ore < 0) return { ok: false, error: PRICE_INVALID };
  return { ok: true, value: ore };
}

function parseSortOrder(raw: string): ParseResult<number> {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: SORT_ORDER_INVALID };
  return { ok: true, value: Number(trimmed) };
}

// -- Category -----------------------------------------------------------

export type CategoryInput = { nameDa: string; nameEn: string };

export function parseCategoryInput(input: {
  nameDa: string;
  nameEn: string;
}): ParseResult<CategoryInput> {
  const da = nameDaSchema.safeParse(input.nameDa);
  if (!da.success) return { ok: false, error: NAME_DA_REQUIRED };
  return { ok: true, value: { nameDa: da.data, nameEn: resolveNameEn(input.nameEn, da.data) } };
}

// -- Item -----------------------------------------------------------------

export type ItemInput = {
  categoryId: string;
  nameDa: string;
  nameEn: string;
  descriptionDa: string;
  descriptionEn: string;
  priceOre: number;
  sortOrder: number;
};

export function parseItemInput(input: {
  categoryId: string;
  nameDa: string;
  nameEn: string;
  descriptionDa: string;
  descriptionEn: string;
  priceKr: string;
  sortOrder: string;
}): ParseResult<ItemInput> {
  const categoryId = uuidSchema.safeParse(input.categoryId);
  if (!categoryId.success) return { ok: false, error: CATEGORY_REQUIRED };

  const da = nameDaSchema.safeParse(input.nameDa);
  if (!da.success) return { ok: false, error: NAME_DA_REQUIRED };

  const price = parsePrice(input.priceKr);
  if (!price.ok) return price;

  const sortOrder = parseSortOrder(input.sortOrder);
  if (!sortOrder.ok) return sortOrder;

  return {
    ok: true,
    value: {
      categoryId: categoryId.data,
      nameDa: da.data,
      nameEn: resolveNameEn(input.nameEn, da.data),
      descriptionDa: input.descriptionDa.trim(),
      descriptionEn: input.descriptionEn.trim() || input.descriptionDa.trim(),
      priceOre: price.value,
      sortOrder: sortOrder.value,
    },
  };
}

// -- Ingredient -------------------------------------------------------------

export type IngredientInput = { nameDa: string; nameEn: string; extraPriceOre: number };

export function parseIngredientInput(input: {
  nameDa: string;
  nameEn: string;
  extraPriceKr: string;
}): ParseResult<IngredientInput> {
  const da = nameDaSchema.safeParse(input.nameDa);
  if (!da.success) return { ok: false, error: NAME_DA_REQUIRED };

  const price = parsePrice(input.extraPriceKr);
  if (!price.ok) return price;

  return {
    ok: true,
    value: { nameDa: da.data, nameEn: resolveNameEn(input.nameEn, da.data), extraPriceOre: price.value },
  };
}

// -- item_ingredients link flags --------------------------------------------

export type ItemIngredientFlags = {
  defaultIncluded: boolean;
  removable: boolean;
  addableAsExtra: boolean;
};

/** Checkbox values arrive as "on" (checked) or undefined (unchecked) from
 * native FormData — this is the shared decode for all three flags. */
export function parseCheckbox(raw: string | undefined): boolean {
  return raw === "on" || raw === "true";
}

// -- Option group -------------------------------------------------------

export type OptionGroupInput = { nameDa: string; nameEn: string; required: boolean };

export function parseOptionGroupInput(input: {
  nameDa: string;
  nameEn: string;
  required: string | undefined;
}): ParseResult<OptionGroupInput> {
  const da = nameDaSchema.safeParse(input.nameDa);
  if (!da.success) return { ok: false, error: NAME_DA_REQUIRED };
  return {
    ok: true,
    value: {
      nameDa: da.data,
      nameEn: resolveNameEn(input.nameEn, da.data),
      required: parseCheckbox(input.required),
    },
  };
}

// -- Option ---------------------------------------------------------------

export type OptionInput = {
  nameDa: string;
  nameEn: string;
  priceDeltaOre: number;
  isDefault: boolean;
};

export function parseOptionInput(input: {
  nameDa: string;
  nameEn: string;
  priceDeltaKr: string;
  isDefault: string | undefined;
}): ParseResult<OptionInput> {
  const da = nameDaSchema.safeParse(input.nameDa);
  if (!da.success) return { ok: false, error: NAME_DA_REQUIRED };

  const price = parsePrice(input.priceDeltaKr);
  if (!price.ok) return price;

  return {
    ok: true,
    value: {
      nameDa: da.data,
      nameEn: resolveNameEn(input.nameEn, da.data),
      priceDeltaOre: price.value,
      isDefault: parseCheckbox(input.isDefault),
    },
  };
}
