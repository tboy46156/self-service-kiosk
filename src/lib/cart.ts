// Cart state contract shared with Task 6 (basket/checkout). Kept dependency-free
// (no React/zustand) so the pricing/summary logic here is trivially unit-testable;
// `src/lib/cart-store.ts` wires this into the client-side store the kiosk UI uses.
//
// All prices here are advisory/display-only. `create_order` (Task 4) recomputes
// every price server-side from scratch — nothing the client computes is trusted.

export type CartLine = {
  lineId: string; // uuid, client-generated
  itemId: string;
  nameDa: string; // display only
  unitPriceØre: number; // display only — server recomputes at checkout
  quantity: number;
  removedIngredientIds: string[];
  extraIngredientIds: string[];
  optionIds: string[];
  modifierSummaryDa: string; // e.g. "uden løg · ekstra ost · stor"
};

export type Cart = {
  orderType: "dine_in" | "takeaway" | null;
  lines: CartLine[];
};

const KR_FORMATTER = new Intl.NumberFormat("da-DK", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats an øre integer as a da-DK kroner string, e.g. 4900 -> "49,00 kr." */
export function formatPriceOre(priceOre: number): string {
  return `${KR_FORMATTER.format(priceOre / 100)} kr.`;
}

/**
 * The effective per-unit price of a customized line: base item price plus
 * every selected paid extra ingredient and option delta. Multiplying this by
 * quantity gives the line total (see computeLineTotalOre).
 */
export function computeUnitPriceOre(params: {
  basePriceOre: number;
  extraPricesOre?: number[];
  optionPriceDeltasOre?: number[];
}): number {
  const extras = params.extraPricesOre?.reduce((sum, n) => sum + n, 0) ?? 0;
  const options =
    params.optionPriceDeltasOre?.reduce((sum, n) => sum + n, 0) ?? 0;
  return params.basePriceOre + extras + options;
}

export function computeLineTotalOre(
  unitPriceOre: number,
  quantity: number
): number {
  return unitPriceOre * quantity;
}

/** Builds the Danish "uden X · ekstra Y · Z" summary shown on a cart line. */
export function buildModifierSummaryDa(parts: {
  removedNames?: string[];
  extraNames?: string[];
  optionNames?: string[];
}): string {
  const segments = [
    ...(parts.removedNames ?? []).map((name) => `uden ${name}`),
    ...(parts.extraNames ?? []).map((name) => `ekstra ${name}`),
    ...(parts.optionNames ?? []),
  ];
  return segments.join(" · ");
}

export function createCartLine(input: {
  itemId: string;
  nameDa: string;
  quantity: number;
  basePriceOre: number;
  removed: { id: string; nameDa: string }[];
  extras: { id: string; nameDa: string; extraPriceOre: number }[];
  options: { id: string; nameDa: string; priceDeltaOre: number }[];
}): CartLine {
  const unitPriceØre = computeUnitPriceOre({
    basePriceOre: input.basePriceOre,
    extraPricesOre: input.extras.map((e) => e.extraPriceOre),
    optionPriceDeltasOre: input.options.map((o) => o.priceDeltaOre),
  });

  return {
    lineId: crypto.randomUUID(),
    itemId: input.itemId,
    nameDa: input.nameDa,
    unitPriceØre,
    quantity: input.quantity,
    removedIngredientIds: input.removed.map((r) => r.id),
    extraIngredientIds: input.extras.map((e) => e.id),
    optionIds: input.options.map((o) => o.id),
    modifierSummaryDa: buildModifierSummaryDa({
      removedNames: input.removed.map((r) => r.nameDa),
      extraNames: input.extras.map((e) => e.nameDa),
      optionNames: input.options.map((o) => o.nameDa),
    }),
  };
}
