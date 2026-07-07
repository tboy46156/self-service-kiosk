import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useIdleReset } from "@/lib/use-idle-reset";

describe("useIdleReset", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("fires onIdle after the given timeout with no activity", () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleReset(onIdle, 1000));

    vi.advanceTimersByTime(999);
    expect(onIdle).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it("resets the timer on a pointerdown event", () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleReset(onIdle, 1000));

    vi.advanceTimersByTime(900);
    window.dispatchEvent(new Event("pointerdown"));
    vi.advanceTimersByTime(900);
    expect(onIdle).not.toHaveBeenCalled(); // would have fired at 1000 without the reset

    vi.advanceTimersByTime(100);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it("resets the timer on a touchstart event", () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleReset(onIdle, 1000));

    vi.advanceTimersByTime(900);
    window.dispatchEvent(new Event("touchstart"));
    vi.advanceTimersByTime(900);
    expect(onIdle).not.toHaveBeenCalled();
  });

  it("resets the timer on a keydown event", () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleReset(onIdle, 1000));

    vi.advanceTimersByTime(900);
    window.dispatchEvent(new Event("keydown"));
    vi.advanceTimersByTime(900);
    expect(onIdle).not.toHaveBeenCalled();
  });

  it("stops firing after unmount", () => {
    const onIdle = vi.fn();
    const { unmount } = renderHook(() => useIdleReset(onIdle, 1000));

    unmount();
    vi.advanceTimersByTime(5000);

    expect(onIdle).not.toHaveBeenCalled();
  });

  it("uses the new timeout when it changes across re-renders", () => {
    const onIdle = vi.fn();
    const { rerender } = renderHook(
      ({ timeoutMs }) => useIdleReset(onIdle, timeoutMs),
      { initialProps: { timeoutMs: 1000 } }
    );

    rerender({ timeoutMs: 15000 }); // e.g. switching to the confirmation screen's shorter timeout... (here: a longer one)

    vi.advanceTimersByTime(1000);
    expect(onIdle).not.toHaveBeenCalled(); // old 1000ms timeout must not apply anymore

    vi.advanceTimersByTime(14000);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it("re-arms after firing: fires again after another full timeout of continued silence", () => {
    // Needed so a DEFERRED idle reset (e.g. while a create_order request is
    // in flight — see IdleResetController) gets retried instead of never
    // firing again until the next touch.
    const onIdle = vi.fn();
    renderHook(() => useIdleReset(onIdle, 1000));

    vi.advanceTimersByTime(1000);
    expect(onIdle).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    expect(onIdle).toHaveBeenCalledTimes(2);
  });
});
