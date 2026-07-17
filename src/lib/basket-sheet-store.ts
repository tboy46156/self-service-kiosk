// Controls the kiosk's basket bottom-sheet overlay (visual redesign — the ONE
// flow change: the basket opens as a panel sliding up over the current
// screen instead of navigating to a new page). A tiny zustand store, same
// pattern as cart-store.ts, so any Client Component (the persistent bottom
// bar, the header cart badge) can open it without prop-drilling, and the
// single <BasketSheet> mounted from the layout can read it back.
import { create } from "zustand";

type BasketSheetStore = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
};

export const useBasketSheetStore = create<BasketSheetStore>((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}));
