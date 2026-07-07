import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminRestaurant } from "@/lib/admin-restaurant-server";
import { getItemDetailAdmin, listCategoriesAdmin, listIngredientsAdmin } from "@/lib/admin-menu-data";
import { formatOreAsKrInput, soldOutButtonLabel } from "@/lib/admin-menu";
import { formatPriceOre } from "@/lib/cart";
import { ActionForm } from "../../action-form";
import {
  createIngredientAndLinkAction,
  createOptionAction,
  createOptionGroupAction,
  deleteOptionAction,
  deleteOptionGroupAction,
  linkIngredientAction,
  setDefaultOptionAction,
  toggleItemActiveAction,
  toggleOptionGroupRequiredAction,
  unlinkIngredientAction,
  updateItemAction,
  updateItemIngredientAction,
} from "../../actions";

// Item detail editing (Task 9 brief part 2/3): name da/en, description,
// price, category, sort order, the sold-out toggle, linked ingredients
// (default/removable/extra flags + extra price) and option groups/options
// (single-select, required flag, price deltas in kr). No image upload —
// coordinator decision, Stage 5 — the Danish hint is shown where an image
// would sit.
export default async function AdminItemDetailPage(
  props: PageProps<"/admin/menu/[categoryId]/[itemId]">
) {
  const { categoryId, itemId } = await props.params;
  const { supabase, restaurantId, restaurantName } = await requireAdminRestaurant();

  const item = await getItemDetailAdmin(supabase, restaurantId, itemId);
  if (!item || item.categoryId !== categoryId) notFound();

  const [categories, allIngredients] = await Promise.all([
    listCategoriesAdmin(supabase, restaurantId),
    listIngredientsAdmin(supabase, restaurantId),
  ]);

  const linkedIngredientIds = new Set(item.ingredients.map((i) => i.id));
  const availableIngredients = allIngredients.filter((i) => !linkedIngredientIds.has(i.id));

  const hiddenIds = { itemId, categoryId };

  return (
    <div className="flex flex-1 flex-col gap-8 p-8">
      <div className="flex items-center justify-between">
        <div>
          <Link href={`/admin/menu/${categoryId}`} className="text-sm text-zinc-500 hover:underline dark:text-zinc-400">
            ← {restaurantName} · Menukort
          </Link>
          <h1 className="text-2xl font-semibold">{item.nameDa}</h1>
        </div>
        <form action={toggleItemActiveAction}>
          <input type="hidden" name="itemId" value={itemId} />
          <input type="hidden" name="categoryId" value={categoryId} />
          <input type="hidden" name="currentlyActive" value={item.active ? "on" : ""} />
          <button
            type="submit"
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              item.active
                ? "bg-amber-500 text-zinc-950"
                : "bg-emerald-500 text-zinc-950"
            }`}
          >
            {soldOutButtonLabel(item.active)}
          </button>
        </form>
      </div>

      <section className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="mb-3 text-lg font-semibold">Rediger vare</h2>
        <ActionForm
          action={updateItemAction}
          hidden={{ itemId, previousCategoryId: categoryId }}
          submitLabel="Gem ændringer"
          className="flex flex-col gap-3 sm:max-w-md"
        >
          <label className="flex flex-col text-sm">
            Kategori
            <select
              name="categoryId"
              defaultValue={categoryId}
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nameDa}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-sm">
            Navn (dansk)
            <input
              name="nameDa"
              defaultValue={item.nameDa}
              required
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Navn (engelsk)
            <input
              name="nameEn"
              defaultValue={item.nameEn}
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Beskrivelse (dansk)
            <textarea
              name="descriptionDa"
              defaultValue={item.descriptionDa}
              rows={2}
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Beskrivelse (engelsk)
            <textarea
              name="descriptionEn"
              defaultValue={item.descriptionEn}
              rows={2}
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Pris (kr.)
            <input
              name="priceKr"
              defaultValue={formatOreAsKrInput(item.priceOre)}
              required
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-sm">
            Sorteringsrækkefølge
            <input
              name="sortOrder"
              defaultValue={item.sortOrder}
              className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Billeder kommer i en senere version.</p>
        </ActionForm>
      </section>

      <section className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="mb-3 text-lg font-semibold">Ingredienser</h2>

        <ul className="mb-4 flex flex-col gap-3">
          {item.ingredients.map((ingredient) => (
            <li key={ingredient.id} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
              <ActionForm
                action={updateItemIngredientAction}
                hidden={{ itemId, categoryId, ingredientId: ingredient.id }}
                submitLabel="Gem"
                className="flex flex-wrap items-end gap-3"
              >
                <label className="flex flex-col text-xs">
                  Navn (dansk)
                  <input
                    name="nameDa"
                    defaultValue={ingredient.nameDa}
                    required
                    className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </label>
                <label className="flex flex-col text-xs">
                  Navn (engelsk)
                  <input
                    name="nameEn"
                    defaultValue={ingredient.nameEn}
                    className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </label>
                <label className="flex flex-col text-xs">
                  Ekstra pris (kr.)
                  <input
                    name="extraPriceKr"
                    defaultValue={formatOreAsKrInput(ingredient.extraPriceOre)}
                    className="w-24 rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </label>
                <label className="flex items-center gap-1 text-xs">
                  <input type="checkbox" name="defaultIncluded" defaultChecked={ingredient.defaultIncluded} />
                  Standard inkluderet
                </label>
                <label className="flex items-center gap-1 text-xs">
                  <input type="checkbox" name="removable" defaultChecked={ingredient.removable} />
                  Kan fjernes
                </label>
                <label className="flex items-center gap-1 text-xs">
                  <input type="checkbox" name="addableAsExtra" defaultChecked={ingredient.addableAsExtra} />
                  Kan tilføjes som ekstra
                </label>
              </ActionForm>
              <form action={unlinkIngredientAction} className="mt-2">
                <input type="hidden" name="itemId" value={itemId} />
                <input type="hidden" name="categoryId" value={categoryId} />
                <input type="hidden" name="ingredientId" value={ingredient.id} />
                <button type="submit" className="text-xs text-red-600 hover:underline dark:text-red-400">
                  Fjern fra vare
                </button>
              </form>
            </li>
          ))}
          {item.ingredients.length === 0 && (
            <li className="text-sm text-zinc-500 dark:text-zinc-400">Ingen ingredienser tilknyttet endnu.</li>
          )}
        </ul>

        {availableIngredients.length > 0 && (
          <ActionForm
            action={linkIngredientAction}
            hidden={hiddenIds}
            submitLabel="Tilføj eksisterende ingrediens"
            className="mb-4 flex flex-wrap items-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800"
          >
            <label className="flex flex-col text-xs">
              Ingrediens
              <select
                name="ingredientId"
                className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
              >
                {availableIngredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.nameDa}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" name="defaultIncluded" defaultChecked />
              Standard inkluderet
            </label>
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" name="removable" defaultChecked />
              Kan fjernes
            </label>
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" name="addableAsExtra" />
              Kan tilføjes som ekstra
            </label>
          </ActionForm>
        )}

        <ActionForm
          action={createIngredientAndLinkAction}
          hidden={hiddenIds}
          submitLabel="Opret ny ingrediens"
          className="flex flex-wrap items-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800"
        >
          <label className="flex flex-col text-xs">
            Navn (dansk)
            <input
              name="nameDa"
              required
              className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-xs">
            Navn (engelsk)
            <input
              name="nameEn"
              className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-xs">
            Ekstra pris (kr.)
            <input
              name="extraPriceKr"
              placeholder="0,00"
              className="w-24 rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex items-center gap-1 text-xs">
            <input type="checkbox" name="defaultIncluded" defaultChecked />
            Standard inkluderet
          </label>
          <label className="flex items-center gap-1 text-xs">
            <input type="checkbox" name="removable" defaultChecked />
            Kan fjernes
          </label>
          <label className="flex items-center gap-1 text-xs">
            <input type="checkbox" name="addableAsExtra" />
            Kan tilføjes som ekstra
          </label>
        </ActionForm>
      </section>

      <section className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <h2 className="mb-3 text-lg font-semibold">Tilvalgsgrupper</h2>

        <ul className="mb-4 flex flex-col gap-4">
          {item.optionGroups.map((group) => (
            <li key={group.id} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{group.nameDa}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      group.required
                        ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                        : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    {group.required ? "Påkrævet" : "Valgfri"}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <form action={toggleOptionGroupRequiredAction}>
                    <input type="hidden" name="optionGroupId" value={group.id} />
                    <input type="hidden" name="itemId" value={itemId} />
                    <input type="hidden" name="categoryId" value={categoryId} />
                    <input type="hidden" name="currentlyRequired" value={group.required ? "on" : ""} />
                    <button type="submit" className="text-xs hover:underline">
                      {group.required ? "Gør valgfri" : "Gør påkrævet"}
                    </button>
                  </form>
                  <form action={deleteOptionGroupAction}>
                    <input type="hidden" name="optionGroupId" value={group.id} />
                    <input type="hidden" name="itemId" value={itemId} />
                    <input type="hidden" name="categoryId" value={categoryId} />
                    <button type="submit" className="text-xs text-red-600 hover:underline dark:text-red-400">
                      Slet gruppe
                    </button>
                  </form>
                </div>
              </div>

              <ul className="flex flex-col gap-2">
                {group.options.map((option) => (
                  <li key={option.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      {option.nameDa}
                      {option.priceDeltaOre > 0 && ` (+ ${formatPriceOre(option.priceDeltaOre)})`}
                      {option.isDefault && (
                        <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">(standard)</span>
                      )}
                    </span>
                    <span className="flex items-center gap-3">
                      {!option.isDefault && (
                        <form action={setDefaultOptionAction}>
                          <input type="hidden" name="optionGroupId" value={group.id} />
                          <input type="hidden" name="optionId" value={option.id} />
                          <input type="hidden" name="itemId" value={itemId} />
                          <input type="hidden" name="categoryId" value={categoryId} />
                          <button type="submit" className="text-xs hover:underline">
                            Sæt som standard
                          </button>
                        </form>
                      )}
                      <form action={deleteOptionAction}>
                        <input type="hidden" name="optionId" value={option.id} />
                        <input type="hidden" name="itemId" value={itemId} />
                        <input type="hidden" name="categoryId" value={categoryId} />
                        <button type="submit" className="text-xs text-red-600 hover:underline dark:text-red-400">
                          Slet
                        </button>
                      </form>
                    </span>
                  </li>
                ))}
              </ul>

              <ActionForm
                action={createOptionAction}
                hidden={{ optionGroupId: group.id, itemId, categoryId }}
                submitLabel="Tilføj tilvalg"
                className="mt-3 flex flex-wrap items-end gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800"
              >
                <label className="flex flex-col text-xs">
                  Navn (dansk)
                  <input
                    name="nameDa"
                    required
                    className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </label>
                <label className="flex flex-col text-xs">
                  Navn (engelsk)
                  <input
                    name="nameEn"
                    className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </label>
                <label className="flex flex-col text-xs">
                  Pristillæg (kr.)
                  <input
                    name="priceDeltaKr"
                    placeholder="0,00"
                    className="w-24 rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
                  />
                </label>
                <label className="flex items-center gap-1 text-xs">
                  <input type="checkbox" name="isDefault" />
                  Standard
                </label>
              </ActionForm>
            </li>
          ))}
          {item.optionGroups.length === 0 && (
            <li className="text-sm text-zinc-500 dark:text-zinc-400">Ingen tilvalgsgrupper endnu.</li>
          )}
        </ul>

        <ActionForm
          action={createOptionGroupAction}
          hidden={hiddenIds}
          submitLabel="Opret tilvalgsgruppe"
          className="flex flex-wrap items-end gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800"
        >
          <label className="flex flex-col text-xs">
            Navn (dansk)
            <input
              name="nameDa"
              required
              className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex flex-col text-xs">
            Navn (engelsk)
            <input
              name="nameEn"
              className="rounded-lg border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          <label className="flex items-center gap-1 text-xs">
            <input type="checkbox" name="required" defaultChecked />
            Påkrævet (kunden skal vælge én)
          </label>
        </ActionForm>
      </section>
    </div>
  );
}
