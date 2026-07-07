"use client";

import Link from "next/link";
import { useCartStore } from "@/lib/cart-store";

type CartBadgeProps = {
  slug: string;
};

/**
 * Small always-visible indicator of how many items are currently in the
 * cart. Doubles as the kiosk's only entry point to the basket screen
 * (Task 6) — tapping it navigates to /kiosk/[slug]/kurv.
 */
export function CartBadge({ slug }: CartBadgeProps) {
  const itemCount = useCartStore((state) =>
    state.lines.reduce((sum, line) => sum + line.quantity, 0)
  );

  return (
    <Link
      href={`/kiosk/${slug}/kurv`}
      data-testid="cart-badge"
      className="rounded-full bg-zinc-900 px-5 py-2 text-lg font-semibold text-white dark:bg-white dark:text-zinc-900"
    >
      Kurv: {itemCount}
    </Link>
  );
}
