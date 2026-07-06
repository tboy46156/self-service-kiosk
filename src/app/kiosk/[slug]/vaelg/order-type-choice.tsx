"use client";

import { useRouter } from "next/navigation";
import { useCartStore } from "@/lib/cart-store";
import type { Cart } from "@/lib/cart";

type OrderTypeChoiceProps = {
  slug: string;
};

export function OrderTypeChoice({ slug }: OrderTypeChoiceProps) {
  const router = useRouter();
  const setOrderType = useCartStore((state) => state.setOrderType);

  function choose(orderType: NonNullable<Cart["orderType"]>) {
    setOrderType(orderType);
    router.push(`/kiosk/${slug}/menu`);
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-12 p-8 text-center">
      <h2 className="text-3xl font-semibold sm:text-4xl">
        Hvordan vil du spise?
      </h2>
      <div className="flex flex-col gap-6 sm:flex-row">
        <button
          type="button"
          onClick={() => choose("dine_in")}
          className="rounded-3xl bg-zinc-900 px-16 py-12 text-2xl font-semibold text-white transition-transform active:scale-95 dark:bg-white dark:text-zinc-900"
        >
          Spis her
        </button>
        <button
          type="button"
          onClick={() => choose("takeaway")}
          className="rounded-3xl bg-amber-500 px-16 py-12 text-2xl font-semibold text-zinc-950 transition-transform active:scale-95"
        >
          Tag med
        </button>
      </div>
    </div>
  );
}
