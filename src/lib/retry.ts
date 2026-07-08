// Retry classifier for create_order failures (Task 12 — flagged
// safety-critical by the coordinator). This is the ONE boundary that decides
// whether CheckoutView is allowed to automatically replay a failed
// create_order call with the SAME idempotency key (safe — see
// src/lib/cart-store.ts's checkoutKey docs: the RPC's own idempotency
// short-circuit makes a replay either a no-op or a safe recovery of an order
// that actually made it through) or must show the customer a final error and
// send them back to the menu (a business-rule rejection like item_inactive
// will be rejected identically forever — auto-retrying it would just spin
// the "Prøver igen…" UI for no reason and delay the customer).
import { BUSINESS_ERROR_CODES } from "./checkout";

export type ErrorClass = "network" | "business" | "unknown";

// Substrings supabase-js / the browser's fetch surface known network-class
// failures with — thrown as Error.message (fetch itself rejecting) or, more
// rarely, returned in the PostgrestError shape. Deliberately conservative:
// anything NOT matched here (and not a known business code) falls to
// "unknown", which is treated as NOT safe to retry (see isSafeToAutoRetry) —
// the safe default is to stop and show the customer an error, never to loop
// retrying something we don't recognize.
const NETWORK_HINTS = [
  "failed to fetch",
  "networkerror",
  "network request failed",
  "load failed",
  "the network connection was lost",
  "fetch failed",
  "econnrefused",
  "econnreset",
  "timeout",
  "timed out",
  "aborterror",
];

/** Exported for src/lib/menu.ts's menu-load network-failure detection — same
 * hint list, reused rather than duplicated. */
export function isNetworkErrorMessage(message: string | null | undefined): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return NETWORK_HINTS.some((hint) => lower.includes(hint));
}

/** Classifies a create_order failure. `message` is `error.message` from the RPC call (or a caught exception's message). */
export function classifyOrderError(
  message: string | null | undefined
): ErrorClass {
  if (!message) return "unknown";

  if (BUSINESS_ERROR_CODES.some((code) => message.includes(code))) {
    return "business";
  }

  const lower = message.toLowerCase();
  if (NETWORK_HINTS.some((hint) => lower.includes(hint))) {
    return "network";
  }

  return "unknown";
}

/** Only network-class errors are safe to auto-retry. */
export function isSafeToAutoRetry(errorClass: ErrorClass): boolean {
  return errorClass === "network";
}

/** Max auto-retry attempts after the initial try (brief: "backoff x2-3"). */
export const MAX_AUTO_RETRIES = 2;

/**
 * Exponential backoff delay before retry attempt `attempt` (1-based: the
 * first retry is attempt 1). Pure/deterministic so it's unit-testable
 * without fake timers doing anything exotic.
 */
export function computeBackoffMs(attempt: number): number {
  const BASE_MS = 400;
  return BASE_MS * 2 ** (attempt - 1);
}
