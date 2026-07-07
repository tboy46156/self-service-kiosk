import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { getRestaurantBySlug } from "@/lib/menu";
import { ConfirmationView } from "./confirmation-view";

function firstValue(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ConfirmationPage(
  props: PageProps<"/kiosk/[slug]/bekraeftelse">
) {
  const { slug } = await props.params;
  const restaurant = await getRestaurantBySlug(supabase, slug);

  if (!restaurant) notFound();

  const searchParams = await props.searchParams;
  const orderNumberParam = firstValue(searchParams.orderNumber);
  const totalParam = firstValue(searchParams.total);
  const orderTypeParam = firstValue(searchParams.type);

  const orderNumber = orderNumberParam ? Number(orderNumberParam) : null;
  const totalOre = totalParam ? Number(totalParam) : null;
  const orderType =
    orderTypeParam === "dine_in" || orderTypeParam === "takeaway"
      ? orderTypeParam
      : null;

  return (
    <ConfirmationView
      slug={slug}
      orderNumber={orderNumber !== null && Number.isFinite(orderNumber) ? orderNumber : null}
      totalOre={totalOre !== null && Number.isFinite(totalOre) ? totalOre : null}
      orderType={orderType}
    />
  );
}
