"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createDeviceClient } from "@/lib/supabase/device-client";
import { useCartStore } from "@/lib/cart-store";
import { computeLineTotalOre, formatPriceOre } from "@/lib/cart";
import { buildCreateOrderPayload, mapOrderErrorToDanish } from "@/lib/checkout";
import {
  classifyOrderError,
  computeBackoffMs,
  isSafeToAutoRetry,
  MAX_AUTO_RETRIES,
} from "@/lib/retry";
import { useLocaleStore } from "@/lib/locale-store";
import { t } from "@/lib/kiosk-messages";

type CheckoutViewProps = {
  slug: string;
  restaurantId: string;
};

type CreateOrderResult = {
  order_id: string;
  order_number: number;
  total_ore: number;
  status: string;
};

type RpcResult = { data: CreateOrderResult | null; error: { message: string } | null };

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function CheckoutView({ slug, restaurantId }: CheckoutViewProps) {
  const router = useRouter();
  const locale = useLocaleStore((state) => state.locale);
  // Task 11: create_order() now requires a paired KIOSK device claim — the
  // shared anon client (Task 6) no longer has any grant to call it at all.
  // Memoized on `slug` so the same client/channel-less REST client persists
  // across re-renders instead of being rebuilt every render.
  const deviceClient = useMemo(() => createDeviceClient("kiosk", slug), [slug]);
  const orderType = useCartStore((state) => state.orderType);
  const lines = useCartStore((state) => state.lines);
  const clear = useCartStore((state) => state.clear);
  const ensureCheckoutKey = useCartStore((state) => state.ensureCheckoutKey);
  const setCheckoutInFlight = useCartStore((state) => state.setCheckoutInFlight);
  const checkoutInFlight = useCartStore((state) => state.checkoutInFlight);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Task 12: >0 while auto-retrying a network-class failure with the SAME
  // idempotency key (see src/lib/retry.ts — this is the ONLY error class
  // ever auto-retried). Drives the "Prøver igen …" UI state.
  const [retryAttempt, setRetryAttempt] = useState(0);

  // The idempotency key is scoped to the CART SESSION, held in the cart
  // store (Task 6 review I1): created here when the checkout screen opens,
  // reused across double-taps, retries AND unmount/remount of this
  // component, and cleared only by clear() (success / idle reset / "Ny
  // bestilling"). A remount with the same cart therefore reuses the SAME
  // key, so a request orphaned by navigating away can never be joined by a
  // second, differently-keyed order for the same cart. The auto-retry loop
  // below (Task 12) reuses this exact same key on every attempt — that's
  // WHY it's safe to auto-retry a network-class failure: the RPC's own
  // idempotency short-circuit makes a replay either a no-op (order already
  // created) or a fresh success, never a duplicate order.
  useEffect(() => {
    if (lines.length > 0) ensureCheckoutKey();
  }, [lines.length, ensureCheckoutKey]);

  // Orphaned-response guard: when this component unmounts (idle reset,
  // back-navigation) while a create_order request is still in flight, the
  // continuation below must become fully inert — no state updates, no cart
  // clearing, no navigation to a stale confirmation. React error boundaries
  // don't cover async continuations (per the bundled error-handling guide),
  // so this is a plain mounted-ref checked after the await.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true; // re-set for React strict-mode remounts
    return () => {
      mountedRef.current = false;
    };
  }, []);

  if (lines.length === 0 || !orderType) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-cream p-8 text-center text-charcoal">
        <h1 className="font-display text-3xl uppercase tracking-tight">
          {t(locale, "basket.empty")}
        </h1>
        <Link
          href={`/kiosk/${slug}/menu`}
          className="rounded-2xl bg-brand-amber px-10 py-6 text-xl font-bold text-charcoal active:scale-95"
        >
          {t(locale, "basket.backToMenu")}
        </Link>
      </div>
    );
  }

  const totalOre = lines.reduce(
    (sum, line) => sum + computeLineTotalOre(line.unitPriceØre, line.quantity),
    0
  );

  // Store-held in-flight flag (not just local state) so a remounted checkout
  // screen also shows/blocks an already-running request from before the
  // remount, instead of firing a concurrent one.
  const busy = submitting || checkoutInFlight;

  async function callRpc(payload: ReturnType<typeof buildCreateOrderPayload>): Promise<RpcResult> {
    try {
      return (await deviceClient.rpc("create_order", { payload })) as RpcResult;
    } catch (caught) {
      // supabase-js normally returns errors in the result object, but be
      // robust to a thrown fetch/abort error too — this IS the network-class
      // shape the retry classifier is looking for.
      return {
        data: null,
        error: { message: caught instanceof Error ? caught.message : String(caught) },
      };
    }
  }

  async function handlePay() {
    // Synchronous re-check against the store: bulletproof against two taps
    // landing before React re-renders the disabled button.
    if (busy || useCartStore.getState().checkoutInFlight) return;
    setSubmitting(true);
    setErrorMessage(null);
    setRetryAttempt(0);
    setCheckoutInFlight(true);

    const payload = buildCreateOrderPayload({
      restaurantId,
      orderType: orderType!,
      idempotencyKey: ensureCheckoutKey(),
      lines,
    });

    let attempt = 0;
    let result: RpcResult = await callRpc(payload);

    // Auto-retry loop (Task 12, safety-critical boundary): ONLY a
    // network-class failure (classifyOrderError) is retried, and only up to
    // MAX_AUTO_RETRIES times with an increasing backoff. Every retry sends
    // the EXACT SAME idempotency key, never a new one.
    while (
      result.error &&
      isSafeToAutoRetry(classifyOrderError(result.error.message)) &&
      attempt < MAX_AUTO_RETRIES
    ) {
      if (!mountedRef.current) {
        setCheckoutInFlight(false);
        return;
      }
      attempt += 1;
      setRetryAttempt(attempt);
      await delay(computeBackoffMs(attempt));
      if (!mountedRef.current) {
        setCheckoutInFlight(false);
        return;
      }
      result = await callRpc(payload);
    }

    // Store update, not React state — must run even after unmount so a
    // settled request never leaves the idle reset deferred forever.
    setCheckoutInFlight(false);

    if (!mountedRef.current) {
      // Orphaned response (screen unmounted while the request ran): do
      // NOTHING. The checkout key stays in the store, so if the order WAS
      // created server-side, the customer's next "Betal" with this cart
      // returns that same order instead of creating a duplicate.
      return;
    }

    if (result.error || !result.data) {
      setErrorMessage(mapOrderErrorToDanish(result.error?.message));
      setSubmitting(false);
      setRetryAttempt(0);
      return;
    }

    clear(); // also clears the checkout key — next cart session gets a fresh one
    router.push(
      `/kiosk/${slug}/bekraeftelse?orderNumber=${result.data.order_number}&total=${result.data.total_ore}&type=${orderType}`
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-8 bg-cream p-8 text-charcoal">
      <h1 className="font-display text-3xl uppercase tracking-tight">
        {t(locale, "checkout.heading")}
      </h1>
      <p className="text-lg font-semibold text-charcoal/70">
        {orderType === "dine_in" ? t(locale, "orderType.dineIn") : t(locale, "orderType.takeaway")}
      </p>
      <p
        className="font-display text-6xl tracking-tight text-brand-amber-dark sm:text-7xl"
        data-testid="checkout-total"
      >
        {formatPriceOre(totalOre)}
      </p>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col gap-4 rounded-2xl border-2 border-red-400 bg-red-50 p-6 text-red-900"
        >
          <p>{errorMessage}</p>
          <Link
            href={`/kiosk/${slug}/menu`}
            className="self-start rounded-xl border-2 border-red-400 px-4 py-2 text-sm font-semibold"
          >
            {t(locale, "checkout.goToMenu")}
          </Link>
        </div>
      )}

      <button
        type="button"
        onClick={handlePay}
        disabled={busy}
        data-testid="pay-button"
        className="mt-auto rounded-2xl bg-brand-amber px-10 py-8 text-2xl font-bold text-charcoal uppercase active:scale-95 disabled:opacity-50"
      >
        {busy
          ? retryAttempt > 0
            ? `${t(locale, "checkout.retrying")} (${retryAttempt}/${MAX_AUTO_RETRIES})`
            : t(locale, "checkout.processing")
          : t(locale, "checkout.pay")}
      </button>
    </div>
  );
}
