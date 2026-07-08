import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Clients are built from env vars loaded by tests/setup/db-env.ts.
// Do NOT import src/lib/supabase/admin.ts here — it uses `import "server-only"`.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const admin: SupabaseClient = createClient(url, serviceRoleKey, {
  auth: { persistSession: false },
});
const anon: SupabaseClient = createClient(url, anonKey, {
  auth: { persistSession: false },
});

// Same "restaurant A / restaurant B, owner A / owner B" cross-tenant shape
// as tests/db/admin-auth.test.ts — proves the Task 9 migration's new
// member-write policies both ALLOW a member to write their own restaurant's
// menu and DENY them writing another restaurant's, for every table touched.
const runId = Date.now().toString(36);

const emailA = `admin-menu-rls-${runId}-a@example.com`;
const emailB = `admin-menu-rls-${runId}-b@example.com`;
const password = "test-password-1234";

type Fixture = {
  restaurantId: string;
  categoryId: string;
  itemId: string;
  ingredientId: string;
  optionGroupId: string;
  optionId: string;
};

let restaurantAId: string;
let restaurantBId: string;
let userAId: string;
let userBId: string;
let clientA: SupabaseClient; // signed in as owner of restaurant A
let clientB: SupabaseClient; // signed in as owner of restaurant B
let fxA: Fixture;
let fxB: Fixture;

async function seedMenu(restaurantId: string, tag: string): Promise<Fixture> {
  const { data: category, error: catErr } = await admin
    .from("categories")
    .insert({ restaurant_id: restaurantId, name: { da: `Kat ${tag}`, en: `Cat ${tag}` } })
    .select("id")
    .single();
  if (catErr) throw catErr;

  const { data: item, error: itemErr } = await admin
    .from("items")
    .insert({
      restaurant_id: restaurantId,
      category_id: category.id,
      name: { da: `Ret ${tag}`, en: `Dish ${tag}` },
      price_ore: 5000,
    })
    .select("id")
    .single();
  if (itemErr) throw itemErr;

  const { data: ingredient, error: ingErr } = await admin
    .from("ingredients")
    .insert({ restaurant_id: restaurantId, name: { da: `Ost ${tag}`, en: `Cheese ${tag}` } })
    .select("id")
    .single();
  if (ingErr) throw ingErr;

  const { data: group, error: groupErr } = await admin
    .from("option_groups")
    .insert({ item_id: item.id, name: { da: `Størrelse ${tag}`, en: `Size ${tag}` } })
    .select("id")
    .single();
  if (groupErr) throw groupErr;

  const { data: option, error: optErr } = await admin
    .from("options")
    .insert({ option_group_id: group.id, name: { da: "Normal", en: "Normal" } })
    .select("id")
    .single();
  if (optErr) throw optErr;

  return {
    restaurantId,
    categoryId: category.id,
    itemId: item.id,
    ingredientId: ingredient.id,
    optionGroupId: group.id,
    optionId: option.id,
  };
}

beforeAll(async () => {
  const { data: restaurantA, error: rAErr } = await admin
    .from("restaurants")
    .insert({ slug: `admin-menu-rls-a-${runId}`, name: "Admin Menu RLS Test A", active: true })
    .select("id")
    .single();
  if (rAErr) throw rAErr;
  restaurantAId = restaurantA.id;

  const { data: restaurantB, error: rBErr } = await admin
    .from("restaurants")
    .insert({ slug: `admin-menu-rls-b-${runId}`, name: "Admin Menu RLS Test B", active: true })
    .select("id")
    .single();
  if (rBErr) throw rBErr;
  restaurantBId = restaurantB.id;

  fxA = await seedMenu(restaurantAId, "A");
  fxB = await seedMenu(restaurantBId, "B");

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

function expectRlsDenied(result: { data: unknown; error: { code?: string; message?: string } | null }) {
  expect(result.data).toBeNull();
  expect(result.error).not.toBeNull();
}

describe("categories write RLS", () => {
  it("member A can insert/update/deactivate a category in their own restaurant", async () => {
    const inserted = await clientA
      .from("categories")
      .insert({ restaurant_id: restaurantAId, name: { da: "Ny kategori", en: "New category" } })
      .select("id")
      .single();
    expect(inserted.error).toBeNull();

    const updated = await clientA
      .from("categories")
      .update({ active: false })
      .eq("id", inserted.data!.id)
      .select("active")
      .single();
    expect(updated.error).toBeNull();
    expect(updated.data!.active).toBe(false);
  });

  it("member A cannot insert a category into restaurant B", async () => {
    const result = await clientA
      .from("categories")
      .insert({ restaurant_id: restaurantBId, name: { da: "Hacket", en: "Hacked" } })
      .select();
    expectRlsDenied(result);
  });

  it("member A cannot update restaurant B's category", async () => {
    const result = await clientA
      .from("categories")
      .update({ name: { da: "Hacket", en: "Hacked" } })
      .eq("id", fxB.categoryId)
      .select();
    // RLS silently filters (no matching row) rather than raising -- 0 rows
    // updated, no error. Assert the row is actually untouched.
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
    const { data: row } = await admin.from("categories").select("name").eq("id", fxB.categoryId).single();
    expect(row!.name.da).toBe("Kat B");
  });

  it("anon still cannot write categories at all (regression pin)", async () => {
    const result = await anon
      .from("categories")
      .insert({ restaurant_id: restaurantAId, name: { da: "Hacket", en: "Hacked" } })
      .select();
    expectRlsDenied(result);
    expect(result.error!.code).toBe("42501");
  });
});

describe("items write RLS (incl. the sold-out toggle)", () => {
  it("member A can create an item and toggle active in their own restaurant", async () => {
    const inserted = await clientA
      .from("items")
      .insert({
        restaurant_id: restaurantAId,
        category_id: fxA.categoryId,
        name: { da: "Ny ret", en: "New dish" },
        price_ore: 4200,
      })
      .select("id, active")
      .single();
    expect(inserted.error).toBeNull();
    expect(inserted.data!.active).toBe(true);

    const toggled = await clientA
      .from("items")
      .update({ active: false })
      .eq("id", inserted.data!.id)
      .select("active")
      .single();
    expect(toggled.error).toBeNull();
    expect(toggled.data!.active).toBe(false);
  });

  it("member A cannot insert an item into restaurant B's category", async () => {
    const result = await clientA
      .from("items")
      .insert({
        restaurant_id: restaurantBId,
        category_id: fxB.categoryId,
        name: { da: "Hacket", en: "Hacked" },
        price_ore: 100,
      })
      .select();
    expectRlsDenied(result);
  });

  it("member A cannot toggle restaurant B's item active state", async () => {
    const result = await clientA.from("items").update({ active: false }).eq("id", fxB.itemId).select();
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
    const { data: row } = await admin.from("items").select("active").eq("id", fxB.itemId).single();
    expect(row!.active).toBe(true);
  });

  // -- Task 9 review I1: item<->category same-restaurant integrity ---------
  // The reviewer live-reproduced re-parenting one's OWN item into ANOTHER
  // restaurant's category: members_write_items only checks items.restaurant_id
  // and FK-existence checks bypass RLS on the referenced table, so nothing
  // stopped a category_id pointing across restaurants (silently orphaning
  // the item from its own kiosk). The composite FK added by the fix
  // migration must reject both the update and the insert form at the
  // database layer, regardless of write path.

  it("I1: member A cannot re-parent their own item into restaurant B's category", async () => {
    const result = await clientA
      .from("items")
      .update({ category_id: fxB.categoryId })
      .eq("id", fxA.itemId)
      .eq("restaurant_id", restaurantAId)
      .select();
    expect(result.error).not.toBeNull();

    const { data: row } = await admin.from("items").select("category_id").eq("id", fxA.itemId).single();
    expect(row!.category_id).toBe(fxA.categoryId); // untouched
  });

  it("I1: member A cannot create an item in their own restaurant with restaurant B's category", async () => {
    const result = await clientA
      .from("items")
      .insert({
        restaurant_id: restaurantAId, // A's own restaurant — passes RLS
        category_id: fxB.categoryId, // but B's category — must be rejected
        name: { da: "Forældreløs", en: "Orphan" },
        price_ore: 100,
      })
      .select();
    expect(result.data).toBeNull();
    expect(result.error).not.toBeNull();
  });

  it("anon still cannot write items (regression pin, extends the existing items-only check)", async () => {
    const result = await anon
      .from("items")
      .update({ active: false })
      .eq("id", fxA.itemId)
      .select();
    expectRlsDenied(result);
    expect(result.error!.code).toBe("42501");
  });
});

describe("ingredients write RLS", () => {
  it("member A can create and delete an ingredient in their own restaurant", async () => {
    const inserted = await clientA
      .from("ingredients")
      .insert({ restaurant_id: restaurantAId, name: { da: "Chili", en: "Chili" }, extra_price_ore: 500 })
      .select("id")
      .single();
    expect(inserted.error).toBeNull();

    const deleted = await clientA.from("ingredients").delete().eq("id", inserted.data!.id).select();
    expect(deleted.error).toBeNull();
    expect(deleted.data).toHaveLength(1);
  });

  it("member A cannot insert an ingredient into restaurant B", async () => {
    const result = await clientA
      .from("ingredients")
      .insert({ restaurant_id: restaurantBId, name: { da: "Hacket", en: "Hacked" } })
      .select();
    expectRlsDenied(result);
  });

  it("member A cannot delete restaurant B's ingredient", async () => {
    const result = await clientA.from("ingredients").delete().eq("id", fxB.ingredientId).select();
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
    const { data: row } = await admin.from("ingredients").select("id").eq("id", fxB.ingredientId).maybeSingle();
    expect(row).not.toBeNull();
  });

  it("anon still cannot write ingredients (regression pin)", async () => {
    const result = await anon
      .from("ingredients")
      .insert({ restaurant_id: restaurantAId, name: { da: "Hacket", en: "Hacked" } })
      .select();
    expectRlsDenied(result);
    expect(result.error!.code).toBe("42501");
  });
});

describe("item_ingredients write RLS", () => {
  it("member A can link their own ingredient to their own item", async () => {
    const linked = await clientA
      .from("item_ingredients")
      .insert({ item_id: fxA.itemId, ingredient_id: fxA.ingredientId, default_included: true })
      .select();
    expect(linked.error).toBeNull();
  });

  it("member A cannot link restaurant B's ingredient to their own item", async () => {
    const result = await clientA
      .from("item_ingredients")
      .insert({ item_id: fxA.itemId, ingredient_id: fxB.ingredientId })
      .select();
    expectRlsDenied(result);
  });

  it("member A cannot link an ingredient to restaurant B's item", async () => {
    const result = await clientA
      .from("item_ingredients")
      .insert({ item_id: fxB.itemId, ingredient_id: fxA.ingredientId })
      .select();
    expectRlsDenied(result);
  });

  it("anon still cannot write item_ingredients (regression pin)", async () => {
    const result = await anon
      .from("item_ingredients")
      .insert({ item_id: fxA.itemId, ingredient_id: fxA.ingredientId })
      .select();
    expectRlsDenied(result);
    expect(result.error!.code).toBe("42501");
  });
});

describe("option_groups write RLS", () => {
  it("member A can create and delete an option group on their own item", async () => {
    const inserted = await clientA
      .from("option_groups")
      .insert({ item_id: fxA.itemId, name: { da: "Ny gruppe", en: "New group" } })
      .select("id")
      .single();
    expect(inserted.error).toBeNull();

    const deleted = await clientA.from("option_groups").delete().eq("id", inserted.data!.id).select();
    expect(deleted.error).toBeNull();
    expect(deleted.data).toHaveLength(1);
  });

  it("member A cannot create an option group on restaurant B's item", async () => {
    const result = await clientA
      .from("option_groups")
      .insert({ item_id: fxB.itemId, name: { da: "Hacket", en: "Hacked" } })
      .select();
    expectRlsDenied(result);
  });

  it("member A cannot delete restaurant B's option group", async () => {
    const result = await clientA.from("option_groups").delete().eq("id", fxB.optionGroupId).select();
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
  });

  it("anon still cannot write option_groups (regression pin)", async () => {
    const result = await anon
      .from("option_groups")
      .insert({ item_id: fxA.itemId, name: { da: "Hacket", en: "Hacked" } })
      .select();
    expectRlsDenied(result);
    expect(result.error!.code).toBe("42501");
  });
});

describe("options write RLS", () => {
  it("member A can create and delete an option on their own group", async () => {
    const inserted = await clientA
      .from("options")
      .insert({ option_group_id: fxA.optionGroupId, name: { da: "Stor", en: "Large" }, price_delta_ore: 500 })
      .select("id")
      .single();
    expect(inserted.error).toBeNull();

    const deleted = await clientA.from("options").delete().eq("id", inserted.data!.id).select();
    expect(deleted.error).toBeNull();
    expect(deleted.data).toHaveLength(1);
  });

  it("member A cannot create an option on restaurant B's group", async () => {
    const result = await clientA
      .from("options")
      .insert({ option_group_id: fxB.optionGroupId, name: { da: "Hacket", en: "Hacked" } })
      .select();
    expectRlsDenied(result);
  });

  it("member A cannot set restaurant B's option as default", async () => {
    const result = await clientA.from("options").update({ is_default: true }).eq("id", fxB.optionId).select();
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
    const { data: row } = await admin.from("options").select("is_default").eq("id", fxB.optionId).single();
    expect(row!.is_default).toBe(false);
  });

  it("anon still cannot write options (regression pin)", async () => {
    const result = await anon
      .from("options")
      .insert({ option_group_id: fxA.optionGroupId, name: { da: "Hacket", en: "Hacked" } })
      .select();
    expectRlsDenied(result);
    expect(result.error!.code).toBe("42501");
  });
});

describe("no new anon read/write surface on restaurants", () => {
  it("anon still cannot insert/update/delete restaurants", async () => {
    const inserted = await anon
      .from("restaurants")
      .insert({ slug: `hacked-${runId}`, name: "Hacked" })
      .select();
    expectRlsDenied(inserted);

    const updated = await anon.from("restaurants").update({ name: "Hacked" }).eq("id", restaurantAId).select();
    expectRlsDenied(updated);

    const deleted = await anon.from("restaurants").delete().eq("id", restaurantAId).select();
    expectRlsDenied(deleted);
  });

  it("member A (authenticated) still cannot insert or delete restaurants — no such policy exists", async () => {
    const inserted = await clientA
      .from("restaurants")
      .insert({ slug: `member-a-hacked-${runId}`, name: "Hacked" })
      .select();
    expectRlsDenied(inserted);

    const deleted = await clientA.from("restaurants").delete().eq("id", restaurantAId).select();
    expectRlsDenied(deleted);
  });

  // Superseded by Task 10 (migration 20260708090000_owner_restaurant_settings_write.sql):
  // an owner CAN now update their own restaurant's name/settings — this
  // fixture's clientA is signed in as restaurant A's owner. See
  // tests/db/admin-settings-rls.test.ts for the full owner/staff/
  // cross-tenant/column-scope matrix; this is just a regression pin that
  // Task 9's write-access migration didn't accidentally grant anything wider.
  it("member A (owner) CAN update restaurant A's name (Task 10), but restaurant B remains out of reach", async () => {
    const updated = await clientA
      .from("restaurants")
      .update({ name: "Renamed by owner A" })
      .eq("id", restaurantAId)
      .select("name")
      .single();
    expect(updated.error).toBeNull();
    expect(updated.data!.name).toBe("Renamed by owner A");

    const crossTenant = await clientA
      .from("restaurants")
      .update({ name: "Hacked B" })
      .eq("id", restaurantBId)
      .select();
    expect(crossTenant.error).toBeNull();
    expect(crossTenant.data).toEqual([]);
  });
});
