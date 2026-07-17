// Static UI chrome strings for the kiosk (Task 12). Menu CONTENT (category/
// item/ingredient/option names, descriptions) comes from the database's
// jsonb {da,en} columns and is resolved via pickLocalized (src/lib/i18n.ts)
// directly in the components that render it — this dictionary only covers
// buttons/labels/headings that aren't restaurant data.
//
// Scope decision (documented, see task-12-report.md): once an item is added
// to the cart, its line-item name/modifier summary is a Danish snapshot
// string baked in at add-to-cart time (src/lib/cart.ts's createCartLine),
// matching exactly what the server snapshots into order_items/
// order_item_modifications for the (Danish-only v1) KDS/admin views. Basket,
// checkout and confirmation line-item names are therefore intentionally
// Danish-only; everything else on those screens (headings, buttons, status/
// error text) is translated below.
import type { Locale } from "./i18n";

export const KIOSK_MESSAGES = {
  da: {
    "start.cta": "Tryk for at bestille",
    "start.langToggle.da": "Dansk",
    "start.langToggle.en": "English",
    "choice.heading": "Hvordan vil du spise?",
    "choice.dineIn": "Spis her",
    "choice.takeaway": "Tag med",
    "menu.heading": "Menu",
    "menu.categoriesLabel": "Kategorier",
    "item.ingredientsHeading": "Ingredienser",
    "item.extrasHeading": "Ekstra tilvalg",
    "item.removeAgain": "Tilføj igen",
    "item.remove": "Fjern",
    "item.none": "Ingen",
    "item.fewer": "Færre",
    "item.more": "Flere",
    "item.addToCart": "Tilføj til kurv",
    "basket.heading": "Kurv",
    "basket.close": "Luk kurv",
    "basket.empty": "Din kurv er tom",
    "basket.backToMenu": "Tilbage til menuen",
    "basket.remove": "Fjern",
    "basket.total": "Total",
    "basket.back": "Tilbage",
    "basket.toCheckout": "Til betaling",
    "checkout.heading": "Betaling",
    "checkout.pay": "Betal",
    "checkout.processing": "Behandler …",
    "checkout.retrying": "Prøver igen …",
    "checkout.goToMenu": "Gå til menuen",
    "confirmation.thanks": "Tak for din bestilling!",
    "confirmation.newOrder": "Ny bestilling",
    "menu.loadError": "Menuen kunne ikke indlæses. Tjek internetforbindelsen.",
    "menu.retry": "Prøv igen",
    "orderType.dineIn": "Spis her",
    "orderType.takeaway": "Tag med",
  },
  en: {
    "start.cta": "Tap to order",
    "start.langToggle.da": "Dansk",
    "start.langToggle.en": "English",
    "choice.heading": "How would you like to eat?",
    "choice.dineIn": "Eat in",
    "choice.takeaway": "Takeaway",
    "menu.heading": "Menu",
    "menu.categoriesLabel": "Categories",
    "item.ingredientsHeading": "Ingredients",
    "item.extrasHeading": "Extra add-ons",
    "item.removeAgain": "Add back",
    "item.remove": "Remove",
    "item.none": "None",
    "item.fewer": "Fewer",
    "item.more": "More",
    "item.addToCart": "Add to basket",
    "basket.heading": "Basket",
    "basket.close": "Close basket",
    "basket.empty": "Your basket is empty",
    "basket.backToMenu": "Back to menu",
    "basket.remove": "Remove",
    "basket.total": "Total",
    "basket.back": "Back",
    "basket.toCheckout": "Checkout",
    "checkout.heading": "Checkout",
    "checkout.pay": "Pay",
    "checkout.processing": "Processing …",
    "checkout.retrying": "Retrying …",
    "checkout.goToMenu": "Go to menu",
    "confirmation.thanks": "Thank you for your order!",
    "confirmation.newOrder": "New order",
    "menu.loadError": "The menu couldn't load. Check your internet connection.",
    "menu.retry": "Retry",
    "orderType.dineIn": "Eat in",
    "orderType.takeaway": "Takeaway",
  },
} as const satisfies Record<Locale, Record<string, string>>;

export type KioskMessageKey = keyof (typeof KIOSK_MESSAGES)["da"];

/** Danish fallback for a key missing/blank in the target locale's dictionary (should never happen — both dictionaries are hand-kept in sync — but keeps this as safe as the menu-content fallback). */
export function t(locale: Locale, key: KioskMessageKey): string {
  return KIOSK_MESSAGES[locale][key] ?? KIOSK_MESSAGES.da[key];
}
