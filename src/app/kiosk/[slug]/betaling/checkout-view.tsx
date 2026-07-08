"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createDeviceClient } from "@/lib/supabase/device-client";
import { useCartStore } from "@/lib/cart-store";
import { computeLineTotalOre, formatPriceOre } from "@/lib/cart";
import { buildCreateOrderPayload, mapOrderErrorToDanish } from "@/lib/checkout";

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

const ORDER_TYPE_LABEL_DA: Record<"dine_in" | "takeaway", string> = {
  dine_in: "Spis her",
  takeaway: "Tag med",
};

export function CheckoutView({ slug, restaurantId }: CheckoutViewProps) {
  const router = useRouter();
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

  // The idempotency key is scoped to the CART SESSION, held in the cart
  // store (Task 6 review I1): created here when the checkout screen opens,
  // reused across double-taps, retries AND unmount/remount of this
  // component, and cleared only by clear() (success / idle reset / "Ny
  // bestilling"). A remount with the same cart therefore reuses the SAME
  // key, so a request orphaned by navigating away can never be joined by a
  // second, differently-keyed order for the same cart.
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
      <div className="flex flex-1 flex-col items-center justify-center gap-8 p-8 text-center">
        <h1 className="text-3xl font-semibold">Din kurv er tom</h1>
        <Link
          href={`/kiosk/${slug}/menu`}
          className="rounded-2xl bg-amber-500 px-10 py-6 text-xl font-semibold text-zinc-950 active:scale-95"
        >
          Tilbage til menuen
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

  async function handlePay() {
    // Synchronous re-check against the store: bulletproof against two taps
    // landing before React re-renders the disabled button.
    if (busy || useCartStore.getState().checkoutInFlight) return;
    setSubmitting(true);
    setErrorMessage(null);
    setCheckoutInFlight(true);

    const payload = buildCreateOrderPayload({
      restaurantId,
      orderType: orderType!,
      idempotencyKey: ensureCheckoutKey(),
      lines,
    });

    let data: CreateOrderResult | null = null;
    let error: { message: string } | null = null;
    try {
      ({ data, error } = (await deviceClient.rpc("create_order", { payload })) as {
        data: CreateOrderResult | null;
        error: { message: string } | null;
      });
    } catch (caught) {
      // supabase-js normally returns errors in the result object, but be
      // robust to a thrown fetch/abort error too.
      error = {
        message: caught instanceof Error ? caught.message : String(caught),
      };
    } finally {
      // Store update, not React state — must run even after unmount so a
      // settled request never leaves the idle reset deferred forever.
      setCheckoutInFlight(false);
    }

    if (!mountedRef.current) {
      // Orphaned response (screen unmounted while the request ran): do
      // NOTHING. The checkout key stays in the store, so if the order WAS
      // created server-side, the customer's next "Betal" with this cart
      // returns that same order instead of creating a duplicate.
      return;
    }

    if (error || !data) {
      setErrorMessage(mapOrderErrorToDanish(error?.message));
      setSubmitting(false);
      return;
    }

    clear(); // also clears the checkout key — next cart session gets a fresh one
    router.push(
      `/kiosk/${slug}/bekraeftelse?orderNumber=${data.order_number}&total=${data.total_ore}&type=${orderType}`
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-8 p-8">
      <h1 className="text-3xl font-bold">Betaling</h1>
      <p className="text-lg text-zinc-600 dark:text-zinc-400">
        {ORDER_TYPE_LABEL_DA[orderType]}
      </p>
      <p className="text-2xl font-semibold" data-testid="checkout-total">
        {formatPriceOre(totalOre)}
      </p>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-col gap-4 rounded-2xl border border-red-400 bg-red-50 p-6 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
        >
          <p>{errorMessage}</p>
          <Link
            href={`/kiosk/${slug}/menu`}
            className="self-start rounded-xl border border-red-400 px-4 py-2 text-sm font-semibold dark:border-red-800"
          >
            Gå til menuen
          </Link>
        </div>
      )}

      <button
        type="button"
        onClick={handlePay}
        disabled={busy}
        className="rounded-2xl bg-amber-500 px-10 py-8 text-2xl font-semibold text-zinc-950 active:scale-95 disabled:opacity-50"
      >
        {busy ? "Behandler …" : "Betal"}
      </button>
    </div>
  );
}
