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
      <div className="flex flex-1 flex-col items-center justify-center gap-8 p-8 text-center">
        <h1 className="text-3xl font-semibold">{t(locale, "basket.empty")}</h1>
        <Link
          href={`/kiosk/${slug}/menu`}
          className="rounded-2xl bg-amber-500 px-10 py-6 text-xl font-semibold text-zinc-950 active:scale-95"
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
    <div className="flex flex-1 flex-col gap-6 p-6">
      <h1 className="text-3xl font-bold">{t(locale, "basket.heading")}</h1>

      <ul className="flex flex-1 flex-col gap-4">
        {lines.map((line) => (
          <li
            key={line.lineId}
            data-testid="basket-line"
            className="flex flex-col gap-3 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800"
          >
            <div className="flex items-start justify-between gap-4">
              <span className="text-lg font-semibold">{line.nameDa}</span>
              <span className="text-lg font-semibold">
                {formatPriceOre(computeLineTotalOre(line.unitPriceØre, line.quantity))}
              </span>
            </div>

            {line.modifierSummaryDa && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {line.modifierSummaryDa}
              </p>
            )}

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Færre"
                  disabled={line.quantity <= 1}
                  onClick={() => updateQuantity(line.lineId, line.quantity - 1)}
                  className="h-10 w-10 rounded-full border border-zinc-300 text-xl disabled:opacity-40 dark:border-zinc-700"
                >
                  −
                </button>
                <span data-testid="line-quantity" className="w-6 text-center">
                  {line.quantity}
                </span>
                <button
                  type="button"
                  aria-label="Flere"
                  onClick={() => updateQuantity(line.lineId, line.quantity + 1)}
                  className="h-10 w-10 rounded-full border border-zinc-300 text-xl dark:border-zinc-700"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={() => removeLine(line.lineId)}
                className="rounded-full border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700"
              >
                {t(locale, "basket.remove")}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex items-center justify-between border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <span className="text-xl font-semibold">{t(locale, "basket.total")}</span>
        <span className="text-2xl font-bold" data-testid="basket-total">
          {formatPriceOre(totalOre)}
        </span>
      </div>

      <div className="flex gap-4">
        <Link
          href={`/kiosk/${slug}/menu`}
          className="flex-1 rounded-2xl border border-zinc-300 px-8 py-6 text-center text-xl font-semibold dark:border-zinc-700"
        >
          {t(locale, "basket.back")}
        </Link>
        <Link
          href={`/kiosk/${slug}/betaling`}
          className="flex-1 rounded-2xl bg-amber-500 px-8 py-6 text-center text-xl font-semibold text-zinc-950 active:scale-95"
        >
          {t(locale, "basket.toCheckout")}
        </Link>
      </div>
    </div>
  );
}
