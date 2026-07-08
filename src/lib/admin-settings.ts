// Pure, framework-free restaurant settings logic (Task 10) — mirrors the
// shape of src/lib/admin-menu.ts's Zod parsers with Danish errors.
//
// Scope is deliberately tiny per the brief: restaurant display `name` (a
// plain text column) + one key inside the `settings` jsonb blob
// (`welcome_text`, shown on the kiosk start screen). NO path here ever
// touches `slug` or `active` — those columns aren't even part of the input
// shape this module accepts, so there is no client field set to
// accidentally trust (Task 9 review lesson: never spread untrusted client
// fields into a write; whitelist explicitly). The owner-only RLS + the
// column-scoped grant (migration 20260708090000) enforce the same
// boundary at the database.
import { z } from "zod";

const MAX_WELCOME_TEXT_LENGTH = 280;

const settingsInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Indtast et navn."),
  welcomeText: z
    .string()
    .trim()
    .max(MAX_WELCOME_TEXT_LENGTH, `Velkomstteksten må højst være ${MAX_WELCOME_TEXT_LENGTH} tegn.`),
});

export type SettingsInput = { name: string; welcomeText: string };

export type ParsedSettingsInput =
  | { ok: true; value: SettingsInput }
  | { ok: false; error: string };

export function parseSettingsInput(input: { name: string; welcomeText: string }): ParsedSettingsInput {
  const result = settingsInputSchema.safeParse(input);
  if (!result.success) {
    return { ok: false, error: result.error.issues[0]?.message ?? "Ugyldige indstillinger." };
  }
  return { ok: true, value: result.data };
}

/** Reads `welcome_text` out of the restaurants.settings jsonb blob.
 * Defensive against a missing/garbage shape (e.g. `{}`, `null`, or a
 * pre-Task-10 row that never had the key) — an empty string is a valid "no
 * welcome text set" state, not an error, so the kiosk start screen and the
 * settings form both fall back to showing nothing rather than crashing. */
export function readWelcomeText(settings: unknown): string {
  if (settings && typeof settings === "object" && "welcome_text" in settings) {
    const value = (settings as Record<string, unknown>).welcome_text;
    return typeof value === "string" ? value : "";
  }
  return "";
}

/** Builds the settings jsonb write payload. This is the ONLY place
 * `welcome_text` is written — merges onto whatever the row's existing
 * settings object already holds (so any future, out-of-scope key isn't
 * clobbered) rather than replacing the whole column. Never accepts/forwards
 * arbitrary caller-supplied keys beyond the one it's given. */
export function buildSettingsPayload(
  existingSettings: unknown,
  welcomeText: string
): Record<string, unknown> {
  const base =
    existingSettings && typeof existingSettings === "object"
      ? { ...(existingSettings as Record<string, unknown>) }
      : {};
  return { ...base, welcome_text: welcomeText };
}
