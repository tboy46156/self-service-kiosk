// Admin orders data-fetch layer (Task 10) — mirrors src/lib/kds-data.ts's
// "factor the Supabase client calls out so they're independently
// testable/mockable" shape. Reads go through the given Supabase client (the
// cookie-backed AUTHENTICATED client in real usage — src/lib/admin-restaurant-server.ts);
// RLS (`members_read_orders`/`members_read_order_items`/
// `members_read_order_item_modifications`, Task 4) already restricts rows to
// restaurants the caller is a member of — the explicit restaurant_id filter
// below is defense in depth, same convention as menu.ts/kds-data.ts.
//
// NEVER joins live menu tables — every field comes from the
// name_snapshot/price_delta_ore columns captured at order time.
import type { SupabaseClient } from "@supabase/supabase-js";
import { copenhagenDayRangeUtc, isAdminOrderStatus, type AdminOrder } from "./admin-orders";
import type { KitchenOrderLine, OrderType } from "./kds";

type LocalizedName = { da?: string; en?: string } | null | undefined;

function pickDa(value: LocalizedName): string {
  return value?.da ?? "";
}

type RawModification = {
  kind: string;
  name_snapshot: LocalizedName;
  price_delta_ore: number;
};

type RawOrderItem = {
  id: string;
  name_snapshot: LocalizedName;
  quantity: number;
  order_item_modifications: RawModification[] | null;
};

type RawOrder = {
  id: string;
  order_number: number;
  type: string;
  status: string;
  created_at: string;
  total_ore: number;
  order_items: RawOrderItem[] | null;
};

const ORDER_SELECT =
  "id, order_number, type, status, created_at, total_ore, order_items(id, name_snapshot, quantity, order_item_modifications(kind, name_snapshot, price_delta_ore))";

/** Maps one raw nested-select row to the admin view's domain type. Returns
 * null if the row's status isn't one of the six this view understands
 * (defense in depth — same guard shape as kds-data.ts's mapOrderRow). */
function mapOrderRow(row: RawOrder): AdminOrder | null {
  if (!isAdminOrderStatus(row.status)) return null;

  const lines: KitchenOrderLine[] = (row.order_items ?? []).map((item) => ({
    id: item.id,
    nameDa: pickDa(item.name_snapshot),
    quantity: item.quantity,
    modifications: (item.order_item_modifications ?? []).map((mod) => ({
      kind: mod.kind as KitchenOrderLine["modifications"][number]["kind"],
      nameDa: pickDa(mod.name_snapshot),
      priceDeltaOre: mod.price_delta_ore,
    })),
  }));

  return {
    id: row.id,
    orderNumber: row.order_number,
    type: row.type as OrderType,
    status: row.status,
    createdAt: row.created_at,
    totalOre: row.total_ore,
    lines,
  };
}

/** Fetches every order for `restaurantId` whose created_at falls within the
 * given Copenhagen calendar day (`dateStr`, "YYYY-MM-DD"), newest first. The
 * status filter (brief part 1) is applied client-side by the page via
 * filterOrdersByStatus — one query per date change, not per status change,
 * since the whole day's orders are cheap to hold in memory for a single
 * restaurant. */
export async function fetchOrdersForDate(
  client: SupabaseClient,
  restaurantId: string,
  dateStr: string
): Promise<AdminOrder[]> {
  const { startUtc, endUtc } = copenhagenDayRangeUtc(dateStr);

  const { data, error } = await client
    .from("orders")
    .select(ORDER_SELECT)
    .eq("restaurant_id", restaurantId)
    .gte("created_at", startUtc)
    .lt("created_at", endUtc)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  return (data as unknown as RawOrder[])
    .map(mapOrderRow)
    .filter((order): order is AdminOrder => order !== null);
}
