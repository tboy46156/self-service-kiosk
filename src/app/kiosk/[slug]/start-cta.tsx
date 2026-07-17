"use client";

import Link from "next/link";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";

/** The kiosk start screen's main call-to-action, localized (Task 12). Split
 * out of the (Server Component) page so only this needs to be a Client
 * Component to read the locale store. */
export function StartCta({ slug }: { slug: string }) {
  const locale = useLocaleStore((state) => state.locale);

  return (
    <Link
      href={`/kiosk/${slug}/vaelg`}
      className="rounded-full bg-brand-amber px-20 py-10 text-3xl font-bold text-charcoal uppercase tracking-wide shadow-[0_8px_0_0_var(--brand-amber-dark)] transition-transform active:translate-y-1 active:shadow-[0_2px_0_0_var(--brand-amber-dark)] sm:text-4xl"
    >
      {t(locale, "start.cta")}
    </Link>
  );
}
