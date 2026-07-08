// Client-side kiosk locale state (Task 12). Same shape/precedent as
// src/lib/cart-store.ts: a plain zustand store, no Provider, shared by every
// Client Component under /kiosk/[slug]. In-memory only — a real kiosk device
// reload also clears it, same as the cart. The idle-reset controller resets
// THIS (via resetLocale()) separately from the cart's clear(), because a
// successful order's clear() must NOT flip the confirmation screen back to
// Danish out from under a customer who ordered in English (see
// checkout-view.tsx / idle-reset-controller.tsx).
import { create } from "zustand";
import { DEFAULT_LOCALE, type Locale } from "./i18n";

export type LocaleStore = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  resetLocale: () => void;
};

export const useLocaleStore = create<LocaleStore>((set) => ({
  locale: DEFAULT_LOCALE,
  setLocale: (locale) => set({ locale }),
  resetLocale: () => set({ locale: DEFAULT_LOCALE }),
}));
