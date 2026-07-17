"use client";

import { useRouter } from "next/navigation";
import { useCartStore } from "@/lib/cart-store";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";
import type { Cart } from "@/lib/cart";

type OrderTypeChoiceProps = {
  slug: string;
};

export function OrderTypeChoice({ slug }: OrderTypeChoiceProps) {
  const router = useRouter();
  const setOrderType = useCartStore((state) => state.setOrderType);
  const locale = useLocaleStore((state) => state.locale);

  function choose(orderType: NonNullable<Cart["orderType"]>) {
    setOrderType(orderType);
    router.push(`/kiosk/${slug}/menu`);
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-14 bg-cream p-8 text-center text-charcoal">
      <h2 className="font-display text-4xl uppercase tracking-tight sm:text-5xl">
        {t(locale, "choice.heading")}
      </h2>
      <div className="flex w-full max-w-3xl flex-col gap-6 sm:flex-row">
        <button
          type="button"
          onClick={() => choose("dine_in")}
          className="flex flex-1 flex-col items-center gap-4 rounded-3xl bg-charcoal px-10 py-16 text-white shadow-lg transition-transform active:scale-95"
        >
          <span aria-hidden="true" className="text-6xl">
            🍽️
          </span>
          <span className="text-2xl font-bold uppercase tracking-wide sm:text-3xl">
            {t(locale, "choice.dineIn")}
          </span>
        </button>
        <button
          type="button"
          onClick={() => choose("takeaway")}
          className="flex flex-1 flex-col items-center gap-4 rounded-3xl bg-brand-amber px-10 py-16 text-charcoal shadow-lg transition-transform active:scale-95"
        >
          <span aria-hidden="true" className="text-6xl">
            🥡
          </span>
          <span className="text-2xl font-bold uppercase tracking-wide sm:text-3xl">
            {t(locale, "choice.takeaway")}
          </span>
        </button>
      </div>
    </div>
  );
}
