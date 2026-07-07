// The kiosk's client-side cart store. In-memory only — a kiosk resets between
// customers by reloading, which clears this module's state. Not a React
// Context: zustand's create() gives every Client Component the same shared
// hook without needing a <Provider> wrapping the /kiosk/[slug] route tree.
import { create } from "zustand";
import type { Cart, CartLine } from "./cart";

export type CartStore = Cart & {
  /**
   * The create_order idempotency key for THIS cart session. Held in the
   * store — not in any component — so unmounting and remounting the checkout
   * screen mid-request (back-navigation, idle reset) reuses the SAME key and
   * can never mint a second, independently-keyed order for the same cart
   * (Task 6 review I1). Created lazily when the checkout screen opens
   * (ensureCheckoutKey), cleared only by clear() — i.e. on confirmed
   * success, idle reset, or "Ny bestilling".
   */
  checkoutKey: string | null;
  /**
   * True while a create_order request is in flight. Read by
   * IdleResetController to DEFER the idle reset while the customer's payment
   * is being processed, and by the checkout screen to keep "Betal" disabled
   * even across a remount.
   */
  checkoutInFlight: boolean;
  setOrderType: (orderType: Cart["orderType"]) => void;
  addLine: (line: CartLine) => void;
  removeLine: (lineId: string) => void;
  updateQuantity: (lineId: string, quantity: number) => void;
  /** Returns the session's checkout key, creating it on first call. */
  ensureCheckoutKey: () => string;
  setCheckoutInFlight: (inFlight: boolean) => void;
  /** Full reset (order type, lines, checkout key) — used by idle-reset, "Ny bestilling" and successful checkout. */
  clear: () => void;
};

export const useCartStore = create<CartStore>((set, get) => ({
  orderType: null,
  lines: [],
  checkoutKey: null,
  checkoutInFlight: false,
  setOrderType: (orderType) => set({ orderType }),
  addLine: (line) => set((state) => ({ lines: [...state.lines, line] })),
  removeLine: (lineId) =>
    set((state) => ({
      lines: state.lines.filter((line) => line.lineId !== lineId),
    })),
  updateQuantity: (lineId, quantity) =>
    set((state) => ({
      lines: state.lines.map((line) =>
        line.lineId === lineId
          ? { ...line, quantity: Math.max(1, quantity) }
          : line
      ),
    })),
  ensureCheckoutKey: () => {
    const existing = get().checkoutKey;
    if (existing) return existing;
    const key = crypto.randomUUID();
    set({ checkoutKey: key });
    return key;
  },
  setCheckoutInFlight: (checkoutInFlight) => set({ checkoutInFlight }),
  clear: () =>
    set({
      orderType: null,
      lines: [],
      checkoutKey: null,
      checkoutInFlight: false,
    }),
}));
