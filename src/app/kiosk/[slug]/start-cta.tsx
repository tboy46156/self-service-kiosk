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
      className="rounded-3xl bg-amber-500 px-16 py-10 text-3xl font-semibold text-zinc-950 transition-transform active:scale-95 sm:text-4xl"
    >
      {t(locale, "start.cta")}
    </Link>
  );
}
