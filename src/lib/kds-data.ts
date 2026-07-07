// KDS board data-fetch + write layer (Task 7) — mirrors src/lib/menu.ts's
// "factor the Supabase client calls out so they're independently
// testable/mockable" shape. Every read here goes through the given Supabase
// client (the shared anon client in real usage); RLS (Task 7 migration,
// `anon_read_todays_open_orders` + the order_items/order_item_modifications
// mirrors of it) already restricts rows to TODAY's non-completed orders —
// the explicit `.neq("status", "completed")` / restaurant_id filters below
// are defense in depth, not the only guard (same philosophy as menu.ts).
//
// NEVER joins live menu tables (items/ingredients/options) — every field
// comes from the name_snapshot/price_delta_ore columns captured at order
// time (Task 4).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { KitchenOrder, KitchenOrderLine, KitchenOrderStatus, OrderType } from "./kds";

type LocalizedName = { da?: string; en?: string } | null | undefined;

function pickDa(value: LocalizedName): string {
  return value?.da ?? "";
}

const KITCHEN_STATUSES: readonly KitchenOrderStatus[] = ["paid", "in_progress", "ready", "completed"];

/** Exported for the board component's realtime UPDATE handler, which needs
 * to validate `payload.new.status` before merging it into local state. */
export function isKitchenOrderStatus(status: string): status is KitchenOrderStatus {
  return (KITCHEN_STATUSES as readonly string[]).includes(status);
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
  order_items: RawOrderItem[] | null;
};

const ORDER_SELECT =
  "id, order_number, type, status, created_at, order_items(id, name_snapshot, quantity, order_item_modifications(kind, name_snapshot, price_delta_ore))";

/** Maps one raw nested-select row to the board's domain type. Returns null
 * if the row's status isn't one of the four the board understands (defense
 * in depth — RLS already excludes `completed`; this also guards against an
 * unexpected `pending_payment`/`cancelled` row slipping through). */
function mapOrderRow(row: RawOrder): KitchenOrder | null {
  if (!isKitchenOrderStatus(row.status)) return null;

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
    lines,
  };
}

/** Initial load: every non-completed order for this restaurant (RLS already
 * scopes to today's rows), oldest first. */
export async function fetchTodaysOpenOrders(
  client: SupabaseClient,
  restaurantId: string
): Promise<KitchenOrder[]> {
  const { data, error } = await client
    .from("orders")
    .select(ORDER_SELECT)
    .eq("restaurant_id", restaurantId)
    .neq("status", "completed")
    .order("created_at", { ascending: true });

  if (error || !data) return [];

  return (data as unknown as RawOrder[])
    .map(mapOrderRow)
    .filter((order): order is KitchenOrder => order !== null);
}

/** Hydrates a single order (with its lines) — used when a realtime INSERT
 * event arrives with only order-level columns and the board needs the full
 * record to render a card. Tenant-scoped by restaurant_id, same defense as
 * getItemDetail in menu.ts: a realtime filter is set on restaurant_id, but
 * this re-checks it explicitly rather than trusting the event alone. */
export async function fetchOrderWithLines(
  client: SupabaseClient,
  restaurantId: string,
  orderId: string
): Promise<KitchenOrder | null> {
  const { data, error } = await client
    .from("orders")
    .select(ORDER_SELECT)
    .eq("id", orderId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (error || !data) return null;

  return mapOrderRow(data as unknown as RawOrder);
}

export type AdvanceOrderStatusResult =
  | { ok: true; status: KitchenOrderStatus }
  | { ok: false; errorMessage: string | null };

/** Calls the advance_order_status RPC (Task 7 migration). The caller is
 * responsible for the optimistic UI update and for refetching the board on
 * `ok: false` (per the brief — a rejection means the board's local state is
 * out of sync with the kitchen's actual truth, e.g. another tablet already
 * advanced this order). */
export async function advanceOrderStatus(
  client: SupabaseClient,
  params: { orderId: string; restaurantId: string; fromStatus: KitchenOrderStatus }
): Promise<AdvanceOrderStatusResult> {
  const { data, error } = await client.rpc("advance_order_status", {
    p_order_id: params.orderId,
    p_restaurant_id: params.restaurantId,
    p_from_status: params.fromStatus,
  });

  if (error || !data) {
    return { ok: false, errorMessage: error?.message ?? null };
  }

  return { ok: true, status: data.status as KitchenOrderStatus };
}

// Every exception name advance_order_status can raise (Task 7 migration).
// Message-only exceptions, matched by substring — same convention as
// src/lib/checkout.ts's mapOrderErrorToDanish.
const ADVANCE_ERROR_MESSAGES_DA: Record<string, string> = {
  invalid_transition: "Ugyldig statusændring.",
  order_not_found: "Ordren blev ikke fundet.",
  order_wrong_restaurant: "Ordren hører ikke til denne restaurant.",
  stale_order_status: "Ordren er allerede opdateret et andet sted.",
};

const ADVANCE_FALLBACK_ERROR_DA = "Der opstod en fejl — bordet opdateres.";

/** Maps an advance_order_status RPC error message to a short Danish string
 * (shown briefly / logged on the board; the board's real recovery mechanism
 * is refetching, not this message — see the brief's "on RPC rejection,
 * refetch"). */
export function mapAdvanceErrorToDanish(message: string | null | undefined): string {
  if (!message) return ADVANCE_FALLBACK_ERROR_DA;
  const matchedCode = Object.keys(ADVANCE_ERROR_MESSAGES_DA).find((code) =>
    message.includes(code)
  );
  return matchedCode ? ADVANCE_ERROR_MESSAGES_DA[matchedCode] : ADVANCE_FALLBACK_ERROR_DA;
}
