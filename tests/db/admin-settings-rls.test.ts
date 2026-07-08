import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Task 10: proves migration 20260708090000_owner_restaurant_settings_write.sql
// — owner-only UPDATE on `restaurants` (name + settings), staff/cross-tenant/
// anon all denied, and the write is column-scoped (slug/active unreachable
// via the Data API even for an owner). Same "restaurant A / restaurant B,
// owner A / owner B" cross-tenant shape as tests/db/admin-menu-rls.test.ts,
// plus a staff member on restaurant A.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const admin: SupabaseClient = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
const anon: SupabaseClient = createClient(url, anonKey, { auth: { persistSession: false } });

const runId = Date.now().toString(36);
const ownerAEmail = `admin-settings-rls-${runId}-owner-a@example.com`;
const ownerBEmail = `admin-settings-rls-${runId}-owner-b@example.com`;
const staffAEmail = `admin-settings-rls-${runId}-staff-a@example.com`;
const password = "test-password-1234";

let restaurantAId: string;
let restaurantBId: string;
let ownerAUserId: string;
let ownerBUserId: string;
let staffAUserId: string;
let ownerAClient: SupabaseClient;
let ownerBClient: SupabaseClient;
let staffAClient: SupabaseClient;

function expectRlsDenied(result: { data: unknown; error: { code?: string; message?: string } | null }) {
  expect(result.data).toBeNull();
  expect(result.error).not.toBeNull();
}

beforeAll(async () => {
  const { data: restaurantA, error: rAErr } = await admin
    .from("restaurants")
    .insert({ slug: `admin-settings-rls-a-${runId}`, name: "Settings RLS Test A", active: true })
    .select("id")
    .single();
  if (rAErr) throw rAErr;
  restaurantAId = restaurantA.id;

  const { data: restaurantB, error: rBErr } = await admin
    .from("restaurants")
    .insert({ slug: `admin-settings-rls-b-${runId}`, name: "Settings RLS Test B", active: true })
    .select("id")
    .single();
  if (rBErr) throw rBErr;
  restaurantBId = restaurantB.id;

  const { data: ownerA, error: oAErr } = await admin.auth.admin.createUser({
    email: ownerAEmail,
    password,
    email_confirm: true,
  });
  if (oAErr) throw oAErr;
  ownerAUserId = ownerA.user.id;

  const { data: ownerB, error: oBErr } = await admin.auth.admin.createUser({
    email: ownerBEmail,
    password,
    email_confirm: true,
  });
  if (oBErr) throw oBErr;
  ownerBUserId = ownerB.user.id;

  const { data: staffA, error: sAErr } = await admin.auth.admin.createUser({
    email: staffAEmail,
    password,
    email_confirm: true,
  });
  if (sAErr) throw sAErr;
  staffAUserId = staffA.user.id;

  const { error: memOwnerAErr } = await admin
    .from("restaurant_members")
    .insert({ restaurant_id: restaurantAId, user_id: ownerAUserId, role: "owner" });
  if (memOwnerAErr) throw memOwnerAErr;

  const { error: memOwnerBErr } = await admin
    .from("restaurant_members")
    .insert({ restaurant_id: restaurantBId, user_id: ownerBUserId, role: "owner" });
  if (memOwnerBErr) throw memOwnerBErr;

  const { error: memStaffAErr } = await admin
    .from("restaurant_members")
    .insert({ restaurant_id: restaurantAId, user_id: staffAUserId, role: "staff" });
  if (memStaffAErr) throw memStaffAErr;

  ownerAClient = createClient(url, anonKey, { auth: { persistSession: false } });
  const signInOwnerA = await ownerAClient.auth.signInWithPassword({ email: ownerAEmail, password });
  if (signInOwnerA.error) throw signInOwnerA.error;

  ownerBClient = createClient(url, anonKey, { auth: { persistSession: false } });
  const signInOwnerB = await ownerBClient.auth.signInWithPassword({ email: ownerBEmail, password });
  if (signInOwnerB.error) throw signInOwnerB.error;

  staffAClient = createClient(url, anonKey, { auth: { persistSession: false } });
  const signInStaffA = await staffAClient.auth.signInWithPassword({ email: staffAEmail, password });
  if (signInStaffA.error) throw signInStaffA.error;
});

afterAll(async () => {
  await admin.from("restaurants").delete().in("id", [restaurantAId, restaurantBId]);
  if (ownerAUserId) await admin.auth.admin.deleteUser(ownerAUserId);
  if (ownerBUserId) await admin.auth.admin.deleteUser(ownerBUserId);
  if (staffAUserId) await admin.auth.admin.deleteUser(staffAUserId);
});

describe("restaurants UPDATE RLS (owner-only, Task 10)", () => {
  it("owner A can update their own restaurant's name and settings", async () => {
    const updated = await ownerAClient
      .from("restaurants")
      .update({ name: "Settings RLS Test A (renamed)", settings: { welcome_text: "Velkommen!" } })
      .eq("id", restaurantAId)
      .select("name, settings")
      .single();

    expect(updated.error).toBeNull();
    expect(updated.data!.name).toBe("Settings RLS Test A (renamed)");
    expect(updated.data!.settings).toEqual({ welcome_text: "Velkommen!" });
  });

  it("staff on restaurant A CANNOT update restaurant A's settings", async () => {
    const result = await staffAClient
      .from("restaurants")
      .update({ name: "Hacked by staff" })
      .eq("id", restaurantAId)
      .select();

    // RLS's `using` clause excludes non-owner rows entirely — 0 rows
    // matched, no error (same "silent filter" shape as the Task 9 RLS
    // tests' cross-tenant update case).
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
    const row = await admin.from("restaurants").select("name").eq("id", restaurantAId).single();
    expect(row.data!.name).not.toBe("Hacked by staff");
  });

  it("owner B (cross-tenant) CANNOT update restaurant A's settings", async () => {
    const result = await ownerBClient
      .from("restaurants")
      .update({ name: "Hacked by owner B" })
      .eq("id", restaurantAId)
      .select();

    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
    const row = await admin.from("restaurants").select("name").eq("id", restaurantAId).single();
    expect(row.data!.name).not.toBe("Hacked by owner B");
  });

  it("anon CANNOT update any restaurant's settings", async () => {
    const result = await anon
      .from("restaurants")
      .update({ name: "Hacked by anon" })
      .eq("id", restaurantAId)
      .select();

    expectRlsDenied(result);
    expect(result.error!.code).toBe("42501");
  });

  it("owner A CANNOT update slug or active via the Data API (column-scoped grant)", async () => {
    const result = await ownerAClient
      .from("restaurants")
      .update({ slug: "hacked-slug" })
      .eq("id", restaurantAId)
      .select();

    expectRlsDenied(result);
    expect(result.error!.code).toBe("42501"); // insufficient_privilege on the column grant

    const result2 = await ownerAClient
      .from("restaurants")
      .update({ active: false })
      .eq("id", restaurantAId)
      .select();

    expectRlsDenied(result2);
    expect(result2.error!.code).toBe("42501");
  });
});
