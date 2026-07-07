"use client";

import { useCallback, useState } from "react";

/**
 * The idempotency key for the mock-checkout screen. Generated ONCE (lazy
 * `useState` initializer) when the checkout screen opens, and stable across
 * every re-render — including a double-tap of "Betal" or a retry after a
 * failed request — so `create_order` (Task 4) sees the same key and returns
 * the existing order instead of creating a duplicate.
 *
 * Call `regenerate()` only after a successful order, so the next customer's
 * checkout starts with a fresh key.
 */
export function useIdempotencyKey(
  generateKey: () => string = () => crypto.randomUUID()
): { key: string; regenerate: () => void } {
  const [key, setKey] = useState<string>(() => generateKey());

  const regenerate = useCallback(() => {
    setKey(generateKey());
  }, [generateKey]);

  return { key, regenerate };
}
