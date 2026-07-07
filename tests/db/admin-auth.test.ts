import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fetchMemberships } from "@/lib/admin-auth";

// Clients are built from env vars loaded by tests/setup/db-env.ts.
// Do NOT import src/lib/supabase/admin.ts here — it uses `import "server-only"`.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const admin: SupabaseClient = createClient(url, serviceRoleKey, {
  auth: { persistSession: false },
});

// Same "restaurant A / restaurant B" cross-tenant isolation shape as
// tests/db/kds.test.ts's fx/fxOther, applied to restaurant_members RLS
// (Task 8 brief part 6: "with a logged-in owner, restaurant_members-gated
// selects must actually work from the browser client... second-restaurant
// fixture pattern exists in tests/db/").
const runId = Date.now().toString(36);

const emailA = `admin-auth-test-${runId}-a@example.com`;
const emailB = `admin-auth-test-${runId}-b@example.com`;
const password = "test-password-1234";

let restaurantAId: string;
let restaurantBId: string;
let userAId: string;
let userBId: string;
let clientA: SupabaseClient; // signed in as owner of restaurant A
let clientB: SupabaseClient; // signed in as owner of restaurant B

beforeAll(async () => {
  const { data: restaurantA, error: rAErr } = await admin
    .from("restaurants")
    .insert({ slug: `admin-auth-a-${runId}`, name: "Admin Auth Test A", active: true })
    .select("id")
    .single();
  if (rAErr) throw rAErr;
  restaurantAId = restaurantA.id;

  const { data: restaurantB, error: rBErr } = await admin
    .from("restaurants")
    .insert({ slug: `admin-auth-b-${runId}`, name: "Admin Auth Test B", active: true })
    .select("id")
    .single();
  if (rBErr) throw rBErr;
  restaurantBId = restaurantB.id;

  const { data: userA, error: uAErr } = await admin.auth.admin.createUser({
    email: emailA,
    password,
    email_confirm: true,
  });
  if (uAErr) throw uAErr;
  userAId = userA.user.id;

  const { data: userB, error: uBErr } = await admin.auth.admin.createUser({
    email: emailB,
    password,
    email_confirm: true,
  });
  if (uBErr) throw uBErr;
  userBId = userB.user.id;

  const { error: memAErr } = await admin
    .from("restaurant_members")
    .insert({ restaurant_id: restaurantAId, user_id: userAId, role: "owner" });
  if (memAErr) throw memAErr;

  const { error: memBErr } = await admin
    .from("restaurant_members")
    .insert({ restaurant_id: restaurantBId, user_id: userBId, role: "owner" });
  if (memBErr) throw memBErr;

  clientA = createClient(url, anonKey, { auth: { persistSession: false } });
  const signInA = await clientA.auth.signInWithPassword({ email: emailA, password });
  if (signInA.error) throw signInA.error;

  clientB = createClient(url, anonKey, { auth: { persistSession: false } });
  const signInB = await clientB.auth.signInWithPassword({ email: emailB, password });
  if (signInB.error) throw signInB.error;
});

afterAll(async () => {
  await admin.from("restaurants").delete().in("id", [restaurantAId, restaurantBId]);
  if (userAId) await admin.auth.admin.deleteUser(userAId);
  if (userBId) await admin.auth.admin.deleteUser(userBId);
});

describe("restaurant_members RLS (owner scoping)", () => {
  it("owner A sees only their own membership row, not owner B's", async () => {
    const { data, error } = await clientA.from("restaurant_members").select("restaurant_id, user_id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].restaurant_id).toBe(restaurantAId);
    expect(data![0].user_id).toBe(userAId);
  });

  it("owner B sees only their own membership row, not owner A's", async () => {
    const { data, error } = await clientB.from("restaurant_members").select("restaurant_id, user_id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0].restaurant_id).toBe(restaurantBId);
  });

  it("anon (no session) cannot select restaurant_members at all — no table grant", async () => {
    const anon = createClient(url, anonKey, { auth: { persistSession: false } });
    const { data, error } = await anon.from("restaurant_members").select("restaurant_id");
    expect(data).toBeNull();
    expect(error).not.toBeNull();
    // 42501 = insufficient_privilege — anon has no SELECT grant on this table.
    expect(error!.code).toBe("42501");
  });
});

describe("fetchMemberships (src/lib/admin-auth.ts) against the real signed-in client", () => {
  it("owner A's memberships resolve to exactly restaurant A, with the joined name", async () => {
    const memberships = await fetchMemberships(clientA, userAId);
    expect(memberships).toEqual([
      { restaurantId: restaurantAId, restaurantName: "Admin Auth Test A", role: "owner" },
    ]);
  });

  it("owner B's memberships resolve to exactly restaurant B", async () => {
    const memberships = await fetchMemberships(clientB, userBId);
    expect(memberships).toEqual([
      { restaurantId: restaurantBId, restaurantName: "Admin Auth Test B", role: "owner" },
    ]);
  });

  it("passing owner B's user id through owner A's client returns nothing (RLS scopes to the caller's own session, not the queried user_id)", async () => {
    const memberships = await fetchMemberships(clientA, userBId);
    expect(memberships).toEqual([]);
  });
});
