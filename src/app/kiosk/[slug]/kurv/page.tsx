import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getRestaurantBySlug } from "@/lib/menu";
import { BasketView } from "./basket-view";

export default async function BasketPage(props: PageProps<"/kiosk/[slug]/kurv">) {
  const { slug } = await props.params;
  const restaurant = await getRestaurantBySlug(supabase, slug);

  if (!restaurant) notFound();

  return <BasketView slug={slug} />;
}
