import Link from "next/link";
import { requireAdminRestaurant } from "@/lib/admin-restaurant-server";
import { listCategoriesAdmin } from "@/lib/admin-menu-data";
import { ActionForm } from "./action-form";
import {
  createCategoryAction,
  moveCategoryAction,
  renameCategoryAction,
  toggleCategoryActiveAction,
} from "./actions";

// Categories overview (Task 9 brief part 2): sort order via op/ned buttons,
// add/rename/deactivate. No drag-and-drop dependency, per the brief.
export default async function AdminMenuPage() {
  const { supabase, restaurantId, restaurantName } = await requireAdminRestaurant();
  const categories = await listCategoriesAdmin(supabase, restaurantId);

  return (
    <div className="flex flex-1 flex-col gap-8 p-8">
      <div className="flex items-center justify-between">
        <div>
          <Link href="/admin" className="text-sm text-zinc-500 hover:underline dark:text-zinc-400">
            ← {restaurantName}
          </Link>
          <h1 className="text-2xl font-semibold">Menukort</h1>
        </div>
      </div>

      <ul className="flex flex-col gap-3">
        {categories.map((category, index) => (
          <li
            key={category.id}
            className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800"
          >
            <div className="flex items-center gap-3">
              <div className="flex flex-col">
                <form action={moveCategoryAction}>
                  <input type="hidden" name="categoryId" value={category.id} />
                  <input type="hidden" name="direction" value="up" />
                  <button
                    type="submit"
                    disabled={index === 0}
                    aria-label={`Flyt ${category.nameDa} op`}
                    className="px-2 text-lg disabled:opacity-30"
                  >
                    ▲
                  </button>
                </form>
                <form action={moveCategoryAction}>
                  <input type="hidden" name="categoryId" value={category.id} />
                  <input type="hidden" name="direction" value="down" />
                  <button
                    type="submit"
                    disabled={index === categories.length - 1}
                    aria-label={`Flyt ${category.nameDa} ned`}
                    className="px-2 text-lg disabled:opacity-30"
                  >
                    ▼
                  </button>
                </form>
              </div>

              <div>
                <Link href={`/admin/menu/${category.id}`} className="font-semibold hover:underline">
                  {category.nameDa}
                </Link>
                <span
                  className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${
                    category.active
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"
                      : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                  }`}
                >
                  {category.active ? "Aktiv" : "Deaktiveret"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <ActionForm
                action={renameCategoryAction}
                hidden={{ categoryId: category.id }}
                submitLabel="Gem navn"
                className="flex flex-wrap items-end gap-2"
              >
                <label className="flex flex-col text-xs">
                  Navn (dansk)
                  <input
                    name="nameDa"
                    defaultValue={category.nameDa}
                    required
                    className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </label>
                <label className="flex flex-col text-xs">
                  Navn (engelsk)
                  <input
                    name="nameEn"
                    defaultValue={category.nameEn}
                    className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </label>
              </ActionForm>

              <form action={toggleCategoryActiveAction}>
                <input type="hidden" name="categoryId" value={category.id} />
                <input type="hidden" name="currentlyActive" value={category.active ? "on" : ""} />
                <button
                  type="submit"
                  className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium dark:border-zinc-700"
                >
                  {category.active ? "Deaktiver" : "Aktiver"}
                </button>
              </form>
            </div>
          </li>
        ))}

        {categories.length === 0 && (
          <li className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
            Ingen kategorier endnu — opret den første nedenfor.
          </li>
        )}
      </ul>

      <section className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="mb-3 text-lg font-semibold">Tilføj kategori</h2>
        <ActionForm action={createCategoryAction} submitLabel="Opret kategori" className="flex flex-wrap items-end gap-3">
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
        </ActionForm>
      </section>
    </div>
  );
}
