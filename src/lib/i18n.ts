// Kiosk-only i18n primitives (Task 12). Admin/KDS stay Danish-only in v1
// (documented decision — see task-12-report.md), so this module is deliberately
// small and kiosk-scoped rather than a site-wide i18n framework.
//
// MANDATORY-step finding (recorded here, full trace in task-12-report.md):
// next-intl 4.13.1 declares `next: "^12.0.0 || ... || ^16.0.0"` as a peer
// dependency (verified via `npm view next-intl peerDependencies`) and is the
// library the bundled docs (node_modules/next/dist/docs/01-app/02-guides/
// internationalization.md) themselves list first under "Resources" — so it
// IS compatible with this repo's Next 16.2.10. We deliberately did NOT adopt
// it, though: next-intl's (and the bundled doc's own recommended) routing
// model is a `/[locale]/...` URL segment, which does not fit this app at
// all — every kiosk/KDS route is already tenant-scoped by `/kiosk/[slug]`
// and `/kds/[slug]`, one single-purpose locked-down device per URL, and the
// brief specifies locale as a same-URL toggle on the kiosk start screen that
// RESETS on idle (not something a user navigates to a different URL for).
// Bolting locale-prefixed routing onto every kiosk path for a single in-page
// toggle would be a large, high-risk restructuring (new proxy.ts matcher
// interactions with Task 8's admin-only matcher, every existing kiosk test's
// URLs, every Link/router.push in the kiosk tree) for a feature that's
// really just "which name field do I read out of the jsonb that's already
// on the page." Instead we use the bundled doc's OTHER documented pattern —
// plain dictionaries + a pure fallback function — which is exactly what
// that guide shows before it lists library options. This is the "bundled
// docs-blessed equivalent" the brief allows.
export type Locale = "da" | "en";

export const DEFAULT_LOCALE: Locale = "da";
export const SUPPORTED_LOCALES: readonly Locale[] = ["da", "en"];

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "da" || value === "en";
}

/**
 * Resolves which string to display for a given locale, falling back to
 * Danish whenever the English string is missing/blank. This is the exact
 * behavior the brief asks to be unit-tested ("locale fallback: en missing ->
 * da") and is used for real by every kiosk component that renders menu
 * content (see src/lib/menu.ts's `nameEn`/`descriptionEn` fields).
 */
export function pickLocalized(
  da: string,
  en: string | null | undefined,
  locale: Locale
): string {
  if (locale === "en" && en && en.trim().length > 0) {
    return en;
  }
  return da;
}
