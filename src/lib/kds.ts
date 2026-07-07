// Pure, framework-free KDS board logic (Task 7) — mirrors the style of
// src/lib/cart.ts / src/lib/checkout.ts so it's unit-testable without a
// Supabase client, React, or a running clock. src/lib/kds-data.ts wires this
// into the real Supabase client + realtime channel the board component uses.
//
// Every field here comes from order/order_items/order_item_modifications
// SNAPSHOTS (name_snapshot, price_delta_ore taken at order time) — never
// from a join against live menu tables (items/ingredients/options), per the
// brief: menu items can change or be deleted after an order is placed, but
// the kitchen must keep seeing exactly what the customer ordered.

export type OrderType = "dine_in" | "takeaway";

/** The four statuses the KDS board cares about. `pending_payment` and
 * `cancelled` never reach the board (create_order sets `paid` directly for
 * v1 mock checkout; cancellation is out of scope for this task). */
export type KitchenOrderStatus = "paid" | "in_progress" | "ready" | "completed";

export type KitchenModificationKind = "remove_ingredient" | "add_extra" | "option";

export type KitchenOrderLineModification = {
  kind: KitchenModificationKind;
  nameDa: string;
  priceDeltaOre: number;
};

export type KitchenOrderLine = {
  id: string;
  nameDa: string;
  quantity: number;
  modifications: KitchenOrderLineModification[];
};

export type KitchenOrder = {
  id: string;
  orderNumber: number;
  type: OrderType;
  status: KitchenOrderStatus;
  createdAt: string; // ISO timestamptz
  lines: KitchenOrderLine[];
};

export const ORDER_TYPE_LABEL_DA: Record<OrderType, string> = {
  dine_in: "Spis her",
  takeaway: "Tag med",
};

export const COLUMN_LABEL_DA = {
  nye: "Nye",
  iGang: "I gang",
  klar: "Klar",
} as const;

// Fixed transition chain (mirrors the advance_order_status RPC's own
// `case p_from_status ... end` — kept in sync manually, same as the RPC's
// error-name list is manually kept in sync with src/lib/checkout.ts).
const STATUS_RANK: Record<KitchenOrderStatus, number> = {
  paid: 1,
  in_progress: 2,
  ready: 3,
  completed: 4,
};

const NEXT_STATUS: Record<KitchenOrderStatus, KitchenOrderStatus | null> = {
  paid: "in_progress",
  in_progress: "ready",
  ready: "completed",
  completed: null,
};

/** The status a tap on this card should advance to, or null if this status
 * can't be advanced further (only `completed`, which never appears on the
 * board — it's removed by applyKitchenOrderEvent). */
export function nextStatus(status: KitchenOrderStatus): KitchenOrderStatus | null {
  return NEXT_STATUS[status];
}

export type GroupedOrders = {
  nye: KitchenOrder[];
  iGang: KitchenOrder[];
  klar: KitchenOrder[];
};

const COLUMN_FOR_STATUS: Record<KitchenOrderStatus, keyof GroupedOrders | null> = {
  paid: "nye",
  in_progress: "iGang",
  ready: "klar",
  completed: null,
};

/** Buckets orders into the three board columns, each sorted oldest-first
 * (ascending createdAt) — the kitchen works the queue in order-placed order. */
export function groupOrdersByColumn(orders: KitchenOrder[]): GroupedOrders {
  const grouped: GroupedOrders = { nye: [], iGang: [], klar: [] };

  for (const order of orders) {
    const column = COLUMN_FOR_STATUS[order.status];
    if (column) grouped[column].push(order);
  }

  for (const column of Object.values(grouped)) {
    column.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  return grouped;
}

/** Formats elapsed time since `createdAt` as a ticking "mm:ss" string.
 * Minutes are not clamped to 59 (an order can sit for over an hour). Clock
 * skew (now before createdAt) clamps to "00:00" rather than showing a
 * negative age. */
export function formatOrderAge(createdAt: string, nowMs: number): string {
  const elapsedMs = Math.max(0, nowMs - Date.parse(createdAt));
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

const MODIFICATION_PREFIX_DA: Record<KitchenModificationKind, (nameDa: string) => string> = {
  remove_ingredient: (nameDa) => `uden ${nameDa}`,
  add_extra: (nameDa) => `ekstra ${nameDa}`,
  option: (nameDa) => nameDa,
};

/** Danish display strings for a line's modifications, e.g. ["uden Løg",
 * "ekstra Bacon", "Stor"] — one per modification, in snapshot order. */
export function formatLineModificationsDa(
  modifications: KitchenOrderLineModification[]
): string[] {
  return modifications.map((mod) => MODIFICATION_PREFIX_DA[mod.kind](mod.nameDa));
}

/**
 * The single event-application reducer for both realtime INSERT and UPDATE
 * events (and the board's own optimistic local updates after a tap): given
 * the current board state and an incoming (full) KitchenOrder record —
 *
 * - unknown id -> inserted (append)
 * - known id, incoming status AHEAD of or equal to the current status ->
 *   replaces the existing entry (dedupe: same id never appears twice)
 * - known id, incoming status BEHIND the current status -> discarded
 *   (an out-of-order/delayed event; the board already knows better)
 * - incoming status is `completed` -> the order is removed from the board
 *   entirely (Klar -> tap -> gone, per the brief)
 *
 * Callers with only a partial update (e.g. a realtime UPDATE payload that
 * carries no line items) must first merge it onto the existing full record
 * client-side before calling this — see kds-data.ts / kds-board.tsx.
 */
export function applyKitchenOrderEvent(
  orders: KitchenOrder[],
  incoming: KitchenOrder
): KitchenOrder[] {
  const existingIndex = orders.findIndex((o) => o.id === incoming.id);

  if (existingIndex === -1) {
    return incoming.status === "completed" ? orders : [...orders, incoming];
  }

  const existing = orders[existingIndex];
  if (STATUS_RANK[incoming.status] < STATUS_RANK[existing.status]) {
    return orders; // stale/out-of-order event — discard
  }

  if (incoming.status === "completed") {
    return orders.filter((o) => o.id !== incoming.id);
  }

  const next = [...orders];
  next[existingIndex] = incoming;
  return next;
}
