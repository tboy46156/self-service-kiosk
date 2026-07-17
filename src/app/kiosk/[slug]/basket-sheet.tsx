"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useBasketSheetStore } from "@/lib/basket-sheet-store";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";
import { BasketView } from "./kurv/basket-view";

type BasketSheetProps = {
  slug: string;
};

/**
 * The basket bottom-sheet overlay — the one flow change in the visual
 * redesign (see docs/DESIGN-BURGER-PALACE.md). Slides up over whatever
 * kiosk screen is currently mounted instead of navigating to a new page.
 * Mounted once from the layout (same "single mount point" pattern as
 * IdleResetController/KioskDeviceGate) so it's reachable from any screen
 * that opens it via useBasketSheetStore.
 *
 * Reuses BasketView (the exact same component the /kurv route renders as a
 * full-page fallback) for the actual line-item content — no duplicated
 * cart-rendering logic. Tapping the scrim, or navigating away, closes it;
 * the "Til betaling" link inside BasketView navigates onward as normal
 * (leaving the sheet mounted-but-closed behind it).
 */
export function BasketSheet({ slug }: BasketSheetProps) {
  const isOpen = useBasketSheetStore((state) => state.isOpen);
  const close = useBasketSheetStore((state) => state.close);
  const locale = useLocaleStore((state) => state.locale);
  const pathname = usePathname();

  // Belt-and-braces: closing on Escape costs nothing and helps anyone
  // testing/using this with a keyboard.
  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, close]);

  // The sheet is mounted once at the layout level (above every screen), so
  // it would otherwise stay open covering whatever screen a Link inside it
  // (e.g. "Til betaling") just navigated to. Close it whenever the route
  // actually changes.
  useEffect(() => {
    close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end" data-testid="basket-sheet">
      <button
        type="button"
        aria-label={t(locale, "basket.close")}
        onClick={close}
        className="animate-basket-scrim-in absolute inset-0 bg-charcoal/60"
      />
      <div className="animate-basket-sheet-in relative flex max-h-[85vh] flex-col overflow-y-auto rounded-t-3xl bg-cream shadow-2xl">
        <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-charcoal/15" />
        <BasketView slug={slug} />
      </div>
    </div>
  );
}
