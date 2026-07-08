import { beforeEach, describe, expect, it, vi } from "vitest";

// The /api/devices/pair route handler (Task 11): validates a 6-digit code
// against a pending device's stored hash + expiry, and — on success — marks
// it paired (single-use) and returns a signed device token. Its Supabase
// service-role client and the JWT signer are mocked so the handler's own
// validation/branching logic is what's under test.
vi.mock("server-only", () => ({}));

const signDeviceToken = vi.fn((claims: unknown) => {
  void claims;
  return Promise.resolve("signed.jwt.token");
});
vi.mock("@/lib/device-jwt", () => ({
  signDeviceToken: (claims: unknown) => signDeviceToken(claims),
}));

// Chainable fake query builder. Each .from() call pulls the next queued
// result off `queue` and resolves the terminal .maybeSingle()/.single() with
// it. This lets a test script the sequence of DB lookups the handler makes.
type Result = { data: unknown; error: unknown };
let queue: Result[] = [];
const lastUpdatePayload: { value: unknown } = { value: null };

function builder() {
  const b: Record<string, unknown> = {};
  const chain = () => b;
  b.select = chain;
  b.eq = chain;
  b.update = (payload: unknown) => {
    lastUpdatePayload.value = payload;
    return b;
  };
  b.maybeSingle = () => Promise.resolve(queue.shift() ?? { data: null, error: null });
  b.single = () => Promise.resolve(queue.shift() ?? { data: null, error: null });
  return b;
}

// Task 12: the route now also calls supabaseAdmin.rpc("register_pairing_attempt", ...)
// BEFORE the code lookup. Defaults to "allowed" so existing tests (which
// exercise the code-lookup/pairing branching) are unaffected; a dedicated
// test below overrides this to simulate a rate-limited caller.
let pairingAttemptAllowed: boolean | null = true;
const registerPairingAttempt = vi.fn((..._args: [string, unknown]) => {
  void _args;
  return Promise.resolve({ data: pairingAttemptAllowed, error: null });
});

vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: {
    from: () => builder(),
    rpc: (name: string, args: unknown) => registerPairingAttempt(name, args),
  },
}));

import { POST } from "@/app/api/devices/pair/route";

function req(body: unknown) {
  return new Request("http://localhost/api/devices/pair", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const activeRestaurant = { data: { id: "r1", active: true }, error: null };
const futureExpiry = new Date(Date.now() + 5 * 60 * 1000).toISOString();

beforeEach(() => {
  queue = [];
  lastUpdatePayload.value = null;
  signDeviceToken.mockClear();
  pairingAttemptAllowed = true;
  registerPairingAttempt.mockClear();
});

describe("POST /api/devices/pair", () => {
  it("rejects a malformed body (non-6-digit code)", async () => {
    const res = await POST(req({ restaurantSlug: "demo", kind: "kiosk", code: "12" }));
    expect(res.status).toBe(400);
  });

  it("rejects an invalid kind", async () => {
    const res = await POST(req({ restaurantSlug: "demo", kind: "printer", code: "123456" }));
    expect(res.status).toBe(400);
  });

  it("rejects when no matching pending device is found", async () => {
    queue = [activeRestaurant, { data: null, error: null }];
    const res = await POST(req({ restaurantSlug: "demo", kind: "kiosk", code: "123456" }));
    expect(res.status).toBe(400);
    expect(signDeviceToken).not.toHaveBeenCalled();
  });

  it("rejects an EXPIRED pairing code", async () => {
    queue = [
      activeRestaurant,
      { data: { id: "d1", name: "K", pairing_code_expires_at: new Date(Date.now() - 1000).toISOString() }, error: null },
    ];
    const res = await POST(req({ restaurantSlug: "demo", kind: "kiosk", code: "123456" }));
    expect(res.status).toBe(400);
    expect(signDeviceToken).not.toHaveBeenCalled();
  });

  it("pairs successfully and returns a signed token, marking the device paired (single-use)", async () => {
    queue = [
      activeRestaurant,
      { data: { id: "d1", name: "Kiosk 1", pairing_code_expires_at: futureExpiry }, error: null },
      { data: { id: "d1", name: "Kiosk 1" }, error: null }, // the guarded update
    ];
    const res = await POST(req({ restaurantSlug: "demo", kind: "kiosk", code: "123456" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.token).toBe("signed.jwt.token");
    expect(json.deviceId).toBe("d1");
    // single-use: the update clears the hash + expiry and flips to paired
    expect(lastUpdatePayload.value).toMatchObject({
      status: "paired",
      pairing_code_hash: null,
      pairing_code_expires_at: null,
    });
    expect(signDeviceToken).toHaveBeenCalledWith({ deviceId: "d1", restaurantId: "r1", kind: "kiosk" });
  });

  it("rejects when the guarded single-use update matches 0 rows (a concurrent pair won the race)", async () => {
    queue = [
      activeRestaurant,
      { data: { id: "d1", name: "Kiosk 1", pairing_code_expires_at: futureExpiry }, error: null },
      { data: null, error: { code: "PGRST116" } }, // update matched nothing
    ];
    const res = await POST(req({ restaurantSlug: "demo", kind: "kiosk", code: "123456" }));
    expect(res.status).toBe(400);
    expect(signDeviceToken).not.toHaveBeenCalled();
  });

  it("rejects when the restaurant is inactive/unknown", async () => {
    queue = [{ data: null, error: null }];
    const res = await POST(req({ restaurantSlug: "nope", kind: "kiosk", code: "123456" }));
    expect(res.status).toBe(400);
  });

  // ---------------------------------------------------------------------
  // Task 12: rate limiting (closes Task 11 review's open minor — a 6-digit
  // pairing code had no attempt limiter).
  // ---------------------------------------------------------------------

  it("checks the rate limiter BEFORE the code lookup, for the correct (restaurant, kind)", async () => {
    queue = [
      activeRestaurant,
      { data: { id: "d1", name: "Kiosk 1", pairing_code_expires_at: futureExpiry }, error: null },
      { data: { id: "d1", name: "Kiosk 1" }, error: null },
    ];
    await POST(req({ restaurantSlug: "demo", kind: "kiosk", code: "123456" }));
    expect(registerPairingAttempt).toHaveBeenCalledWith(
      "register_pairing_attempt",
      { p_restaurant_id: "r1", p_kind: "kiosk" }
    );
  });

  it("rejects with the SAME generic error when the rate limiter denies the attempt (no oracle)", async () => {
    pairingAttemptAllowed = false;
    queue = [activeRestaurant];
    const res = await POST(req({ restaurantSlug: "demo", kind: "kiosk", code: "123456" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe("Koden er forkert eller udløbet. Bed en medarbejder om en ny kode.");
    // Rate-limited: never even reaches the pairing_code_hash lookup.
    expect(signDeviceToken).not.toHaveBeenCalled();
  });

  it("a scripted loop cannot walk many codes once rate-limited — repeated calls all fail fast without a device lookup", async () => {
    pairingAttemptAllowed = false;
    for (let i = 0; i < 5; i++) {
      queue = [activeRestaurant];
      const res = await POST(
        req({ restaurantSlug: "demo", kind: "kiosk", code: String(100000 + i).padStart(6, "0") })
      );
      expect(res.status).toBe(400);
    }
    expect(signDeviceToken).not.toHaveBeenCalled();
  });
});
