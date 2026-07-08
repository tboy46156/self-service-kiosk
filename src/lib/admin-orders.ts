// Pure, framework-free admin "Ordrer" (orders history) view logic (Task 10)
// — mirrors the style of src/lib/kds.ts / src/lib/cart.ts so it's
// unit-testable without a Supabase client, React, or a running clock.
// src/lib/admin-orders-data.ts wires this into the real (cookie-backed
// authenticated) Supabase client the /admin/ordrer page uses.
//
// Every line here reads from SNAPSHOTS (name_snapshot, quantity,
// price_delta_ore captured at order time) — never a live menu join, same
// invariant as kds.ts: a menu item can be renamed/deleted/repriced after an
// order was placed, but order history must keep showing exactly what the
// customer ordered.
import type { KitchenOrderLine, OrderType } from "./kds";

export type { KitchenOrderLine, OrderType };

/** All six statuses an order can be in — wider than kds.ts's four "board"
 * statuses (the admin history view also needs to show pending_payment,
 * which never reaches the kitchen board, and cancelled, which is out of
 * scope to create from this UI but may exist from other paths). */
export type AdminOrderStatus =
  | "pending_payment"
  | "paid"
  | "in_progress"
  | "ready"
  | "completed"
  | "cancelled";

export const ADMIN_STATUS_LABEL_DA: Record<AdminOrderStatus, string> = {
  pending_payment: "Afventer betaling",
  paid: "Betalt",
  in_progress: "I gang",
  ready: "Klar",
  completed: "Afsluttet",
  cancelled: "Annulleret",
};

const ADMIN_STATUSES: readonly AdminOrderStatus[] = [
  "pending_payment",
  "paid",
  "in_progress",
  "ready",
  "completed",
  "cancelled",
];

/** Defense in depth (same pattern as kds-data.ts's isKitchenOrderStatus):
 * guards against an unexpected status string slipping through a raw row. */
export function isAdminOrderStatus(status: string): status is AdminOrderStatus {
  return (ADMIN_STATUSES as readonly string[]).includes(status);
}

export type AdminOrder = {
  id: string;
  orderNumber: number;
  type: OrderType;
  status: AdminOrderStatus;
  createdAt: string; // ISO timestamptz
  totalOre: number;
  lines: KitchenOrderLine[];
};

/** "alle" sentinel plus every real status, for the status-filter dropdown. */
export const STATUS_FILTER_ALL = "all" as const;
export type StatusFilter = AdminOrderStatus | typeof STATUS_FILTER_ALL;

export function filterOrdersByStatus(orders: AdminOrder[], filter: StatusFilter): AdminOrder[] {
  if (filter === STATUS_FILTER_ALL) return orders;
  return orders.filter((order) => order.status === filter);
}

/** Newest first — the brief's required sort. The data layer's query already
 * orders this way; this is kept as a pure, independently-testable helper
 * for the (rare) case a caller needs to re-sort an already-fetched list
 * (e.g. after merging a manual refresh). */
export function sortOrdersNewestFirst(orders: AdminOrder[]): AdminOrder[] {
  return [...orders].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

const TIME_FORMATTER_DA = new Intl.DateTimeFormat("da-DK", {
  timeZone: "Europe/Copenhagen",
  hour: "2-digit",
  minute: "2-digit",
});

/** e.g. "14:32" — Copenhagen local time, da-DK format (brief part 1: "tid
 * (da-DK)"). */
export function formatOrderTimeDa(createdAt: string): string {
  return TIME_FORMATTER_DA.format(new Date(createdAt));
}

/** Today's date as "YYYY-MM-DD" in Europe/Copenhagen — the date filter's
 * default value (brief: "default: today"). `nowMs` is injectable so this is
 * deterministically testable without mocking the system clock. */
export function todayInCopenhagen(nowMs: number = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Copenhagen" }).format(new Date(nowMs));
}

/** Resolves the UTC offset (in minutes) Europe/Copenhagen observes at a
 * given instant — +60 (CET) or +120 (CEST) — without a timezone library. */
function copenhagenOffsetMinutesAt(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Copenhagen",
    timeZoneName: "shortOffset",
  }).formatToParts(date);
  const raw = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+1";
  const match = /GMT([+-]\d+)/.exec(raw);
  return (match ? Number(match[1]) : 1) * 60;
}

/**
 * UTC instant range [start, end) covering one Copenhagen calendar day, for
 * querying orders by `created_at`. `dateStr` is "YYYY-MM-DD".
 *
 * Handles CET/CEST by resolving the actual local offset at that calendar
 * date rather than assuming a fixed +1 or +2. Known edge case: on the two
 * DST-transition days per year the local day is 23 or 25 hours long, and
 * this still returns a flat 24h window anchored at local midnight — it can
 * be off by up to an hour on those two days. Acceptable for an admin list
 * filter (not a billing/audit boundary).
 */
export function copenhagenDayRangeUtc(dateStr: string): { startUtc: string; endUtc: string } {
  const [year, month, day] = dateStr.split("-").map(Number);
  const naiveUtcMidnightMs = Date.UTC(year, month - 1, day, 0, 0, 0);
  const offsetMinutes = copenhagenOffsetMinutesAt(new Date(naiveUtcMidnightMs));
  const startMs = naiveUtcMidnightMs - offsetMinutes * 60_000;
  const endMs = startMs + 24 * 60 * 60 * 1000;
  return { startUtc: new Date(startMs).toISOString(), endUtc: new Date(endMs).toISOString() };
}
