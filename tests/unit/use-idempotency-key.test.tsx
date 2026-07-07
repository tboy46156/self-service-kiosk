import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

describe("useIdempotencyKey", () => {
  it("generates a key once on mount", () => {
    let calls = 0;
    const generate = () => `key-${++calls}`;

    const { result } = renderHook(() => useIdempotencyKey(generate));

    expect(result.current.key).toBe("key-1");
    expect(calls).toBe(1);
  });

  it("reuses the SAME key across re-renders — this is the double-tap contract: retries and repeated clicks must never see a new key", () => {
    let calls = 0;
    const generate = () => `key-${++calls}`;

    const { result, rerender } = renderHook(() => useIdempotencyKey(generate));
    const firstKey = result.current.key;

    rerender();
    rerender();
    rerender();

    expect(result.current.key).toBe(firstKey);
    expect(calls).toBe(1); // generator never called again just from re-rendering
  });

  it("regenerate() produces a new key — used only after a successful order", () => {
    let calls = 0;
    const generate = () => `key-${++calls}`;

    const { result } = renderHook(() => useIdempotencyKey(generate));
    const firstKey = result.current.key;

    act(() => {
      result.current.regenerate();
    });

    expect(result.current.key).not.toBe(firstKey);
    expect(result.current.key).toBe("key-2");
  });

  it("defaults to crypto.randomUUID when no generator is provided", () => {
    const { result } = renderHook(() => useIdempotencyKey());
    expect(typeof result.current.key).toBe("string");
    expect(result.current.key.length).toBeGreaterThan(0);
  });
});
