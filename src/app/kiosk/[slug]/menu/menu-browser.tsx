"use client";

import { useState } from "react";
import Link from "next/link";
import type { MenuCategory } from "@/lib/menu";
import { formatPriceOre } from "@/lib/cart";
import { pickLocalized } from "@/lib/i18n";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";
import { CartBadge } from "../cart-badge";
import { KioskCartBar } from "../kiosk-cart-bar";

type MenuBrowserProps = {
  slug: string;
  categories: MenuCategory[];
};

/** Best-effort inline icon for a category rail entry, keyed off the Danish
 * name (the seed data / admin-authored menu content isn't otherwise typed
 * with a category "kind"). Falls back to a generic plate. Purely decorative
 * — always rendered aria-hidden so it never changes the button's accessible
 * name that tests query by category text. */
function categoryIcon(nameDa: string): string {
  const key = nameDa.toLowerCase();
  if (key.includes("burger")) return "🍔";
  if (key.includes("side") || key.includes("pomme") || key.includes("fries")) return "🍟";
  if (key.includes("drik") || key.includes("drink")) return "🥤";
  if (key.includes("dessert") || key.includes("is")) return "🍨";
  if (key.includes("salat")) return "🥗";
  return "🍽️";
}

/** Warm-gradient placeholder mark shown on item cards until real photos are
 * added in admin (design decision: no external image assets in v1). */
function itemPlaceholder(nameDa: string): string {
  const key = nameDa.toLowerCase();
  if (key.includes("cola") || key.includes("fanta") || key.includes("vand") || key.includes("drik")) return "🥤";
  if (key.includes("pomme") || key.includes("fries") || key.includes("ring")) return "🍟";
  if (key.includes("burger") || key.includes("cheese")) return "🍔";
  return "🍽️";
}

export function MenuBrowser({ slug, categories }: MenuBrowserProps) {
  const locale = useLocaleStore((state) => state.locale);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    categories[0]?.id ?? null
  );
  const selectedCategory =
    categories.find((category) => category.id === selectedCategoryId) ??
    categories[0];

  return (
    <div className="flex flex-1 flex-col bg-cream text-charcoal">
      <header className="flex items-center justify-between border-b border-charcoal/10 bg-cream px-6 py-4">
        <h1 className="font-display text-2xl uppercase tracking-tight">
          {t(locale, "menu.heading")}
        </h1>
        <CartBadge slug={slug} />
      </header>
      <div className="flex flex-1">
        <nav
          aria-label={t(locale, "menu.categoriesLabel")}
          className="flex w-1/5 min-w-[96px] flex-col gap-2 border-r border-charcoal/10 bg-cream-dim p-3"
        >
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setSelectedCategoryId(category.id)}
              aria-pressed={category.id === selectedCategory?.id}
              className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-5 text-center text-base font-semibold transition-colors sm:flex-row sm:justify-start sm:gap-3 sm:px-4 sm:text-xl ${
                category.id === selectedCategory?.id
                  ? "bg-brand-amber text-charcoal shadow-md"
                  : "bg-white text-charcoal/70"
              }`}
            >
              <span aria-hidden="true" className="text-2xl sm:text-2xl">
                {categoryIcon(category.nameDa)}
              </span>
              <span>{pickLocalized(category.nameDa, category.nameEn, locale)}</span>
            </button>
          ))}
        </nav>
        <section className="grid flex-1 auto-rows-min grid-cols-2 gap-4 p-6 sm:grid-cols-3">
          {(selectedCategory?.items ?? []).map((item) => (
            <Link
              key={item.id}
              href={`/kiosk/${slug}/item/${item.id}`}
              className="flex flex-col overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-charcoal/5 transition-transform active:scale-95"
            >
              <div className="flex h-32 items-center justify-center bg-gradient-to-br from-brand-amber/40 via-orange-300/30 to-charcoal/10 text-5xl">
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.imageUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span aria-hidden="true">{itemPlaceholder(item.nameDa)}</span>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-1 p-4">
                <span className="text-lg font-bold">
                  {pickLocalized(item.nameDa, item.nameEn, locale)}
                </span>
                <span className="text-base font-semibold text-brand-amber-dark">
                  {formatPriceOre(item.priceOre)}
                </span>
              </div>
            </Link>
          ))}
        </section>
      </div>
      <KioskCartBar slug={slug} />
    </div>
  );
}
