"use client";

import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  advanceOrderStatus,
  fetchOrderWithLines,
  fetchTodaysOpenOrders,
  isKitchenOrderStatus,
} from "@/lib/kds-data";
import {
  applyKitchenOrderEvent,
  COLUMN_LABEL_DA,
  formatLineModificationsDa,
  formatOrderAge,
  groupOrdersByColumn,
  nextStatus,
  ORDER_TYPE_LABEL_DA,
  type KitchenOrder,
} from "@/lib/kds";

type KdsBoardProps = {
  restaurantId: string;
  restaurantName: string;
  // Task 11: caller-supplied so the board runs on a device-scoped client
  // (advance_order_status/orders reads now require a paired KDS device
  // claim) instead of importing the shared anon singleton directly.
  client: SupabaseClient;
};

const AGE_TICK_MS = 1000;

/**
 * Realtime kitchen board (Task 7). Touch-first, dark-kitchen-friendly.
 * Initial load fetches today's non-completed orders; a Postgres Changes
 * subscription on `orders` (filtered to this restaurant) then keeps the
 * board live — INSERT events are hydrated with a follow-up fetch (the
 * realtime payload carries only order-level columns, never line items),
 * UPDATE events patch the locally-held order's status. Every event goes
 * through the same applyKitchenOrderEvent reducer (src/lib/kds.ts), so
 * dedupe/out-of-order/removal-on-completed behavior is identical for both
 * the initial catch-up and every live event afterwards.
 */
export function KdsBoard({ restaurantId, restaurantName, client }: KdsBoardProps) {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  // Task 12: visible reconnect banner — the refetch-on-reconnect behavior
  // already existed (wasDisconnectedRef below) but was invisible to kitchen
  // staff. Danish-only per the brief (KDS stays Danish-only in v1).
  const [connectionState, setConnectionState] = useState<"connected" | "disconnected">(
    "connected"
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const wasDisconnectedRef = useRef(false);

  // Ticking age timer — re-renders every card's mm:ss once a second.
  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), AGE_TICK_MS);
    return () => clearInterval(interval);
  }, []);

  // Initial load. `loading` already starts true (useState above); no need
  // to set it again here — only the completion path needs to flip it back.
  useEffect(() => {
    let cancelled = false;
    fetchTodaysOpenOrders(client, restaurantId).then((initial) => {
      if (!cancelled) {
        setOrders(initial);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [restaurantId, client]);

  // Realtime subscription.
  useEffect(() => {
    async function refetch() {
      const fresh = await fetchTodaysOpenOrders(client, restaurantId);
      setOrders(fresh);
    }

    // Track the channel across the async setup so the cleanup can tear it
    // down even if the component unmounts before setAuth resolves.
    let channel: ReturnType<SupabaseClient["channel"]> | null = null;
    let cancelled = false;

    async function subscribe() {
      // Task 13 fix (discovered by the kiosk→KDS e2e): apply the paired
      // DEVICE JWT to the realtime socket BEFORE joining the channel.
      //
      // The board runs on a device-scoped client (createDeviceClient) whose
      // token is supplied via the async `accessToken` callback. supabase-js
      // only stamps `access_token` into a channel's join payload if the
      // socket's token is ALREADY resolved at `.subscribe()` time
      // (RealtimeChannel.subscribe reads socket.accessTokenValue
      // synchronously). Since the callback is async, `.subscribe()` normally
      // races ahead of it and the join goes out with NO token — so Realtime
      // authorizes the postgres_changes subscription as the anon apikey
      // role, which (correctly, since Task 11 closed the anon surface) has
      // no SELECT on `orders`. Realtime's subscription_check_filters then
      // rejects the filter with "invalid column for filter restaurant_id"
      // and the board silently receives NO live updates (no CHANNEL_ERROR
      // is surfaced, so the reconnect path never fires either).
      //
      // Awaiting setAuth() here resolves the accessToken callback and
      // populates socket.accessTokenValue first, so the join carries the
      // device JWT and the subscription authorizes as the `device` role
      // (which does have the scoped SELECT). Optional-chained so the
      // component tests' minimal fake client (no `.realtime`) still works.
      await client.realtime?.setAuth();
      if (cancelled) return;

      channel = client
        .channel(`kds-orders-${restaurantId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "orders", filter: `restaurant_id=eq.${restaurantId}` },
          async (payload) => {
            const newRow = payload.new as { id: string };
            const full = await fetchOrderWithLines(client, restaurantId, newRow.id);
            if (!full) return;
            setOrders((prev) => applyKitchenOrderEvent(prev, full));
            if (audioUnlockedRef.current) {
              const audio = audioRef.current;
              if (audio) {
                audio.currentTime = 0;
                Promise.resolve(audio.play()).catch(() => {});
              }
            }
          }
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "orders", filter: `restaurant_id=eq.${restaurantId}` },
          (payload) => {
            const newRow = payload.new as { id: string; status: string };
            const { status } = newRow;
            if (!isKitchenOrderStatus(status)) return;
            setOrders((prev) => {
              const existing = prev.find((o) => o.id === newRow.id);
              // Not loaded locally (e.g. event arrived before the initial
              // fetch resolved) — nothing to merge lines onto; a reconnect
              // refetch (below) or the next full page load recovers it.
              if (!existing) return prev;
              return applyKitchenOrderEvent(prev, { ...existing, status });
            });
          }
        )
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setConnectionState("connected");
            if (wasDisconnectedRef.current) {
              wasDisconnectedRef.current = false;
              refetch();
            }
          } else if (status === "CLOSED" || status === "TIMED_OUT" || status === "CHANNEL_ERROR") {
            wasDisconnectedRef.current = true;
            setConnectionState("disconnected");
          }
        });
    }

    subscribe();

    return () => {
      cancelled = true;
      if (channel) client.removeChannel(channel);
    };
  }, [restaurantId, client]);

  function unlockAudio() {
    if (audioUnlockedRef.current) return;
    const audio = audioRef.current;
    if (!audio) return;
    // Browsers only allow audio playback after a user gesture. Play+
    // immediately pause here (muted) to "unlock" the audio element inside
    // this gesture, so later programmatic play() calls (new-order beeps)
    // are allowed without a fresh gesture.
    audio.muted = true;
    // jsdom's HTMLMediaElement.play() returns undefined (unimplemented)
    // rather than a Promise like real browsers — wrap it so the unlock
    // logic works identically in tests and in the browser.
    Promise.resolve(audio.play())
      .then(() => {
        audio.pause();
        audio.currentTime = 0;
        audio.muted = false;
        audioUnlockedRef.current = true;
        setAudioUnlocked(true);
      })
      .catch(() => {
        audio.muted = false;
      });
  }

  async function handleAdvance(order: KitchenOrder) {
    const target = nextStatus(order.status);
    if (!target) return;
    const fromStatus = order.status;

    // Optimistic UI: move the card immediately.
    setOrders((prev) => applyKitchenOrderEvent(prev, { ...order, status: target }));

    const result = await advanceOrderStatus(client, {
      orderId: order.id,
      restaurantId,
      fromStatus,
    });

    if (!result.ok) {
      // Reconcile with server truth (another tablet may have already
      // advanced/completed this order, or its status was otherwise stale).
      const fresh = await fetchTodaysOpenOrders(client, restaurantId);
      setOrders(fresh);
    }
  }

  const grouped = groupOrdersByColumn(orders);
  const openCount = grouped.nye.length + grouped.iGang.length + grouped.klar.length;

  return (
    <div
      onPointerDown={unlockAudio}
      className="flex min-h-screen flex-col bg-charcoal text-cream"
    >
      <audio ref={audioRef} src="/kds-beep.wav" preload="auto" />

      <header className="flex items-center justify-between border-b border-white/10 bg-charcoal-2 px-6 py-4">
        <div className="flex items-baseline gap-4">
          <h1 className="font-display text-2xl uppercase tracking-tight sm:text-3xl">
            {restaurantName} — Køkken
          </h1>
          <span
            data-testid="open-order-count"
            className="rounded-full bg-white/10 px-4 py-1 text-lg font-bold text-brand-amber"
          >
            {openCount} åbne
          </span>
        </div>
        {!audioUnlocked && (
          <span
            data-testid="audio-muted-indicator"
            className="rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-cream-dim"
          >
            🔇 Tryk et sted for at aktivere lyd
          </span>
        )}
      </header>

      {connectionState === "disconnected" && (
        <div
          data-testid="reconnect-banner"
          role="status"
          className="bg-red-900 px-6 py-2 text-center text-sm font-semibold text-red-100"
        >
          Mistet forbindelse til køkkenserveren — genopretter forbindelse …
        </div>
      )}

      {loading ? (
        <p className="p-8 text-xl text-cream-dim">Indlæser bestillinger …</p>
      ) : (
        <div className="grid flex-1 grid-cols-1 gap-4 p-4 sm:grid-cols-3">
          <Column
            testId="column-nye"
            title={COLUMN_LABEL_DA.nye}
            orders={grouped.nye}
            nowMs={nowMs}
            onAdvance={handleAdvance}
          />
          <Column
            testId="column-i-gang"
            title={COLUMN_LABEL_DA.iGang}
            orders={grouped.iGang}
            nowMs={nowMs}
            onAdvance={handleAdvance}
          />
          <Column
            testId="column-klar"
            title={COLUMN_LABEL_DA.klar}
            orders={grouped.klar}
            nowMs={nowMs}
            onAdvance={handleAdvance}
          />
        </div>
      )}
    </div>
  );
}

type ColumnProps = {
  testId: string;
  title: string;
  orders: KitchenOrder[];
  nowMs: number;
  onAdvance: (order: KitchenOrder) => void;
};

function Column({ testId, title, orders, nowMs, onAdvance }: ColumnProps) {
  return (
    <section
      data-testid={testId}
      className="flex flex-col gap-3 rounded-2xl bg-charcoal-2 p-4"
    >
      <h2 className="font-display text-xl uppercase tracking-tight text-cream-dim">
        {title} <span className="text-cream-dim/60">({orders.length})</span>
      </h2>
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
        {orders.map((order) => (
          <OrderCard key={order.id} order={order} nowMs={nowMs} onAdvance={onAdvance} />
        ))}
      </div>
    </section>
  );
}

type OrderCardProps = {
  order: KitchenOrder;
  nowMs: number;
  onAdvance: (order: KitchenOrder) => void;
};

// Age thresholds (design brief: normal → orange at ~5 min → red at ~10 min),
// computed from the same ticking `nowMs` the mm:ss age label already uses —
// no new data or logic, purely a presentational bucket on top of it.
const AGE_WARNING_MS = 5 * 60 * 1000;
const AGE_CRITICAL_MS = 10 * 60 * 1000;

function ageHeaderClasses(createdAt: string, nowMs: number): string {
  const elapsedMs = nowMs - Date.parse(createdAt);
  if (elapsedMs >= AGE_CRITICAL_MS) return "bg-red-600 text-white";
  if (elapsedMs >= AGE_WARNING_MS) return "bg-orange-500 text-charcoal";
  return "bg-white/10 text-brand-amber";
}

function OrderCard({ order, nowMs, onAdvance }: OrderCardProps) {
  return (
    <button
      type="button"
      data-testid="order-card"
      onClick={() => onAdvance(order)}
      className="flex flex-col overflow-hidden rounded-2xl bg-charcoal text-left shadow-lg ring-1 ring-white/10 active:scale-[0.98]"
    >
      <div
        className={`flex items-center justify-between px-5 py-3 ${ageHeaderClasses(order.createdAt, nowMs)}`}
      >
        <span data-testid="order-number" className="font-display text-4xl tracking-tight tabular-nums">
          #{order.orderNumber}
        </span>
        <span data-testid="order-age" className="text-xl font-bold tabular-nums">
          {formatOrderAge(order.createdAt, nowMs)}
        </span>
      </div>

      <div className="flex flex-col gap-3 p-5">
        <span className="w-fit rounded-full bg-brand-amber px-3 py-1 text-sm font-bold text-charcoal">
          {ORDER_TYPE_LABEL_DA[order.type]}
        </span>

        <ul className="flex flex-col gap-2">
          {order.lines.map((line) => {
            const modifications = formatLineModificationsDa(line.modifications);
            return (
              <li key={line.id} className="text-lg">
                <span className="font-semibold">
                  {line.quantity}× {line.nameDa}
                </span>
                {modifications.length > 0 && (
                  <ul className="pl-4 text-base text-cream-dim/70">
                    {modifications.map((text, index) => (
                      <li key={index}>{text}</li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>

        <span className="mt-2 self-end rounded-xl bg-white/10 px-5 py-3 text-base font-bold uppercase tracking-wide text-cream">
          Tryk for at rykke videre →
        </span>
      </div>
    </button>
  );
}
