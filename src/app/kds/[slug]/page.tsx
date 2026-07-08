import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getRestaurantBySlug } from "@/lib/menu";
import { KdsDeviceGate } from "./kds-device-gate";

export default async function KdsPage(props: PageProps<"/kds/[slug]">) {
  const { slug } = await props.params;
  // Slug -> restaurant resolution stays on the shared anon client (a public
  // `restaurants` read, unchanged by Task 11). The board itself runs on a
  // device-scoped client built inside the gate once pairing is confirmed.
  const restaurant = await getRestaurantBySlug(supabase, slug);

  if (!restaurant) notFound();

  return (
    <KdsDeviceGate
      slug={slug}
      restaurantId={restaurant.id}
      restaurantName={restaurant.nameDa}
    />
  );
}
