import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getRestaurantBySlug } from "@/lib/menu";
import { OrderTypeChoice } from "./order-type-choice";

export default async function ChooseOrderTypePage(
  props: PageProps<"/kiosk/[slug]/vaelg">
) {
  const { slug } = await props.params;
  const restaurant = await getRestaurantBySlug(supabase, slug);

  if (!restaurant) notFound();

  return <OrderTypeChoice slug={slug} />;
}
