// LOCAL DEV ONLY. Creates a demo owner login for the admin dashboard:
// ejer@demoburger.dk / demo1234, with an owner membership on Demo Burger.
// NEVER run this against anything but a local Supabase instance — it
// creates a real auth user with a well-known, public password.
//
// Why a script and not supabase/seed.sql (Task 8 brief, part 5): seeding
// supabase/seed.sql runs as plain SQL during `db reset`, but inserting
// directly into auth.users/auth.identities is not a documented, stable
// Supabase interface — the bcrypt hashing details, aud/role/instance_id
// columns, and identity-linking rows aren't covered anywhere in Supabase's
// own seeding docs (checked: supabase.com/docs/guides/local-development/
// seeding-your-database only covers plain application tables), so it could
// silently break across GoTrue versions. admin.auth.admin.createUser() is
// the supported, documented way to create an auth user outside the normal
// sign-up flow, so this script runs it via the service-role key instead —
// the same trust boundary tests/db/*.test.ts already use for setup/teardown.
//
// Idempotent: safe to re-run after `supabase db reset` wipes the database
// (only creates the user/membership if missing) and safe to re-run with no
// changes if they already exist.
//
// Run via: npm run seed:admin
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: resolve(__dirname, "../.env.local") });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY — is .env.local present (npx supabase start)?"
  );
  process.exit(1);
}

// Guard against accidentally running this against a non-local project: the
// local Supabase API always serves on 127.0.0.1/localhost.
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(url)) {
  console.error(
    `Refusing to run: NEXT_PUBLIC_SUPABASE_URL ("${url}") doesn't look like a local Supabase instance. ` +
      "This script creates a well-known demo password — local dev only."
  );
  process.exit(1);
}

const DEMO_EMAIL = "ejer@demoburger.dk";
const DEMO_PASSWORD = "demo1234"; // LOCAL ONLY — never reuse this anywhere real.
const DEMO_RESTAURANT_SLUG = "demo-burger";

const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false } });

async function findUserByEmail(email: string) {
  // supabase-js's admin API has no getUserByEmail() — page through
  // listUsers() instead. Fine at local-dev user counts.
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((user) => user.email === email);
    if (found) return found;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

async function main() {
  const { data: restaurant, error: restaurantError } = await admin
    .from("restaurants")
    .select("id, name")
    .eq("slug", DEMO_RESTAURANT_SLUG)
    .single();

  if (restaurantError || !restaurant) {
    console.error(
      `Demo Burger (slug "${DEMO_RESTAURANT_SLUG}") not found — run \`npx supabase db reset\` ` +
        "(applies supabase/seed.sql) before seeding the admin user."
    );
    process.exit(1);
  }

  let user = await findUserByEmail(DEMO_EMAIL);

  if (user) {
    console.log(`User ${DEMO_EMAIL} already exists (${user.id}) — skipping creation.`);
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
      email_confirm: true,
    });
    if (error || !data.user) {
      console.error("Failed to create the demo owner user:", error);
      process.exit(1);
    }
    user = data.user;
    console.log(`Created user ${DEMO_EMAIL} (${user.id}).`);
  }

  const { data: existingMembership, error: membershipLookupError } = await admin
    .from("restaurant_members")
    .select("id")
    .eq("restaurant_id", restaurant.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipLookupError) throw membershipLookupError;

  if (existingMembership) {
    console.log(`Owner membership already exists for ${DEMO_EMAIL} on ${restaurant.name} — nothing to do.`);
  } else {
    const { error: insertError } = await admin
      .from("restaurant_members")
      .insert({ restaurant_id: restaurant.id, user_id: user.id, role: "owner" });
    if (insertError) throw insertError;
    console.log(`Added owner membership for ${DEMO_EMAIL} on ${restaurant.name}.`);
  }

  console.log(`\nDemo admin login ready: ${DEMO_EMAIL} / ${DEMO_PASSWORD} (local only).`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
