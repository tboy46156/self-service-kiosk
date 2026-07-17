"use client";

import Link from "next/link";
import { useCartStore } from "@/lib/cart-store";
import { useBasketSheetStore } from "@/lib/basket-sheet-store";
import { computeLineTotalOre, formatPriceOre } from "@/lib/cart";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";

type KioskCartBarProps = {
  slug: string;
};

/**
 * The persistent bottom bar shown on the menu (and, per the design brief,
 * any other browsing screen) once the basket is non-empty: a cream "Kurv ·
 * count · total" segment that opens the basket bottom-sheet overlay, and a
 * large amber segment that heads straight on toward checkout. This is the
 * ONE flow change in the visual redesign — the basket itself no longer
 * requires a page navigation to review, only to actually check out.
 *
 * Deliberately renders nothing when the cart is empty (matches the design
 * brief: "Bjælken vises først, når der er noget i kurven").
 */
export function KioskCartBar({ slug }: KioskCartBarProps) {
  const lines = useCartStore((state) => state.lines);
  const openBasket = useBasketSheetStore((state) => state.open);
  const locale = useLocaleStore((state) => state.locale);

  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  if (itemCount === 0) return null;

  const totalOre = lines.reduce(
    (sum, line) => sum + computeLineTotalOre(line.unitPriceØre, line.quantity),
    0
  );

  return (
    <div className="sticky bottom-0 z-30 flex gap-3 border-t border-charcoal/10 bg-cream p-3 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
      <button
        type="button"
        onClick={openBasket}
        data-testid="kiosk-cart-bar-basket"
        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 py-4 text-lg font-bold text-charcoal shadow-sm active:scale-[0.98]"
      >
        <span aria-hidden="true">🧺</span>
        {t(locale, "basket.heading")} · {itemCount} · {formatPriceOre(totalOre)}
      </button>
      <Link
        href={`/kiosk/${slug}/betaling`}
        className="flex flex-1 items-center justify-center rounded-2xl bg-brand-amber px-4 py-4 text-lg font-bold text-charcoal shadow-sm active:scale-[0.98]"
      >
        {t(locale, "basket.toCheckout")} →
      </Link>
    </div>
  );
}
