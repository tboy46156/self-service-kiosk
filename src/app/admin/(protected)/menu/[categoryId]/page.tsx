import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminRestaurant } from "@/lib/admin-restaurant-server";
import { getCategoryAdmin, listItemsAdmin } from "@/lib/admin-menu-data";
import { soldOutButtonLabel, soldOutStatusLabel } from "@/lib/admin-menu";
import { formatPriceOre } from "@/lib/cart";
import { ActionForm } from "../action-form";
import { createItemAction, moveItemAction, toggleItemActiveAction } from "../actions";

// Items within one category (Task 9 brief part 2): name, price (kr,
// stored as øre), the "Udsolgt/På menuen" sold-out toggle, add item, sort
// order via op/ned. Deep editing (name da/en, description, ingredients,
// option groups) lives on the item detail page.
export default async function AdminCategoryItemsPage(
  props: PageProps<"/admin/menu/[categoryId]">
) {
  const { categoryId } = await props.params;
  const { supabase, restaurantId, restaurantName } = await requireAdminRestaurant();

  const category = await getCategoryAdmin(supabase, restaurantId, categoryId);
  if (!category) notFound();

  const items = await listItemsAdmin(supabase, restaurantId, categoryId);

  return (
    <div className="flex flex-1 flex-col gap-8 p-8">
      <div>
        <Link href="/admin/menu" className="text-sm text-zinc-500 hover:underline dark:text-zinc-400">
          ← {restaurantName} · Menukort
        </Link>
        <h1 className="text-2xl font-semibold">{category.nameDa}</h1>
      </div>

      <ul className="flex flex-col gap-3">
        {items.map((item, index) => (
          <li
            key={item.id}
            className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800"
          >
            <div className="flex items-center gap-3">
              <div className="flex flex-col">
                <form action={moveItemAction}>
                  <input type="hidden" name="itemId" value={item.id} />
                  <input type="hidden" name="categoryId" value={categoryId} />
                  <input type="hidden" name="direction" value="up" />
                  <button
                    type="submit"
                    disabled={index === 0}
                    aria-label={`Flyt ${item.nameDa} op`}
                    className="px-2 text-lg disabled:opacity-30"
                  >
                    ▲
                  </button>
                </form>
                <form action={moveItemAction}>
                  <input type="hidden" name="itemId" value={item.id} />
                  <input type="hidden" name="categoryId" value={categoryId} />
                  <input type="hidden" name="direction" value="down" />
                  <button
                    type="submit"
                    disabled={index === items.length - 1}
                    aria-label={`Flyt ${item.nameDa} ned`}
                    className="px-2 text-lg disabled:opacity-30"
                  >
                    ▼
                  </button>
                </form>
              </div>

              <div>
                <Link href={`/admin/menu/${categoryId}/${item.id}`} className="font-semibold hover:underline">
                  {item.nameDa}
                </Link>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{formatPriceOre(item.priceOre)}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  item.active
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200"
                }`}
              >
                {soldOutStatusLabel(item.active)}
              </span>
              <form action={toggleItemActiveAction}>
                <input type="hidden" name="itemId" value={item.id} />
                <input type="hidden" name="categoryId" value={categoryId} />
                <input type="hidden" name="currentlyActive" value={item.active ? "on" : ""} />
                <button
                  type="submit"
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium dark:border-zinc-700"
                >
                  {soldOutButtonLabel(item.active)}
                </button>
              </form>
              <Link
                href={`/admin/menu/${categoryId}/${item.id}`}
                className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium dark:border-zinc-700"
              >
                Rediger
              </Link>
            </div>
          </li>
        ))}

        {items.length === 0 && (
          <li className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
            Ingen varer i denne kategori endnu — opret den første nedenfor.
          </li>
        )}
      </ul>

      <section className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="mb-3 text-lg font-semibold">Tilføj vare</h2>
        <ActionForm
          action={createItemAction}
          hidden={{ categoryId }}
          submitLabel="Opret vare"
          className="flex flex-col gap-3 sm:max-w-md"
        >
          <label className="flex flex-col text-sm">
            Navn (dansk)
            <input
              name="nameDa"
              required
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Navn (engelsk)
            <input
              name="nameEn"
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Beskrivelse (dansk)
            <textarea
              name="descriptionDa"
              rows={2}
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Beskrivelse (engelsk)
            <textarea
              name="descriptionEn"
              rows={2}
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Pris (kr.)
            <input
              name="priceKr"
              placeholder="49,50"
              required
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Sorteringsrækkefølge
            <input
              name="sortOrder"
              defaultValue={items.length + 1}
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Billeder kommer i en senere version.</p>
        </ActionForm>
      </section>
    </div>
  );
}
