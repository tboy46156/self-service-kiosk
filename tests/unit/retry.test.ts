import { describe, expect, it } from "vitest";
import {
  classifyOrderError,
  computeBackoffMs,
  isSafeToAutoRetry,
} from "@/lib/retry";

describe("classifyOrderError", () => {
  it("classifies every known create_order business error code as business", () => {
    const businessMessages = [
      "item_inactive",
      "item_not_found",
      "item_wrong_restaurant",
      "invalid_modifier",
      "missing_required_option",
      "restaurant_inactive",
      "invalid_quantity",
      "invalid_line",
      "invalid_order_type",
      "invalid_idempotency_key",
      "invalid_restaurant",
      "empty_order",
      "device_not_authorized",
      "rate_limited",
    ];
    for (const message of businessMessages) {
      expect(classifyOrderError(message)).toBe("business");
    }
  });

  it("still classifies a business code as business even wrapped in extra PostgREST context", () => {
    expect(
      classifyOrderError('function create_order raised: "item_inactive"')
    ).toBe("business");
  });

  it("classifies common fetch/network failure messages as network", () => {
    const networkMessages = [
      "Failed to fetch",
      "NetworkError when attempting to fetch resource",
      "The network connection was lost.",
      "fetch failed",
      "Load failed",
      "AbortError: The user aborted a request",
      "Request timed out",
    ];
    for (const message of networkMessages) {
      expect(classifyOrderError(message)).toBe("network");
    }
  });

  it("classifies an unrecognized message as unknown, not network", () => {
    expect(classifyOrderError("something totally unexpected")).toBe(
      "unknown"
    );
  });

  it("classifies null/undefined/empty as unknown", () => {
    expect(classifyOrderError(null)).toBe("unknown");
    expect(classifyOrderError(undefined)).toBe("unknown");
    expect(classifyOrderError("")).toBe("unknown");
  });
});

describe("isSafeToAutoRetry", () => {
  it("is true ONLY for network — the safety-critical boundary", () => {
    expect(isSafeToAutoRetry("network")).toBe(true);
    expect(isSafeToAutoRetry("business")).toBe(false);
    expect(isSafeToAutoRetry("unknown")).toBe(false);
  });
});

describe("computeBackoffMs", () => {
  it("increases with each attempt (backoff, not a fixed delay)", () => {
    const first = computeBackoffMs(1);
    const second = computeBackoffMs(2);
    expect(second).toBeGreaterThan(first);
  });

  it("is deterministic for a given attempt number", () => {
    expect(computeBackoffMs(1)).toBe(computeBackoffMs(1));
  });
});
