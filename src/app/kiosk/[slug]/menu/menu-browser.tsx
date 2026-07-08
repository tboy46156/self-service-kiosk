"use client";

import { useState } from "react";
import Link from "next/link";
import type { MenuCategory } from "@/lib/menu";
import { formatPriceOre } from "@/lib/cart";
import { pickLocalized } from "@/lib/i18n";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";
import { CartBadge } from "../cart-badge";

type MenuBrowserProps = {
  slug: string;
  categories: MenuCategory[];
};

export function MenuBrowser({ slug, categories }: MenuBrowserProps) {
  const locale = useLocaleStore((state) => state.locale);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    categories[0]?.id ?? null
  );
  const selectedCategory =
    categories.find((category) => category.id === selectedCategoryId) ??
    categories[0];

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
        <h1 className="text-2xl font-semibold">{t(locale, "menu.heading")}</h1>
        <CartBadge slug={slug} />
      </header>
      <div className="flex flex-1">
        <nav
          aria-label={t(locale, "menu.categoriesLabel")}
          className="flex w-1/5 flex-col gap-2 border-r border-zinc-200 p-4 dark:border-zinc-800"
        >
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setSelectedCategoryId(category.id)}
              aria-pressed={category.id === selectedCategory?.id}
              className={`rounded-xl px-4 py-6 text-left text-xl font-medium transition-colors ${
                category.id === selectedCategory?.id
                  ? "bg-amber-500 text-zinc-950"
                  : "bg-zinc-100 text-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              }`}
            >
              {pickLocalized(category.nameDa, category.nameEn, locale)}
            </button>
          ))}
        </nav>
        <section className="grid flex-1 auto-rows-min grid-cols-2 gap-4 p-6 sm:grid-cols-3">
          {(selectedCategory?.items ?? []).map((item) => (
            <Link
              key={item.id}
              href={`/kiosk/${slug}/item/${item.id}`}
              className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-left shadow-sm active:scale-95 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex h-32 items-center justify-center bg-zinc-100 text-3xl text-zinc-400 dark:bg-zinc-800">
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.imageUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span aria-hidden="true">—</span>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <span className="text-lg font-semibold">
                  {pickLocalized(item.nameDa, item.nameEn, locale)}
                </span>
                <span className="text-base text-zinc-600 dark:text-zinc-400">
                  {formatPriceOre(item.priceOre)}
                </span>
              </div>
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
