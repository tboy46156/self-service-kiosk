import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getMenuCategories, getRestaurantBySlug } from "@/lib/menu";
import { MenuBrowser } from "./menu-browser";

export default async function MenuPage(props: PageProps<"/kiosk/[slug]/menu">) {
  const { slug } = await props.params;
  const restaurant = await getRestaurantBySlug(supabase, slug);

  if (!restaurant) notFound();

  const categories = await getMenuCategories(supabase, restaurant.id);

  return <MenuBrowser slug={slug} categories={categories} />;
}
