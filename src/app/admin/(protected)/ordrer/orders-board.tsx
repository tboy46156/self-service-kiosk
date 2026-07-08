"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { fetchOrdersForDate } from "@/lib/admin-orders-data";
import {
  ADMIN_STATUS_LABEL_DA,
  filterOrdersByStatus,
  formatOrderTimeDa,
  STATUS_FILTER_ALL,
  todayInCopenhagen,
  type AdminOrder,
  type AdminOrderStatus,
  type StatusFilter,
} from "@/lib/admin-orders";
import { formatLineModificationsDa, ORDER_TYPE_LABEL_DA } from "@/lib/kds";
import { formatPriceOre } from "@/lib/cart";

const POLL_MS = 30_000;

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: STATUS_FILTER_ALL, label: "Alle" },
  { value: "pending_payment", label: ADMIN_STATUS_LABEL_DA.pending_payment },
  { value: "paid", label: ADMIN_STATUS_LABEL_DA.paid },
  { value: "in_progress", label: ADMIN_STATUS_LABEL_DA.in_progress },
  { value: "ready", label: ADMIN_STATUS_LABEL_DA.ready },
  { value: "completed", label: ADMIN_STATUS_LABEL_DA.completed },
  { value: "cancelled", label: ADMIN_STATUS_LABEL_DA.cancelled },
];

const STATUS_BADGE_CLASS: Record<AdminOrderStatus, string> = {
  pending_payment: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
  paid: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  in_progress: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200",
  ready: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200",
  completed: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  cancelled: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
};

/**
 * Admin order history board (Task 10 brief part 1). Newest first, a date
 * filter (default: today, Europe/Copenhagen) and a status filter, expandable
 * rows showing lines from order SNAPSHOTS — never a live menu join (see
 * admin-orders-data.ts's header comment). Freshness is a manual refresh
 * button plus a light auto-poll (~30s, only while the tab is visible) —
 * realtime is explicitly out of scope for this page per the brief.
 */
export function OrdersBoard({ restaurantId }: { restaurantId: string }) {
  const [client] = useState(() => createClient());
  const [date, setDate] = useState(() => todayInCopenhagen());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(STATUS_FILTER_ALL);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Initial load + refetch on date change: inline promise chain (not a
  // named helper called from the effect body) with a cancelled-flag guard —
  // the exact shape kds-board.tsx's initial-load effect already uses.
  // eslint's react-hooks/set-state-in-effect rule flags a *synchronous*
  // setState call reachable directly from an effect body; both setState
  // calls below only run inside the resolved-promise's `.then` callback,
  // which is not part of the effect's synchronous execution.
  useEffect(() => {
    let cancelled = false;
    fetchOrdersForDate(client, restaurantId, date).then((result) => {
      if (!cancelled) {
        setOrders(result);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [client, restaurantId, date]);

  // Explicit "loading" refetch for user-triggered refreshes (refresh
  // button, poll tick) — safe to call setLoading(true) synchronously here
  // since these call sites are event/interval callbacks, not an effect body.
  const refresh = useCallback(async () => {
    setLoading(true);
    const result = await fetchOrdersForDate(client, restaurantId, date);
    setOrders(result);
    setLoading(false);
  }, [client, restaurantId, date]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [refresh]);

  const visibleOrders = filterOrdersByStatus(orders, statusFilter);

  return (
    <div className="flex flex-1 flex-col gap-6 p-8">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col text-sm">
          Dato
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </label>

        <label className="flex flex-col text-sm">
          Status
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => refresh()}
          disabled={loading}
          className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium disabled:opacity-60 dark:border-zinc-700"
        >
          {loading ? "Opdaterer …" : "Opdater"}
        </button>
      </div>

      <ul className="flex flex-col gap-3">
        {visibleOrders.map((order) => {
          const expanded = expandedId === order.id;
          return (
            <li key={order.id} className="rounded-xl border border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setExpandedId(expanded ? null : order.id)}
                className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left"
              >
                <span className="font-semibold">#{order.orderNumber}</span>
                <span className="text-sm text-zinc-500 dark:text-zinc-400">
                  {formatOrderTimeDa(order.createdAt)}
                </span>
                <span className="text-sm">{ORDER_TYPE_LABEL_DA[order.type]}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[order.status]}`}
                >
                  {ADMIN_STATUS_LABEL_DA[order.status]}
                </span>
                <span className="font-semibold">{formatPriceOre(order.totalOre)}</span>
              </button>

              {expanded && (
                <ul className="flex flex-col gap-2 border-t border-zinc-200 p-4 text-sm dark:border-zinc-800">
                  {order.lines.map((line) => {
                    const modificationsDa = formatLineModificationsDa(line.modifications);
                    return (
                      <li key={line.id} className="flex flex-col">
                        <span>
                          {line.quantity}× {line.nameDa}
                        </span>
                        {modificationsDa.length > 0 && (
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            {modificationsDa.join(" · ")}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}

        {!loading && visibleOrders.length === 0 && (
          <li className="rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
            Ingen ordrer for den valgte dato/status.
          </li>
        )}
      </ul>
    </div>
  );
}
