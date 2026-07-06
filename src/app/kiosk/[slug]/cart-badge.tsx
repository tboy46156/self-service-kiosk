"use client";

import { useCartStore } from "@/lib/cart-store";

/** Small always-visible indicator of how many items are currently in the cart. */
export function CartBadge() {
  const itemCount = useCartStore((state) =>
    state.lines.reduce((sum, line) => sum + line.quantity, 0)
  );

  return (
    <div
      data-testid="cart-badge"
      className="rounded-full bg-zinc-900 px-5 py-2 text-lg font-semibold text-white dark:bg-white dark:text-zinc-900"
    >
      Kurv: {itemCount}
    </div>
  );
}
