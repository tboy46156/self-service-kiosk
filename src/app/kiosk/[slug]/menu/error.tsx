"use client";

import { useEffect } from "react";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";

// Task 12: Next.js error-boundary file convention (app/**/error.tsx — a
// Client Component receiving {error, reset}) for the menu segment
// specifically, per the brief ("network-failure handling on menu load...
// retry button"). getMenuCategories/getRestaurantBySlug (src/lib/menu.ts)
// throw MenuNetworkError for a network-class query failure instead of
// silently returning null/[] — this boundary catches that (and any other
// unexpected render-time throw on this route) and shows a friendly
// Danish/English message with a retry button that re-renders the segment
// (`reset()`), matching how the rest of the kiosk keeps a locale from the
// locale store rather than a URL segment.
export default function MenuError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const locale = useLocaleStore((state) => state.locale);

  useEffect(() => {
    // Menu-load failures are expected/recoverable (network blip) — log for
    // local debugging without treating this as an unhandled crash.
    console.error("Menu load failed:", error);
  }, [error]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 bg-cream p-8 text-center text-charcoal">
      <p className="text-xl font-semibold text-charcoal/70">
        {t(locale, "menu.loadError")}
      </p>
      <button
        type="button"
        onClick={reset}
        className="rounded-2xl bg-brand-amber px-10 py-6 text-xl font-bold text-charcoal active:scale-95"
      >
        {t(locale, "menu.retry")}
      </button>
    </div>
  );
}
