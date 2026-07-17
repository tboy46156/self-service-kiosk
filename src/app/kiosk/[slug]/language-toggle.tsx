"use client";

import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";
import type { Locale } from "@/lib/i18n";

/**
 * Flag/label language switcher, rendered ONLY on the kiosk start screen
 * (brief: "Danish default, English toggle on kiosk start screen"). Changing
 * it updates the shared locale store (src/lib/locale-store.ts), which every
 * downstream kiosk screen reads from — no page reload/navigation needed.
 */
export function LanguageToggle() {
  const locale = useLocaleStore((state) => state.locale);
  const setLocale = useLocaleStore((state) => state.setLocale);

  function button(value: Locale, flag: string) {
    const active = locale === value;
    return (
      <button
        type="button"
        onClick={() => setLocale(value)}
        aria-pressed={active}
        className={`rounded-full px-5 py-2 text-lg font-semibold transition-colors ${
          active
            ? "bg-brand-amber text-charcoal"
            : "bg-white/10 text-cream-dim"
        }`}
      >
        {flag} {t(value, `start.langToggle.${value}` as const)}
      </button>
    );
  }

  return (
    <div className="flex gap-3" data-testid="language-toggle">
      {button("da", "🇩🇰")}
      {button("en", "🇬🇧")}
    </div>
  );
}
