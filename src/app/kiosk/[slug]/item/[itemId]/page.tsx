import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getItemDetail, getRestaurantBySlug } from "@/lib/menu";
import { ItemDetailView } from "./item-detail-view";

export default async function ItemDetailPage(
  props: PageProps<"/kiosk/[slug]/item/[itemId]">
) {
  const { slug, itemId } = await props.params;

  // Resolve the restaurant from the slug (like every other kiosk route) so
  // the item lookup is scoped to it — a valid item id under the wrong
  // restaurant's slug must 404, not render another tenant's item.
  const restaurant = await getRestaurantBySlug(supabase, slug);
  if (!restaurant) notFound();

  const item = await getItemDetail(supabase, restaurant.id, itemId);
  if (!item) notFound();

  return <ItemDetailView slug={slug} item={item} />;
}
