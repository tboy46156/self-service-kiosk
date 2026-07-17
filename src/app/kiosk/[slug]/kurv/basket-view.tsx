"use client";

import Link from "next/link";
import { useCartStore } from "@/lib/cart-store";
import { computeLineTotalOre, formatPriceOre } from "@/lib/cart";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";

type BasketViewProps = {
  slug: string;
};

export function BasketView({ slug }: BasketViewProps) {
  const lines = useCartStore((state) => state.lines);
  const removeLine = useCartStore((state) => state.removeLine);
  const updateQuantity = useCartStore((state) => state.updateQuantity);
  const locale = useLocaleStore((state) => state.locale);

  if (lines.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-cream p-8 text-center text-charcoal">
        <h1 className="font-display text-3xl uppercase tracking-tight">
          {t(locale, "basket.empty")}
        </h1>
        <Link
          href={`/kiosk/${slug}/menu`}
          className="rounded-2xl bg-brand-amber px-10 py-6 text-xl font-bold text-charcoal active:scale-95"
        >
          {t(locale, "basket.backToMenu")}
        </Link>
      </div>
    );
  }

  const totalOre = lines.reduce(
    (sum, line) => sum + computeLineTotalOre(line.unitPriceØre, line.quantity),
    0
  );

  return (
    <div className="flex flex-1 flex-col gap-6 bg-cream p-6 text-charcoal">
      <h1 className="font-display text-3xl uppercase tracking-tight">
        {t(locale, "basket.heading")}
      </h1>

      <ul className="flex flex-1 flex-col gap-4">
        {lines.map((line) => (
          <li
            key={line.lineId}
            data-testid="basket-line"
            className="flex gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-charcoal/5"
          >
            <div
              aria-hidden="true"
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-amber/50 via-orange-300/30 to-charcoal/10 text-3xl"
            >
              🍔
            </div>

            <div className="flex flex-1 flex-col gap-3">
              <div className="flex items-start justify-between gap-4">
                <span className="text-lg font-bold">{line.nameDa}</span>
                <span className="text-lg font-bold text-brand-amber-dark">
                  {formatPriceOre(computeLineTotalOre(line.unitPriceØre, line.quantity))}
                </span>
              </div>

              {line.modifierSummaryDa && (
                <p className="text-sm text-charcoal/60">{line.modifierSummaryDa}</p>
              )}

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label="Færre"
                    disabled={line.quantity <= 1}
                    onClick={() => updateQuantity(line.lineId, line.quantity - 1)}
                    className="h-10 w-10 rounded-full bg-cream-dim text-xl font-bold disabled:opacity-40"
                  >
                    −
                  </button>
                  <span data-testid="line-quantity" className="w-6 text-center font-semibold">
                    {line.quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Flere"
                    onClick={() => updateQuantity(line.lineId, line.quantity + 1)}
                    className="h-10 w-10 rounded-full bg-cream-dim text-xl font-bold"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => removeLine(line.lineId)}
                  className="rounded-full border-2 border-charcoal/10 px-4 py-2 text-sm font-semibold"
                >
                  {t(locale, "basket.remove")}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between border-t border-charcoal/10 pt-4">
        <span className="text-xl font-semibold">{t(locale, "basket.total")}</span>
        <span className="text-2xl font-black" data-testid="basket-total">
          {formatPriceOre(totalOre)}
        </span>
      </div>

      <div className="flex gap-4">
        <Link
          href={`/kiosk/${slug}/menu`}
          className="flex-1 rounded-2xl bg-white px-8 py-6 text-center text-xl font-bold shadow-sm ring-1 ring-charcoal/10"
        >
          {t(locale, "basket.back")}
        </Link>
        <Link
          href={`/kiosk/${slug}/betaling`}
          className="flex-1 rounded-2xl bg-brand-amber px-8 py-6 text-center text-xl font-bold text-charcoal active:scale-95"
        >
          {t(locale, "basket.toCheckout")}
        </Link>
      </div>
    </div>
  );
}
