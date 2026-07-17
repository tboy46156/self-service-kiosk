"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ItemDetail } from "@/lib/menu";
import {
  computeLineTotalOre,
  computeUnitPriceOre,
  createCartLine,
  formatPriceOre,
} from "@/lib/cart";
import { useCartStore } from "@/lib/cart-store";
import { pickLocalized } from "@/lib/i18n";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";

type ItemDetailViewProps = {
  slug: string;
  item: ItemDetail;
};

function initialOptionSelection(item: ItemDetail): Record<string, string | null> {
  return Object.fromEntries(
    item.optionGroups.map((group) => {
      const defaultOption = group.options.find((option) => option.isDefault);
      if (defaultOption) return [group.id, defaultOption.id];
      // Required groups can never be empty — the create_order RPC rejects
      // orders missing a required option group — so fall back to the first
      // option if the seed data ever omits an explicit default. Optional
      // groups are allowed to start with nothing selected.
      return [group.id, group.required ? (group.options[0]?.id ?? null) : null];
    })
  );
}

export function ItemDetailView({ slug, item }: ItemDetailViewProps) {
  const router = useRouter();
  const addLine = useCartStore((state) => state.addLine);
  const locale = useLocaleStore((state) => state.locale);

  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const [extraIds, setExtraIds] = useState<Set<string>>(new Set());
  const [selectedOptionByGroup, setSelectedOptionByGroup] = useState<
    Record<string, string | null>
  >(() => initialOptionSelection(item));
  const [quantity, setQuantity] = useState(1);

  const defaultIngredients = item.ingredients.filter((i) => i.defaultIncluded);
  const extraIngredients = item.ingredients.filter((i) => i.addableAsExtra);

  const selectedExtras = extraIngredients.filter((i) => extraIds.has(i.id));
  const selectedOptions = item.optionGroups
    .map((group) => {
      const optionId = selectedOptionByGroup[group.id];
      if (!optionId) return null;
      return group.options.find((option) => option.id === optionId) ?? null;
    })
    .filter((option): option is NonNullable<typeof option> => option !== null);

  // A cheap, pure calculation over the current selection — no need to
  // memoize it by hand; the React Compiler handles that automatically (and
  // flags manual useMemo here as unpreservable, since selectedExtras/
  // selectedOptions are freshly derived every render).
  const unitPriceØre = computeUnitPriceOre({
    basePriceOre: item.priceOre,
    extraPricesOre: selectedExtras.map((e) => e.extraPriceOre),
    optionPriceDeltasOre: selectedOptions.map((o) => o.priceDeltaOre),
  });
  const lineTotalOre = computeLineTotalOre(unitPriceØre, quantity);

  function toggleRemove(ingredientId: string) {
    setRemovedIds((prev) => {
      const next = new Set(prev);
      if (next.has(ingredientId)) next.delete(ingredientId);
      else next.add(ingredientId);
      return next;
    });
  }

  function toggleExtra(ingredientId: string) {
    setExtraIds((prev) => {
      const next = new Set(prev);
      if (next.has(ingredientId)) next.delete(ingredientId);
      else next.add(ingredientId);
      return next;
    });
  }

  function selectOption(groupId: string, optionId: string | null) {
    setSelectedOptionByGroup((prev) => ({ ...prev, [groupId]: optionId }));
  }

  function handleAddToCart() {
    const removed = defaultIngredients.filter(
      (i) => i.removable && removedIds.has(i.id)
    );

    const line = createCartLine({
      itemId: item.id,
      nameDa: item.nameDa,
      quantity,
      basePriceOre: item.priceOre,
      removed: removed.map((i) => ({ id: i.id, nameDa: i.nameDa })),
      extras: selectedExtras.map((i) => ({
        id: i.id,
        nameDa: i.nameDa,
        extraPriceOre: i.extraPriceOre,
      })),
      options: selectedOptions.map((o) => ({
        id: o.id,
        nameDa: o.nameDa,
        priceDeltaOre: o.priceDeltaOre,
      })),
    });

    addLine(line);
    router.push(`/kiosk/${slug}/menu`);
  }

  return (
    <div className="flex flex-1 flex-col bg-cream text-charcoal">
      <div className="flex h-56 items-center justify-center bg-gradient-to-br from-brand-amber/50 via-orange-300/30 to-charcoal/10 text-8xl sm:h-72">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <span aria-hidden="true">🍔</span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-6 p-6 pb-40">
        <h1 className="font-display text-3xl uppercase tracking-tight sm:text-4xl">
          {pickLocalized(item.nameDa, item.nameEn, locale)}
        </h1>
        {item.descriptionDa && (
          <p className="text-lg text-charcoal/70">
            {pickLocalized(item.descriptionDa, item.descriptionEn, locale)}
          </p>
        )}
        <p className="text-2xl font-bold text-brand-amber-dark">
          {formatPriceOre(item.priceOre)}
        </p>

        {defaultIngredients.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-semibold">
              {t(locale, "item.ingredientsHeading")}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {defaultIngredients.map((ingredient) => (
                <li
                  key={ingredient.id}
                  className={`flex items-center gap-2 rounded-full border-2 px-4 py-2 text-base font-semibold ${
                    removedIds.has(ingredient.id)
                      ? "border-charcoal/15 bg-white text-charcoal/40"
                      : "border-brand-amber/60 bg-white text-charcoal"
                  }`}
                >
                  <span className={removedIds.has(ingredient.id) ? "line-through" : ""}>
                    {pickLocalized(ingredient.nameDa, ingredient.nameEn, locale)}
                  </span>
                  {ingredient.removable && (
                    <button
                      type="button"
                      onClick={() => toggleRemove(ingredient.id)}
                      aria-pressed={removedIds.has(ingredient.id)}
                      className="rounded-full bg-charcoal/5 px-3 py-1 text-sm font-semibold active:scale-95"
                    >
                      {removedIds.has(ingredient.id)
                        ? t(locale, "item.removeAgain")
                        : t(locale, "item.remove")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {extraIngredients.length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-semibold">
              {t(locale, "item.extrasHeading")}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {extraIngredients.map((ingredient) => (
                <li key={ingredient.id}>
                  <label
                    className={`flex cursor-pointer items-center gap-2 rounded-full border-2 px-5 py-2 text-base font-semibold transition-colors ${
                      extraIds.has(ingredient.id)
                        ? "border-brand-amber bg-brand-amber text-charcoal"
                        : "border-charcoal/10 bg-white text-charcoal"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={extraIds.has(ingredient.id)}
                      onChange={() => toggleExtra(ingredient.id)}
                    />
                    {pickLocalized(ingredient.nameDa, ingredient.nameEn, locale)}
                    <span className="text-sm font-normal">
                      + {formatPriceOre(ingredient.extraPriceOre)}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        )}

        {item.optionGroups.map((group) => (
          <fieldset key={group.id}>
            <legend className="mb-3 text-xl font-semibold">
              {pickLocalized(group.nameDa, group.nameEn, locale)}
            </legend>
            <div className="flex flex-wrap gap-2">
              {!group.required && (
                <label
                  className={`flex cursor-pointer items-center gap-2 rounded-full border-2 px-5 py-2 text-base font-semibold transition-colors ${
                    !selectedOptionByGroup[group.id]
                      ? "border-brand-amber bg-brand-amber text-charcoal"
                      : "border-charcoal/10 bg-white text-charcoal"
                  }`}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`option-group-${group.id}`}
                    checked={!selectedOptionByGroup[group.id]}
                    onChange={() => selectOption(group.id, null)}
                  />
                  {t(locale, "item.none")}
                </label>
              )}
              {group.options.map((option) => (
                <label
                  key={option.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-full border-2 px-5 py-2 text-base font-semibold transition-colors ${
                    selectedOptionByGroup[group.id] === option.id
                      ? "border-brand-amber bg-brand-amber text-charcoal"
                      : "border-charcoal/10 bg-white text-charcoal"
                  }`}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`option-group-${group.id}`}
                    checked={selectedOptionByGroup[group.id] === option.id}
                    onChange={() => selectOption(group.id, option.id)}
                  />
                  {pickLocalized(option.nameDa, option.nameEn, locale)}
                  {option.priceDeltaOre > 0 &&
                    ` (+ ${formatPriceOre(option.priceDeltaOre)})`}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      {/* Sticky bottom action bar: quantity stepper, running line total, and
          the big amber add-to-cart CTA — always reachable without scrolling
          (design brief item 4). */}
      <div className="sticky bottom-0 z-30 flex items-center gap-4 border-t border-charcoal/10 bg-cream p-4 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label={t(locale, "item.fewer")}
            className="h-12 w-12 rounded-full bg-white text-2xl font-bold shadow-sm active:scale-95"
          >
            −
          </button>
          <span className="w-6 text-center text-xl font-bold" data-testid="quantity">
            {quantity}
          </span>
          <button
            type="button"
            onClick={() => setQuantity((q) => q + 1)}
            aria-label={t(locale, "item.more")}
            className="h-12 w-12 rounded-full bg-white text-2xl font-bold shadow-sm active:scale-95"
          >
            +
          </button>
        </div>

        <button
          type="button"
          onClick={handleAddToCart}
          className="flex flex-1 items-center justify-center gap-3 rounded-2xl bg-brand-amber px-6 py-5 text-xl font-bold text-charcoal uppercase active:scale-[0.98]"
        >
          {t(locale, "item.addToCart")}
          <span data-testid="line-total" aria-hidden="true">
            {formatPriceOre(lineTotalOre)}
          </span>
        </button>
      </div>
    </div>
  );
}
