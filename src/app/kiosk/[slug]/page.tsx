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
    <div className="relative flex flex-1 flex-col overflow-hidden bg-charcoal text-cream">
      {/* Warm gradient hero wash, no external image assets. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.35),_transparent_60%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-charcoal via-transparent to-transparent"
      />

      <div className="absolute top-6 right-6 z-10">
        <LanguageToggle />
      </div>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-14 p-8 text-center">
        <div className="flex flex-col items-center gap-6">
          <span aria-hidden="true" className="text-7xl drop-shadow-lg sm:text-8xl">
            🍔
          </span>
          <h1 className="font-display text-6xl leading-none tracking-tight uppercase text-cream sm:text-8xl">
            {restaurant.nameDa}
          </h1>
          {restaurant.welcomeText && (
            <p className="max-w-xl text-lg text-cream-dim sm:text-xl">
              {restaurant.welcomeText}
            </p>
          )}
        </div>
        <StartCta slug={slug} />
      </div>
    </div>
  );
}
