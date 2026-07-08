// LOCAL DEV ONLY. Seeds one pre-paired kiosk + one pre-paired KDS device for
// Demo Burger so the demo URLs (/kiosk/demo-burger, /kds/demo-burger) work
// out of the box (Task 11). NEVER run against anything but a local Supabase
// instance.
//
// How the demo URLs keep working with NO manual pairing step (see
// task-11-report.md): these two devices are created already `status=paired`
// (no pairing code needed). In DEV ONLY, the kiosk/KDS device gates call a
// dev-only route handler (/api/devices/dev-pair, which 404s in production)
// that mints a device token for the seeded paired device of that kind, and
// stashes it in localStorage — so a fresh browser at the demo URL pairs
// itself automatically. A real production build has no such path: every
// device must be paired with a real one-time code.
//
// Idempotent: re-run after `supabase db reset` (only creates the devices if
// missing). Run via: npm run seed:devices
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

if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(url)) {
  console.error(
    `Refusing to run: NEXT_PUBLIC_SUPABASE_URL ("${url}") doesn't look like a local Supabase instance.`
  );
  process.exit(1);
}

const DEMO_RESTAURANT_SLUG = "demo-burger";
const SEED_DEVICES = [
  { kind: "kiosk" as const, name: "Demo Kiosk" },
  { kind: "kds" as const, name: "Demo Køkken" },
];

const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false } });

async function main() {
  const { data: restaurant, error: restaurantError } = await admin
    .from("restaurants")
    .select("id, name")
    .eq("slug", DEMO_RESTAURANT_SLUG)
    .single();

  if (restaurantError || !restaurant) {
    console.error(
      `Demo Burger (slug "${DEMO_RESTAURANT_SLUG}") not found — run \`npx supabase db reset\` first.`
    );
    process.exit(1);
  }

  for (const seed of SEED_DEVICES) {
    const { data: existing, error: lookupError } = await admin
      .from("devices")
      .select("id, status")
      .eq("restaurant_id", restaurant.id)
      .eq("kind", seed.kind)
      .eq("name", seed.name)
      .maybeSingle();

    if (lookupError) throw lookupError;

    if (existing) {
      console.log(
        `Device "${seed.name}" (${seed.kind}) already exists (${existing.id}, ${existing.status}) — skipping.`
      );
      continue;
    }

    const { data: created, error: insertError } = await admin
      .from("devices")
      .insert({
        restaurant_id: restaurant.id,
        kind: seed.kind,
        name: seed.name,
        status: "paired",
        paired_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (insertError || !created) throw insertError ?? new Error("insert failed");
    console.log(`Created pre-paired ${seed.kind} "${seed.name}" (${created.id}).`);
  }

  console.log(
    `\nDemo devices ready for ${restaurant.name}. In dev, ${DEMO_RESTAURANT_SLUG}'s ` +
      "kiosk/KDS pages auto-pair against these (no code needed)."
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
