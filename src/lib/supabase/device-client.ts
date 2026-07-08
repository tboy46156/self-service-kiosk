import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DeviceKind } from "@/lib/device-jwt";

export type { DeviceKind };

export type StoredDeviceToken = {
  token: string;
  deviceId: string;
  restaurantId: string;
  kind: DeviceKind;
  name: string;
};

function storageKey(kind: DeviceKind, slug: string): string {
  return `device-token:${kind}:${slug}`;
}

/** Reads the paired device's credential from localStorage. Browser-only
 * (returns null during SSR/no-window, e.g. in a test environment without
 * jsdom's window). */
export function getStoredDeviceToken(kind: DeviceKind, slug: string): StoredDeviceToken | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(storageKey(kind, slug));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredDeviceToken;
    return parsed && typeof parsed.token === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function storeDeviceToken(kind: DeviceKind, slug: string, value: StoredDeviceToken): void {
  window.localStorage.setItem(storageKey(kind, slug), JSON.stringify(value));
}

export function clearDeviceToken(kind: DeviceKind, slug: string): void {
  window.localStorage.removeItem(storageKey(kind, slug));
}

/**
 * DEV ONLY: tries to auto-pair against a seeded, already-paired device via
 * the dev-only /api/devices/dev-pair endpoint (which 404s in production).
 * Returns true if a token was obtained and stored. Used by the kiosk/KDS
 * gates so the demo URLs work in `next dev` without manual code entry — see
 * scripts/seed-devices.ts + task-11-report.md. In a production build
 * `process.env.NODE_ENV === "production"` short-circuits this to a no-op, so
 * the only real way in is a one-time pairing code.
 */
export async function tryDevAutoPair(kind: DeviceKind, slug: string): Promise<boolean> {
  if (process.env.NODE_ENV === "production") return false;
  try {
    const response = await fetch("/api/devices/dev-pair", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restaurantSlug: slug, kind }),
    });
    if (!response.ok) return false;
    const data = (await response.json()) as StoredDeviceToken;
    if (!data.token) return false;
    storeDeviceToken(kind, slug, {
      token: data.token,
      deviceId: data.deviceId,
      restaurantId: data.restaurantId,
      kind,
      name: data.name ?? "",
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds a supabase-js client whose every request (REST + Realtime) is
 * authorized as the paired device, via the `accessToken` client option.
 * Verified against the installed supabase-js/@supabase/realtime-js source
 * (SupabaseClient.ts feeds `_getAccessToken` — which calls this callback —
 * to both the REST `fetch` wrapper and the Realtime client's `setAuth`) —
 * see task-11-report.md for the full trace. The token is read from
 * localStorage fresh on every call (not captured once), so the SAME client
 * instance keeps working across a re-pair without needing to be recreated.
 */
export function createDeviceClient(kind: DeviceKind, slug: string): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false },
      accessToken: async () => getStoredDeviceToken(kind, slug)?.token ?? null,
    }
  );
}
