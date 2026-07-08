// Cart -> create_order RPC mapping, and RPC error -> plain-Danish message
// mapping, for the mock-checkout screen (Task 6). Pure/framework-free like
// src/lib/cart.ts, so it's unit-testable without a Supabase client or React.
//
// The RPC (Task 4, supabase/migrations/20260706144327_orders_schema.sql +
// 20260706182442_option_group_required_enforcement.sql) recomputes every
// price server-side from ids alone — this module intentionally never sends
// a price field, only item/ingredient/option ids and quantity.
import type { Cart, CartLine } from "./cart";

export type CreateOrderLine = {
  item_id: string;
  quantity: number;
  removed_ingredient_ids: string[];
  extra_ingredient_ids: string[];
  option_ids: string[];
};

export type CreateOrderPayload = {
  restaurant_id: string;
  order_type: NonNullable<Cart["orderType"]>;
  idempotency_key: string;
  lines: CreateOrderLine[];
};

export function buildCreateOrderPayload(params: {
  restaurantId: string;
  orderType: NonNullable<Cart["orderType"]>;
  idempotencyKey: string;
  lines: CartLine[];
}): CreateOrderPayload {
  return {
    restaurant_id: params.restaurantId,
    order_type: params.orderType,
    idempotency_key: params.idempotencyKey,
    lines: params.lines.map((line) => ({
      item_id: line.itemId,
      quantity: line.quantity,
      removed_ingredient_ids: line.removedIngredientIds,
      extra_ingredient_ids: line.extraIngredientIds,
      option_ids: line.optionIds,
    })),
  };
}

// Every exception name the create_order RPC can raise (Task 4 report,
// "Concerns / notes for later tasks"). Exceptions are plain
// `raise exception 'name'` — message-only, so PostgREST's error.message is
// matched by substring, not equality (Postgres/PostgREST sometimes wraps it
// with extra context).
const ERROR_MESSAGES_DA: Record<string, string> = {
  item_inactive:
    "En vare er desværre ikke tilgængelig længere — gå tilbage til menuen.",
  item_not_found:
    "En vare kunne ikke findes — gå tilbage til menuen.",
  item_wrong_restaurant:
    "En vare kunne ikke findes — gå tilbage til menuen.",
  invalid_modifier:
    "Et tilvalg er desværre ikke gyldigt længere — gå tilbage til menuen.",
  missing_required_option:
    "Vælg venligst alle påkrævede tilvalg — gå tilbage til menuen.",
  restaurant_inactive:
    "Denne restaurant tager desværre ikke imod bestillinger lige nu.",
  invalid_quantity:
    "Antallet for en vare er ugyldigt — gå tilbage til menuen.",
  invalid_line:
    "Der opstod en fejl med en vare i kurven — gå tilbage til menuen.",
  invalid_order_type: "Der opstod en fejl — prøv igen.",
  invalid_idempotency_key: "Der opstod en fejl — prøv igen.",
  invalid_restaurant: "Der opstod en fejl — prøv igen.",
  empty_order: "Kurven er tom.",
  // Task 11: create_order() rejects a missing/invalid/revoked kiosk device
  // claim with this error. The pairing gate should prevent this screen
  // from ever being reachable without a valid token, but a device revoked
  // mid-session (or a stale localStorage token) can still surface it.
  device_not_authorized:
    "Denne enhed er ikke længere godkendt. Genstart kiosken for at parre den igen.",
  // Task 12: create_order()'s per-device rate limiter (src/lib/rate-limit.ts,
  // supabase/migrations/20260708200000_rate_limiting.sql). A REAL business
  // rejection, not a transient network failure — auto-retrying it would
  // immediately hit the same limit again, so it must NOT be classified as
  // network-class (see src/lib/retry.ts).
  rate_limited:
    "Der er lige nu for mange bestillinger fra denne kiosk. Vent et øjeblik og prøv igen.",
};

/** Every code above, for the network-vs-business retry classifier (src/lib/retry.ts). */
export const BUSINESS_ERROR_CODES: string[] = Object.keys(ERROR_MESSAGES_DA);

const FALLBACK_ERROR_DA =
  "Der opstod en fejl — prøv igen, eller gå tilbage til menuen.";

/** Maps a create_order RPC error message to a plain-Danish, customer-facing message. */
export function mapOrderErrorToDanish(
  message: string | null | undefined
): string {
  if (!message) return FALLBACK_ERROR_DA;

  const matchedCode = Object.keys(ERROR_MESSAGES_DA).find((code) =>
    message.includes(code)
  );

  return matchedCode ? ERROR_MESSAGES_DA[matchedCode] : FALLBACK_ERROR_DA;
}
