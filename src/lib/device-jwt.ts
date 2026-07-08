import "server-only";
import { SignJWT } from "jose";

// Task 11 credential mechanism — signs the device credential JWT server-side.
// Verified LIVE against this exact local stack before adoption (see
// task-11-report.md): a custom HS256 JWT signed with SUPABASE_JWT_SECRET
// (the same secret backing PostgREST's JWKS `oct` key locally) with a
// `role: "device"` claim makes PostgREST perform `SET LOCAL ROLE device`
// for the request (PostgREST's own documented role-switching mechanism —
// "the names 'authenticator' and 'anon' are configurable and not sacred").
// Realtime's Postgres Changes authorizes each subscriber the same way
// (its own docs: "grant table SELECT permissions to the database role
// found in your access token"). supabase-js's `accessToken` client option
// feeds this same token to both the REST client and the Realtime client.
//
// A dedicated `device` Postgres role (not `authenticated`) was chosen over
// the brief's other suggested option specifically so a device credential
// structurally cannot satisfy any existing `to authenticated` (human
// member) RLS policy, and vice versa — see the migration's own comment
// (20260708150000_device_pairing_and_anon_closure.sql) for the full
// reasoning.
export type DeviceKind = "kiosk" | "kds";

export type DeviceTokenClaims = {
  deviceId: string;
  restaurantId: string;
  kind: DeviceKind;
};

// v1: long-lived (no rotation UI yet — out of scope per the brief,
// documented as future work). Revocation doesn't rely on token expiry: the
// device_claim_valid() SQL function re-checks devices.status = 'paired' on
// every gated call, so a revoked device is denied on its very next request
// regardless of how much of its 180 days remain.
const DEVICE_TOKEN_TTL = "180d";

function getSecret(): Uint8Array {
  const secret = process.env.SUPABASE_JWT_SECRET;
  if (!secret) {
    throw new Error("SUPABASE_JWT_SECRET is not set — cannot sign a device token.");
  }
  return new TextEncoder().encode(secret);
}

export async function signDeviceToken(claims: DeviceTokenClaims): Promise<string> {
  return new SignJWT({
    role: "device",
    device_id: claims.deviceId,
    device_kind: claims.kind,
    restaurant_id: claims.restaurantId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(DEVICE_TOKEN_TTL)
    .sign(getSecret());
}
