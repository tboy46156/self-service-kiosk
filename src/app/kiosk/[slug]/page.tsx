import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getRestaurantBySlug } from "@/lib/menu";

export default async function KioskStartPage(
  props: PageProps<"/kiosk/[slug]">
) {
  const { slug } = await props.params;
  const restaurant = await getRestaurantBySlug(supabase, slug);

  if (!restaurant) notFound();

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-16 bg-zinc-950 p-8 text-center text-white">
      <div className="flex flex-col items-center gap-4">
        <h1 className="text-5xl font-bold sm:text-6xl">{restaurant.nameDa}</h1>
        {restaurant.welcomeText && (
          <p className="max-w-xl text-lg text-zinc-300 sm:text-xl">{restaurant.welcomeText}</p>
        )}
      </div>
      <Link
        href={`/kiosk/${slug}/vaelg`}
        className="rounded-3xl bg-amber-500 px-16 py-10 text-3xl font-semibold text-zinc-950 transition-transform active:scale-95 sm:text-4xl"
      >
        Tryk for at bestille
      </Link>
    </div>
  );
}
