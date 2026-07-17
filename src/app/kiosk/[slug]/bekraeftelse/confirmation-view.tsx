"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/lib/cart-store";
import { formatPriceOre } from "@/lib/cart";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";

type ConfirmationViewProps = {
  slug: string;
  orderNumber: number | null;
  totalOre: number | null;
  orderType: "dine_in" | "takeaway" | null;
};

/**
 * Renders whatever the create_order RPC actually returned (order_number,
 * total_ore) — never client-side math — passed down from the Server
 * Component page via searchParams. Idle-reset for this screen uses the
 * shorter IDLE_RESET_CONFIRMATION_MS timeout (see IdleResetController); "Ny
 * bestilling" does the same clear+navigate a bit earlier.
 */
export function ConfirmationView({
  slug,
  orderNumber,
  totalOre,
  orderType,
}: ConfirmationViewProps) {
  const router = useRouter();
  const clear = useCartStore((state) => state.clear);
  const locale = useLocaleStore((state) => state.locale);

  useEffect(() => {
    // Defends against someone landing here directly (bookmark, back button,
    // idle-reset race) without a real order behind them.
    if (orderNumber === null) {
      router.replace(`/kiosk/${slug}`);
    }
  }, [orderNumber, router, slug]);

  if (orderNumber === null) {
    return null;
  }

  function newOrder() {
    clear();
    router.push(`/kiosk/${slug}`);
  }

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-8 overflow-hidden bg-charcoal p-8 text-center text-cream">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(245,158,11,0.35),_transparent_65%)]"
      />

      <div className="relative z-10 flex flex-col items-center gap-8">
        <span aria-hidden="true" className="text-6xl">
          🎉
        </span>
        <p className="font-display text-4xl uppercase tracking-tight sm:text-5xl">
          {t(locale, "confirmation.thanks")}
        </p>
        {orderType && (
          <p className="text-xl font-semibold text-cream-dim">
            {orderType === "dine_in" ? t(locale, "orderType.dineIn") : t(locale, "orderType.takeaway")}
          </p>
        )}
        <p
          data-testid="order-number"
          className="font-display text-9xl leading-none tracking-tight text-brand-amber tabular-nums sm:text-[10rem]"
        >
          {orderNumber}
        </p>
        {totalOre !== null && (
          <p className="text-2xl font-bold">{formatPriceOre(totalOre)}</p>
        )}
        <button
          type="button"
          onClick={newOrder}
          className="rounded-full bg-brand-amber px-16 py-10 text-2xl font-bold text-charcoal uppercase active:scale-95"
        >
          {t(locale, "confirmation.newOrder")}
        </button>
      </div>
    </div>
  );
}
