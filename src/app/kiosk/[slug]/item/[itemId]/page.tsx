import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getItemDetail } from "@/lib/menu";
import { ItemDetailView } from "./item-detail-view";

export default async function ItemDetailPage(
  props: PageProps<"/kiosk/[slug]/item/[itemId]">
) {
  const { slug, itemId } = await props.params;
  const item = await getItemDetail(supabase, itemId);

  if (!item) notFound();

  return <ItemDetailView slug={slug} item={item} />;
}
