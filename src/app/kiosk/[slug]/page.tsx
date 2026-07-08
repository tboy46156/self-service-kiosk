import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getRestaurantBySlug } from "@/lib/menu";
import { LanguageToggle } from "./language-toggle";
import { StartCta } from "./start-cta";

export default async function KioskStartPage(
  props: PageProps<"/kiosk/[slug]">
) {
  const { slug } = await props.params;
  const restaurant = await getRestaurantBySlug(supabase, slug);

  if (!restaurant) notFound();

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-16 bg-zinc-950 p-8 text-center text-white">
      <div className="absolute top-6 right-6">
        <LanguageToggle />
      </div>
      <div className="flex flex-col items-center gap-4">
        <h1 className="text-5xl font-bold sm:text-6xl">{restaurant.nameDa}</h1>
        {restaurant.welcomeText && (
          <p className="max-w-xl text-lg text-zinc-300 sm:text-xl">{restaurant.welcomeText}</p>
        )}
      </div>
      <StartCta slug={slug} />
    </div>
  );
}
