import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getRestaurantBySlug } from "@/lib/menu";
import { KdsBoard } from "./kds-board";

export default async function KdsPage(props: PageProps<"/kds/[slug]">) {
  const { slug } = await props.params;
  const restaurant = await getRestaurantBySlug(supabase, slug);

  if (!restaurant) notFound();

  return <KdsBoard restaurantId={restaurant.id} restaurantName={restaurant.nameDa} />;
}
