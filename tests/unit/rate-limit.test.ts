import { describe, expect, it } from "vitest";
import { applyRateLimit, type RateLimitState } from "@/lib/rate-limit";

const EMPTY: RateLimitState = { windowStartedAt: null, count: 0 };

describe("applyRateLimit", () => {
  it("allows the first attempt ever (no prior window)", () => {
    const now = new Date("2026-07-08T10:00:00Z");
    const result = applyRateLimit(EMPTY, now, 60_000, 5);

    expect(result.allowed).toBe(true);
    expect(result.nextState).toEqual({ windowStartedAt: now, count: 1 });
  });

  it("allows attempts while under the max within the same window", () => {
    const windowStartedAt = new Date("2026-07-08T10:00:00Z");
    const now = new Date("2026-07-08T10:00:10Z"); // 10s later, well inside a 60s window
    const result = applyRateLimit(
      { windowStartedAt, count: 3 },
      now,
      60_000,
      5
    );

    expect(result.allowed).toBe(true);
    expect(result.nextState).toEqual({ windowStartedAt, count: 4 });
  });

  it("denies once the count exceeds max within the window", () => {
    const windowStartedAt = new Date("2026-07-08T10:00:00Z");
    const now = new Date("2026-07-08T10:00:10Z");
    const result = applyRateLimit(
      { windowStartedAt, count: 5 },
      now,
      60_000,
      5
    );

    expect(result.allowed).toBe(false);
    expect(result.nextState.count).toBe(6);
  });

  it("resets the window (and allows again) once now is past windowStartedAt + windowMs", () => {
    const windowStartedAt = new Date("2026-07-08T10:00:00Z");
    const now = new Date("2026-07-08T10:01:01Z"); // 61s later, past a 60s window
    const result = applyRateLimit(
      { windowStartedAt, count: 5 }, // was maxed out in the OLD window
      now,
      60_000,
      5
    );

    expect(result.allowed).toBe(true);
    expect(result.nextState).toEqual({ windowStartedAt: now, count: 1 });
  });

  it("a scripted loop cannot exceed max attempts within one window", () => {
    let state: RateLimitState = EMPTY;
    const now = new Date("2026-07-08T10:00:00Z");
    let allowedCount = 0;

    for (let i = 0; i < 50; i++) {
      const result = applyRateLimit(state, now, 10 * 60_000, 20);
      if (result.allowed) allowedCount++;
      state = result.nextState;
    }

    expect(allowedCount).toBe(20);
  });
});
