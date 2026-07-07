"use client";

import { useEffect, useRef } from "react";

/** Default idle timeout for any kiosk screen (plan: "auto-reset to start screen after idle timeout"). */
export const IDLE_RESET_DEFAULT_MS = 60_000;
/** Shorter idle timeout on the confirmation screen — it also has its own explicit auto-return. */
export const IDLE_RESET_CONFIRMATION_MS = 15_000;

// Any of these indicates a customer is actively using the kiosk. Deliberately
// broad (pointer covers mouse/touch/pen on modern browsers; touchstart is
// kept too for older WebViews some kiosk tablets still ship with).
const ACTIVITY_EVENTS = ["pointerdown", "touchstart", "keydown"] as const;

/**
 * Resets `onIdle` to fire `timeoutMs` after the last touch/pointer/key
 * activity anywhere on the page. Meant to be mounted once near the root of
 * the kiosk route tree (see IdleResetController) so it covers every screen.
 */
export function useIdleReset(onIdle: () => void, timeoutMs: number): void {
  // Kept in a ref so changing the onIdle closure identity (e.g. a new
  // router/slug on every render) doesn't reset the effect/timer. Synced via
  // its own effect rather than during render — mutating a ref while
  // rendering is disallowed (react-hooks/refs).
  const onIdleRef = useRef(onIdle);
  useEffect(() => {
    onIdleRef.current = onIdle;
  }, [onIdle]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    function reset() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        onIdleRef.current();
        // Re-arm: if onIdle chose to defer (e.g. a create_order request was
        // in flight — see IdleResetController), the reset is retried after
        // another full timeout instead of never firing again until the next
        // touch. A completed reset navigates away/unmounts, so the re-armed
        // timer is cleaned up by this effect's teardown in that case.
        reset();
      }, timeoutMs);
    }

    reset();
    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, reset);
    }

    return () => {
      clearTimeout(timer);
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, reset);
      }
    };
  }, [timeoutMs]);
}
