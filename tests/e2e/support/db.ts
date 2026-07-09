import "./env";
import { createClient } from "@supabase/supabase-js";

// Service-role client for e2e-only DB ASSERTIONS (never used by app code —
// see AGENTS/task-13-brief invariant: "no service-role key client-reachable
// ... a service-role db helper for e2e assertions is fine but keep it
// server/test-only"). This file lives under tests/e2e/, imported only by
// Playwright specs which run in Node, never bundled into the app.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY — is .env.local present (npx supabase start)?"
  );
}

if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(url)) {
  throw new Error(
    `Refusing to run e2e DB assertions against a non-local Supabase URL ("${url}").`
  );
}

export const serviceRoleClient = createClient(url, serviceRoleKey, {
  auth: { persistSession: false },
});

export const DEMO_RESTAURANT_SLUG = "demo-burger";

export async function getDemoRestaurantId(): Promise<string> {
  const { data, error } = await serviceRoleClient
    .from("restaurants")
    .select("id")
    .eq("slug", DEMO_RESTAURANT_SLUG)
    .single();
  if (error || !data) {
    throw new Error(
      `Demo Burger not found — run \`npx supabase db reset\` and \`npm run seed:devices\` first.`
    );
  }
  return data.id as string;
}

export async function getOrderByNumber(restaurantId: string, orderNumber: number) {
  // Today's counter always starts fresh in a clean demo DB, but order
  // numbers reset daily per restaurant (Task 4) so this is scoped to
  // restaurant + number, newest first, in case a stale row from an earlier
  // manual test run shares the number.
  const { data, error } = await serviceRoleClient
    .from("orders")
    .select("id, order_number, status, type, total_ore, created_at")
    .eq("restaurant_id", restaurantId)
    .eq("order_number", orderNumber)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getOrderItemsWithModifications(orderId: string) {
  const { data, error } = await serviceRoleClient
    .from("order_items")
    .select(
      "id, name_snapshot, quantity, unit_price_ore, order_item_modifications(kind, name_snapshot, price_delta_ore)"
    )
    .eq("order_id", orderId);
  if (error) throw error;
  return data;
}

export async function setItemActive(restaurantId: string, itemNameDa: string, active: boolean) {
  // Kept as a resilient cleanup path (used in `finally` blocks) — reads by
  // name since specs don't always have the item's id handy after driving
  // the toggle purely through the admin UI.
  const { data: items, error: findError } = await serviceRoleClient
    .from("items")
    .select("id, name")
    .eq("restaurant_id", restaurantId);
  if (findError) throw findError;
  const match = (items ?? []).find(
    (item) => (item.name as { da?: string })?.da === itemNameDa
  );
  if (!match) return;
  const { error } = await serviceRoleClient
    .from("items")
    .update({ active })
    .eq("id", match.id);
  if (error) throw error;
}
