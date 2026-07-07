import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getRestaurantBySlug } from "@/lib/menu";
import { CheckoutView } from "./checkout-view";

export default async function CheckoutPage(
  props: PageProps<"/kiosk/[slug]/betaling">
) {
  const { slug } = await props.params;
  const restaurant = await getRestaurantBySlug(supabase, slug);

  if (!restaurant) notFound();

  return <CheckoutView slug={slug} restaurantId={restaurant.id} />;
}
