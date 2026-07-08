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

vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: { from: () => builder() },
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
});
