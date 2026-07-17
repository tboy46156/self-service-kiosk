"use client";

import Link from "next/link";
import { useCartStore } from "@/lib/cart-store";
import { useLocaleStore } from "@/lib/locale-store";
import { useBasketSheetStore } from "@/lib/basket-sheet-store";
import { t } from "@/lib/kiosk-messages";

type CartBadgeProps = {
  slug: string;
};

/**
 * Small always-visible indicator of how many items are currently in the
 * cart, in the menu header. Its href still points at /kiosk/[slug]/kurv
 * (kept for accessibility/no-JS and because tests assert it), but the
 * primary interaction opens the basket bottom-sheet overlay in place —
 * the visual redesign's one flow change — rather than navigating away.
 */
export function CartBadge({ slug }: CartBadgeProps) {
  const itemCount = useCartStore((state) =>
    state.lines.reduce((sum, line) => sum + line.quantity, 0)
  );
  const locale = useLocaleStore((state) => state.locale);
  const openBasket = useBasketSheetStore((state) => state.open);

  return (
    <Link
      href={`/kiosk/${slug}/kurv`}
      data-testid="cart-badge"
      onClick={(event) => {
        event.preventDefault();
        openBasket();
      }}
      className="rounded-full bg-charcoal px-5 py-2 text-lg font-semibold text-cream"
    >
      {t(locale, "basket.heading")}: {itemCount}
    </Link>
  );
}
