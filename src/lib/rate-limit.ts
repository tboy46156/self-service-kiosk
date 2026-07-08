// Pure sliding-window(ish) rate-limit decision logic (Task 12), kept
// DB-free/pure/unit-testable, and mirrored 1:1 by two SQL enforcement
// points:
//  - create_order()'s per-device counter (devices.rate_window_started_at /
//    rate_window_count), supabase/migrations/20260708200000_rate_limiting.sql
//  - the pairing endpoint's register_pairing_attempt() (pairing_attempts
//    table), same migration — closes the Task 11 review's open minor
//    (6-digit pairing codes had no attempt limiter).
//
// The window is fixed-size-and-reset, not a true sliding log: once `now`
// moves past `windowStartedAt + windowMs`, the window restarts at `now`
// with count 1. This is intentionally the simplest sound approach that
// works with a single row/counter (no per-request log table to prune),
// which is what "simplest sound local-capable approach" in the brief calls
// for.
export type RateLimitState = {
  windowStartedAt: Date | null;
  count: number;
};

export type RateLimitDecision = {
  /** Whether THIS attempt (the one being counted) is allowed. */
  allowed: boolean;
  nextState: { windowStartedAt: Date; count: number };
};

export function applyRateLimit(
  state: RateLimitState,
  now: Date,
  windowMs: number,
  max: number
): RateLimitDecision {
  const windowExpired =
    state.windowStartedAt === null ||
    now.getTime() - state.windowStartedAt.getTime() > windowMs;

  const windowStartedAt = windowExpired ? now : (state.windowStartedAt as Date);
  const count = windowExpired ? 1 : state.count + 1;

  return {
    allowed: count <= max,
    nextState: { windowStartedAt, count },
  };
}

// Tuned constants, kept here so the SQL migration's comments can point back
// at a single source of truth for "why these numbers":
//  - Order creation: 20 orders/minute per PAIRED KIOSK DEVICE. A single busy
//    kiosk placing one order every few seconds is nowhere near this; a
//    scripted loop hammering create_order is stopped fast.
export const ORDER_RATE_LIMIT_MAX = 20;
export const ORDER_RATE_LIMIT_WINDOW_MS = 60_000;

//  - Pairing attempts: 20 attempts per (restaurant, device kind) per the
//    pairing code's own 10-minute TTL. A legitimate staff member fat-
//    fingering a 6-digit code a few times is nowhere near this; a scripted
//    loop can search at most 20 of the 1,000,000 possible codes before the
//    code (and the window) expires — closes the brute-force channel the
//    Task 11 review flagged.
export const PAIRING_RATE_LIMIT_MAX = 20;
export const PAIRING_RATE_LIMIT_WINDOW_MS = 10 * 60_000;
