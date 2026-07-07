"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase/client";
import { useCartStore } from "@/lib/cart-store";
import { computeLineTotalOre, formatPriceOre } from "@/lib/cart";
import { buildCreateOrderPayload, mapOrderErrorToDanish } from "@/lib/checkout";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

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
  const orderType = useCartStore((state) => state.orderType);
  const lines = useCartStore((state) => state.lines);
  const clear = useCartStore((state) => state.clear);

  // Generated once when this screen mounts and reused for every retry or
  // double-tap of "Betal" — regenerated only after a successful order (see
  // src/lib/use-idempotency-key.ts).
  const { key: idempotencyKey, regenerate } = useIdempotencyKey();

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  async function handlePay() {
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage(null);

    const payload = buildCreateOrderPayload({
      restaurantId,
      orderType: orderType!,
      idempotencyKey,
      lines,
    });

    const { data, error } = (await supabase.rpc("create_order", { payload })) as {
      data: CreateOrderResult | null;
      error: { message: string } | null;
    };

    if (error || !data) {
      setErrorMessage(mapOrderErrorToDanish(error?.message));
      setSubmitting(false);
      return;
    }

    clear();
    regenerate();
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
        disabled={submitting}
        className="rounded-2xl bg-amber-500 px-10 py-8 text-2xl font-semibold text-zinc-950 active:scale-95 disabled:opacity-50"
      >
        {submitting ? "Behandler …" : "Betal"}
      </button>
    </div>
  );
}
