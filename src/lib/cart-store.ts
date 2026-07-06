// The kiosk's client-side cart store. In-memory only — a kiosk resets between
// customers by reloading, which clears this module's state. Not a React
// Context: zustand's create() gives every Client Component the same shared
// hook without needing a <Provider> wrapping the /kiosk/[slug] route tree.
import { create } from "zustand";
import type { Cart, CartLine } from "./cart";

export type CartStore = Cart & {
  setOrderType: (orderType: Cart["orderType"]) => void;
  addLine: (line: CartLine) => void;
};

export const useCartStore = create<CartStore>((set) => ({
  orderType: null,
  lines: [],
  setOrderType: (orderType) => set({ orderType }),
  addLine: (line) => set((state) => ({ lines: [...state.lines, line] })),
}));
