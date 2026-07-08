// Pure, framework-free helpers for the admin Enheder (devices) page
// (Task 11) — validation + Danish labels, unit-testable without a Supabase
// client or DOM, same convention as src/lib/admin-menu.ts /
// src/lib/admin-settings.ts.
import { z } from "zod";

export type DeviceKind = "kiosk" | "kds";
export type DeviceStatus = "pending" | "paired" | "revoked";

export const DEVICE_KIND_LABEL_DA: Record<DeviceKind, string> = {
  kiosk: "Kiosk",
  kds: "Køkkenskærm",
};

export const DEVICE_STATUS_LABEL_DA: Record<DeviceStatus, string> = {
  pending: "Afventer parring",
  paired: "Parret",
  revoked: "Spærret",
};

const nameSchema = z
  .string()
  .trim()
  .min(1, "Angiv et navn til enheden.")
  .max(80, "Navnet må højst være 80 tegn.");

export type DeviceInput = { name: string; kind: DeviceKind };

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function parseDeviceInput(raw: { name: string; kind: string }): ParseResult<DeviceInput> {
  if (!isDeviceKind(raw.kind)) {
    return { ok: false, error: "Vælg en gyldig enhedstype." };
  }
  const name = nameSchema.safeParse(raw.name);
  if (!name.success) {
    return { ok: false, error: name.error.issues[0]?.message ?? "Ugyldige data." };
  }
  return { ok: true, value: { name: name.data, kind: raw.kind } };
}

export function isDeviceKind(value: string): value is DeviceKind {
  return value === "kiosk" || value === "kds";
}

export function isDeviceStatus(value: string): value is DeviceStatus {
  return value === "pending" || value === "paired" || value === "revoked";
}
