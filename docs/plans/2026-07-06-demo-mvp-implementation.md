# Demo MVP Implementation Plan (Kiosk → KDS)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A demoable multi-tenant kiosk: customer orders on `/kiosk/demo-burger` (Danish/English, ingredient customization, mock payment) and the order appears live on `/kds/demo-burger` with a sound.

**Architecture:** One Next.js App Router app with two surfaces for now (`/kiosk/[slug]`, `/kds/[slug]`) backed by Supabase Postgres. Menu tables are publicly readable (RLS-scoped to active restaurants); order creation happens ONLY through a `SECURITY DEFINER` Postgres function that recomputes prices server-side; the KDS authenticates with a device token exchanged for a restaurant-scoped JWT, and RLS keys every order row to `restaurant_id`.

**Tech Stack:** Next.js 15 (App Router, TS strict), Tailwind CSS, @supabase/supabase-js v2, zustand, zod, jose (JWT signing), Vitest (unit + DB integration tests), Playwright (e2e), Supabase CLI (local stack, requires Docker).

## Global Constraints

- All prices are **integer øre** (`price_ore`), never floats. Display via `formatOre()` → `"49,00 kr."`.
- **RLS enabled on every table.** No table without a policy decision.
- The **service-role key never reaches client code** — server-only (`src/lib/supabase/admin.ts`, route handlers).
- Order totals are computed **only** in the `create_order` Postgres function. Client-side totals are display-only.
- All kiosk-visible text goes through the i18n dictionary (`da` default, `en` toggle). Menu content uses `{da,en}` jsonb via `pickText()`.
- Restaurant slugs: `^[a-z0-9-]+$`. Demo tenant slug: `demo-burger`. RLS-isolation test tenant: `testaurant`.
- TypeScript `strict: true`. Zod-validate every route-handler body.
- Commit after every green test cycle. Commit messages end with `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.
- Prereq: Docker running for `supabase start`. If Docker is unavailable, stop and ask the user (hosted Supabase is the fallback and needs their account).

## File Structure (end state of this plan)

```
kiosk skærm/
├── docs/                          # user-facing docs (exists)
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   ├── 0001_menu_schema.sql   # restaurants + menu tables + public-read RLS
│   │   ├── 0002_orders.sql        # orders tables, RLS, create_order RPC
│   │   └── 0003_devices.sql       # devices table, device RLS on orders, advance_order_status
│   └── seed.sql                   # Demo Burger + Testaurant + demo devices
├── src/
│   ├── app/
│   │   ├── api/device/session/route.ts   # device token → scoped JWT
│   │   ├── kiosk/[slug]/page.tsx         # server: fetch menu → <KioskApp/>
│   │   └── kds/[slug]/page.tsx           # client board
│   ├── components/kiosk/          # KioskApp, StartScreen, OrderTypeScreen, MenuScreen,
│   │                              # ItemModal, BasketScreen, CheckoutScreen, ConfirmationScreen
│   ├── components/kds/            # KdsBoard, OrderCard, PairScreen
│   ├── lib/
│   │   ├── supabase/client.ts     # browser anon client
│   │   ├── supabase/admin.ts      # server-only service-role client
│   │   ├── supabase/device.ts     # client bound to a device JWT (incl. realtime auth)
│   │   ├── i18n.ts                # Locale, dict, t(), pickText()
│   │   ├── money.ts               # formatOre
│   │   ├── basket.ts              # zustand store (pure logic, unit-tested)
│   │   ├── menu-types.ts          # Menu/Item/Ingredient TS types + fetchMenu()
│   │   └── payments/provider.ts   # PaymentProvider interface + MockPaymentProvider
│   └── hooks/useIdleReset.ts
├── tests/
│   ├── unit/ (money, basket, i18n)
│   ├── db/   (menu-rls, create-order, device-session — hit local Supabase)
│   └── e2e/kiosk-to-kds.spec.ts
├── vitest.config.ts / playwright.config.ts
└── .env.local                     # local supabase URL/keys (gitignored)
```

---

### Task 1: Scaffold Next.js + test tooling

**Files:** Create the Next.js app in-place; add Vitest; `.env.local.example`.

**Interfaces produced:** `npm run dev`, `npm test` (Vitest), Tailwind working, git repo with initial commit.

- [ ] **Step 1: Scaffold in-place** (create-next-app refuses non-empty dirs; docs/ must be moved aside)

```bash
cd "/Users/bamsefar/Desktop/kiosk skærm"
mv docs /tmp/kiosk-docs-tmp
npx create-next-app@latest . --ts --tailwind --eslint --app --src-dir --no-import-alias --use-npm --yes
mv /tmp/kiosk-docs-tmp docs
```

- [ ] **Step 2: Add deps**

```bash
npm i @supabase/supabase-js zustand zod jose
npm i -D vitest @vitest/coverage-v8 dotenv @playwright/test
```

- [ ] **Step 3: `vitest.config.ts`** — two projects: `unit` (`tests/unit/**`), `db` (`tests/db/**`, loads `.env.local` via dotenv, `testTimeout: 20000`). Add scripts: `"test": "vitest run --project unit"`, `"test:db": "vitest run --project db"`.

- [ ] **Step 4: Smoke test** `tests/unit/smoke.test.ts` (`expect(1+1).toBe(2)`), run `npm test` → PASS.

- [ ] **Step 5: Commit** `chore: scaffold Next.js app with Vitest`

---

### Task 2: Supabase local stack + menu schema + public-read RLS

**Files:** Create `supabase/migrations/0001_menu_schema.sql`, `src/lib/supabase/{client,admin}.ts`, `tests/db/menu-rls.test.ts`, `.env.local`.

**Interfaces produced:** tables `restaurants, categories, items, ingredients, item_ingredients, option_groups, options`; anon can `select` menu rows only for `active` restaurants; env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`.

- [ ] **Step 1:** `npx supabase init` then `npx supabase start` (Docker required — see Global Constraints). Copy printed keys into `.env.local`; ensure `.env.local` is gitignored.

- [ ] **Step 2: Migration `0001_menu_schema.sql`**

```sql
create table restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  settings jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  name jsonb not null,                -- {"da":"Burgere","en":"Burgers"}
  sort_order int not null default 0,
  active boolean not null default true
);

create table items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  name jsonb not null,
  description jsonb not null default '{}'::jsonb,
  price_ore int not null check (price_ore >= 0),
  image_url text,
  sort_order int not null default 0,
  active boolean not null default true
);

create table ingredients (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  name jsonb not null,
  extra_price_ore int not null default 0 check (extra_price_ore >= 0)
);

create table item_ingredients (
  item_id uuid not null references items(id) on delete cascade,
  ingredient_id uuid not null references ingredients(id) on delete cascade,
  default_included boolean not null default true,
  removable boolean not null default true,
  addable_as_extra boolean not null default false,
  primary key (item_id, ingredient_id)
);

create table option_groups (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references items(id) on delete cascade,
  name jsonb not null,
  required boolean not null default true,
  sort_order int not null default 0
);

create table options (
  id uuid primary key default gen_random_uuid(),
  option_group_id uuid not null references option_groups(id) on delete cascade,
  name jsonb not null,
  price_delta_ore int not null default 0,
  is_default boolean not null default false,
  sort_order int not null default 0
);

alter table restaurants enable row level security;
alter table categories enable row level security;
alter table items enable row level security;
alter table ingredients enable row level security;
alter table item_ingredients enable row level security;
alter table option_groups enable row level security;
alter table options enable row level security;

create policy public_read_restaurants on restaurants for select using (active);
create policy public_read_categories on categories for select
  using (active and exists (select 1 from restaurants r where r.id = restaurant_id and r.active));
create policy public_read_items on items for select
  using (active and exists (select 1 from restaurants r where r.id = restaurant_id and r.active));
create policy public_read_ingredients on ingredients for select
  using (exists (select 1 from restaurants r where r.id = restaurant_id and r.active));
create policy public_read_item_ingredients on item_ingredients for select
  using (exists (select 1 from items i join restaurants r on r.id = i.restaurant_id
                 where i.id = item_id and i.active and r.active));
create policy public_read_option_groups on option_groups for select
  using (exists (select 1 from items i join restaurants r on r.id = i.restaurant_id
                 where i.id = item_id and i.active and r.active));
create policy public_read_options on options for select
  using (exists (select 1 from option_groups g join items i on i.id = g.item_id
                 join restaurants r on r.id = i.restaurant_id
                 where g.id = option_group_id and i.active and r.active));
```

- [ ] **Step 3: Supabase clients.** `src/lib/supabase/client.ts`:

```ts
import { createClient } from "@supabase/supabase-js";
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);
```

`src/lib/supabase/admin.ts` (server-only):

```ts
import "server-only";
import { createClient } from "@supabase/supabase-js";
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false } }
);
```

- [ ] **Step 4: Failing test `tests/db/menu-rls.test.ts`** — creates two restaurants via a service-role client (one `active=false`), then asserts an anon client sees only the active one's rows and that anon `insert` into `items` fails. (Test file constructs its own clients from env; do not import `server-only` modules in tests.)

- [ ] **Step 5:** `npx supabase db reset` then `npm run test:db` → PASS. **Commit** `feat: menu schema with public-read RLS`.

---

### Task 3: Orders schema + `create_order` RPC (server-side pricing)

**Files:** Create `supabase/migrations/0002_orders.sql`, `tests/db/create-order.test.ts`.

**Interfaces produced:** RPC callable by anon:
`create_order(p_restaurant_slug text, p_type order_type, p_idempotency_key uuid, p_lines jsonb) returns jsonb` → `{"order_id": uuid, "order_number": int, "total_ore": int}`.
Line shape (exactly what the kiosk sends in Task 9):
`{"item_id": uuid, "quantity": int, "removed_ingredient_ids": uuid[], "extra_ingredient_ids": uuid[], "option_ids": uuid[]}`.

- [ ] **Step 1: Migration `0002_orders.sql`**

```sql
create type order_type as enum ('dine_in','takeaway');
create type order_status as enum
  ('pending_payment','paid','in_progress','ready','completed','cancelled');

create table orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id),
  order_number int not null,
  type order_type not null,
  status order_status not null default 'paid',
  total_ore int not null check (total_ore >= 0),
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (restaurant_id, idempotency_key)
);
create index orders_board_idx on orders (restaurant_id, created_at desc);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  item_id uuid references items(id),
  name jsonb not null,
  unit_price_ore int not null,
  quantity int not null check (quantity > 0),
  line_total_ore int not null
);

create table order_item_modifications (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references order_items(id) on delete cascade,
  kind text not null check (kind in ('remove_ingredient','add_extra','option')),
  ref_id uuid,
  name jsonb not null,
  price_delta_ore int not null default 0
);

alter table orders enable row level security;
alter table order_items enable row level security;
alter table order_item_modifications enable row level security;
-- No public policies: inserts happen only inside create_order (security definer).
-- Device read/update policies arrive in migration 0003.

create or replace function create_order(
  p_restaurant_slug text, p_type order_type,
  p_idempotency_key uuid, p_lines jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_restaurant restaurants%rowtype;
  v_line jsonb; v_item items%rowtype;
  v_order_id uuid; v_order_number int;
  v_total_ore int := 0; v_line_total int; v_unit_price int;
  v_qty int; v_ing ingredients%rowtype; v_opt record;
  v_order_item_id uuid; v_existing orders%rowtype; v_id uuid;
begin
  select * into v_restaurant from restaurants where slug = p_restaurant_slug and active;
  if not found then raise exception 'RESTAURANT_NOT_FOUND'; end if;

  -- idempotency: return the existing order if this key was already used
  select * into v_existing from orders
    where restaurant_id = v_restaurant.id and idempotency_key = p_idempotency_key;
  if found then
    return jsonb_build_object('order_id', v_existing.id,
      'order_number', v_existing.order_number, 'total_ore', v_existing.total_ore);
  end if;

  if p_lines is null or jsonb_array_length(p_lines) = 0 then
    raise exception 'EMPTY_ORDER';
  end if;

  -- serialize daily numbering per restaurant+day
  perform pg_advisory_xact_lock(hashtext(v_restaurant.id::text || current_date::text));
  select coalesce(max(order_number), 0) + 1 into v_order_number
    from orders where restaurant_id = v_restaurant.id
    and created_at >= current_date and created_at < current_date + 1;

  insert into orders (restaurant_id, order_number, type, status, total_ore, idempotency_key)
  values (v_restaurant.id, v_order_number, p_type, 'paid', 0, p_idempotency_key)
  returning id into v_order_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_qty := coalesce((v_line->>'quantity')::int, 0);
    if v_qty < 1 or v_qty > 50 then raise exception 'BAD_QUANTITY'; end if;

    select * into v_item from items
      where id = (v_line->>'item_id')::uuid
        and restaurant_id = v_restaurant.id and active;
    if not found then raise exception 'ITEM_NOT_FOUND'; end if;

    v_unit_price := v_item.price_ore;

    insert into order_items (order_id, item_id, name, unit_price_ore, quantity, line_total_ore)
    values (v_order_id, v_item.id, v_item.name, v_item.price_ore, v_qty, 0)
    returning id into v_order_item_id;

    for v_id in select value::uuid from jsonb_array_elements_text(
                  coalesce(v_line->'removed_ingredient_ids','[]'::jsonb)) loop
      select ing.* into v_ing from ingredients ing
        join item_ingredients ii on ii.ingredient_id = ing.id
        where ing.id = v_id and ii.item_id = v_item.id
          and ii.default_included and ii.removable;
      if not found then raise exception 'BAD_REMOVAL'; end if;
      insert into order_item_modifications (order_item_id, kind, ref_id, name)
      values (v_order_item_id, 'remove_ingredient', v_ing.id, v_ing.name);
    end loop;

    for v_id in select value::uuid from jsonb_array_elements_text(
                  coalesce(v_line->'extra_ingredient_ids','[]'::jsonb)) loop
      select ing.* into v_ing from ingredients ing
        join item_ingredients ii on ii.ingredient_id = ing.id
        where ing.id = v_id and ii.item_id = v_item.id and ii.addable_as_extra;
      if not found then raise exception 'BAD_EXTRA'; end if;
      insert into order_item_modifications (order_item_id, kind, ref_id, name, price_delta_ore)
      values (v_order_item_id, 'add_extra', v_ing.id, v_ing.name, v_ing.extra_price_ore);
      v_unit_price := v_unit_price + v_ing.extra_price_ore;
    end loop;

    for v_opt in select o.* from options o
        join option_groups g on g.id = o.option_group_id
        where g.item_id = v_item.id
          and o.id in (select value::uuid from jsonb_array_elements_text(
                         coalesce(v_line->'option_ids','[]'::jsonb))) loop
      insert into order_item_modifications (order_item_id, kind, ref_id, name, price_delta_ore)
      values (v_order_item_id, 'option', v_opt.id, v_opt.name, v_opt.price_delta_ore);
      v_unit_price := v_unit_price + v_opt.price_delta_ore;
    end loop;
    -- reject option ids that didn't match this item
    if (select count(*) from jsonb_array_elements_text(coalesce(v_line->'option_ids','[]'::jsonb)))
       <> (select count(*) from order_item_modifications
           where order_item_id = v_order_item_id and kind = 'option') then
      raise exception 'BAD_OPTION';
    end if;

    v_line_total := v_unit_price * v_qty;
    update order_items set unit_price_ore = v_unit_price, line_total_ore = v_line_total
      where id = v_order_item_id;
    v_total_ore := v_total_ore + v_line_total;
  end loop;

  update orders set total_ore = v_total_ore where id = v_order_id;
  return jsonb_build_object('order_id', v_order_id,
    'order_number', v_order_number, 'total_ore', v_total_ore);
end $$;

revoke all on function create_order(text, order_type, uuid, jsonb) from public;
grant execute on function create_order(text, order_type, uuid, jsonb) to anon, authenticated;
```

- [ ] **Step 2: Failing tests `tests/db/create-order.test.ts`** (service client seeds a restaurant + item + removable ingredient + extra + option group in `beforeAll`; anon client calls the RPC). Cases:
  1. happy path → correct `total_ore` (base + extra + option, × qty) and `order_number = 1`
  2. same `idempotency_key` twice → same `order_id`, no second order row
  3. removing a non-removable ingredient → error `BAD_REMOVAL`
  4. inactive item → `ITEM_NOT_FOUND`
  5. option id from another item → `BAD_OPTION`
  6. two sequential orders → order_numbers 1, 2
  7. anon cannot `select` from `orders` directly (RLS blocks; returns empty/error)

- [ ] **Step 3:** `npx supabase db reset && npm run test:db` → PASS. **Commit** `feat: orders schema and create_order RPC with server-side pricing`.

---

### Task 4: Devices + scoped JWT session + KDS RLS

**Files:** Create `supabase/migrations/0003_devices.sql`, `src/app/api/device/session/route.ts`, `tests/db/device-session.test.ts`.

**Interfaces produced:**
- `POST /api/device/session` body `{"token": string}` → `200 {"access_token": string, "restaurant_id": uuid, "kind": "kiosk"|"kds", "expires_in": 43200}` or `401 {"error":"INVALID_DEVICE_TOKEN"}`.
- JWT claims: `{ sub: <device_id>, role: "authenticated", aud: "authenticated", restaurant_id, device_kind }`, HS256 with `SUPABASE_JWT_SECRET`, 12 h expiry.
- RPC `advance_order_status(p_order_id uuid, p_status order_status)` — only for device JWTs of the same restaurant; only forward transitions `paid→in_progress→ready→completed`.

- [ ] **Step 1: Migration `0003_devices.sql`**

```sql
create table devices (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  kind text not null check (kind in ('kiosk','kds')),
  name text not null,
  token_hash text not null unique,   -- sha256 hex of the device token
  active boolean not null default true,
  paired_at timestamptz not null default now()
);
alter table devices enable row level security;  -- no policies: service-role only

create policy device_read_orders on orders for select to authenticated
  using (restaurant_id = (auth.jwt()->>'restaurant_id')::uuid);
create policy device_read_order_items on order_items for select to authenticated
  using (exists (select 1 from orders o where o.id = order_id
                 and o.restaurant_id = (auth.jwt()->>'restaurant_id')::uuid));
create policy device_read_order_mods on order_item_modifications for select to authenticated
  using (exists (select 1 from order_items oi join orders o on o.id = oi.order_id
                 where oi.id = order_item_id
                 and o.restaurant_id = (auth.jwt()->>'restaurant_id')::uuid));

create or replace function advance_order_status(p_order_id uuid, p_status order_status)
returns void language plpgsql security definer set search_path = public as $$
declare v_order orders%rowtype;
begin
  select * into v_order from orders where id = p_order_id
    and restaurant_id = (auth.jwt()->>'restaurant_id')::uuid;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if not ((v_order.status = 'paid' and p_status = 'in_progress')
       or (v_order.status = 'in_progress' and p_status = 'ready')
       or (v_order.status = 'ready' and p_status = 'completed')) then
    raise exception 'BAD_TRANSITION';
  end if;
  update orders set status = p_status where id = p_order_id;
end $$;
revoke all on function advance_order_status(uuid, order_status) from public;
grant execute on function advance_order_status(uuid, order_status) to authenticated;

alter publication supabase_realtime add table orders;
```

- [ ] **Step 2: Route handler `src/app/api/device/session/route.ts`**

```ts
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { SignJWT } from "jose";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";

const Body = z.object({ token: z.string().min(16).max(200) });
const EXPIRES_IN = 60 * 60 * 12;

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
  const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
  const { data: device } = await supabaseAdmin
    .from("devices").select("id, restaurant_id, kind")
    .eq("token_hash", tokenHash).eq("active", true).single();
  if (!device)
    return NextResponse.json({ error: "INVALID_DEVICE_TOKEN" }, { status: 401 });
  const accessToken = await new SignJWT({
    role: "authenticated",
    restaurant_id: device.restaurant_id,
    device_kind: device.kind,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(device.id).setAudience("authenticated")
    .setIssuedAt().setExpirationTime(`${EXPIRES_IN}s`)
    .sign(new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET!));
  return NextResponse.json({
    access_token: accessToken, restaurant_id: device.restaurant_id,
    kind: device.kind, expires_in: EXPIRES_IN,
  });
}
```

- [ ] **Step 3: Device-bound client `src/lib/supabase/device.ts`**

```ts
import { createClient, SupabaseClient } from "@supabase/supabase-js";

export function createDeviceClient(accessToken: string): SupabaseClient {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${accessToken}` } } }
  );
  client.realtime.setAuth(accessToken);
  return client;
}
```

- [ ] **Step 4: Failing tests `tests/db/device-session.test.ts`** (sign JWTs directly with jose in the test — no Next server needed for RLS assertions). Cases:
  1. device JWT for restaurant A can `select` A's orders
  2. device JWT for restaurant A sees **zero** rows of restaurant B's orders (the RLS isolation proof)
  3. `advance_order_status` moves `paid → in_progress`; `paid → ready` raises `BAD_TRANSITION`
  4. device JWT of restaurant A calling `advance_order_status` on B's order → `ORDER_NOT_FOUND`

- [ ] **Step 5:** `npx supabase db reset && npm run test:db` → PASS. **Commit** `feat: device sessions with restaurant-scoped JWT and KDS RLS`.

---

### Task 5: Seed data — Demo Burger

**Files:** Create `supabase/seed.sql`.

**Interfaces produced:** restaurant `demo-burger` with 4 categories (Burgere, Tilbehør, Drikkevarer, Desserter), ~10 items with `{da,en}` names, burger ingredients (removable: bøf/ost/salat/tomat/løg/dressing; extras: bacon 800 øre, ekstra ost 600, jalapeños 500), size option groups on fries/drinks; restaurant `testaurant` (one item, for isolation tests); two devices for `demo-burger` with **fixed dev tokens** documented in a seed comment: kiosk `dev-kiosk-token-demo-burger-0001`, KDS `dev-kds-token-demo-burger-0001` (store sha256 hex via `encode(digest(...,'sha256'),'hex')` — requires `create extension if not exists pgcrypto;`). Use fixed UUIDs (`00000000-…-0001` style) so tests/e2e can reference them.

- [ ] **Step 1:** Write `seed.sql` (insert restaurants → categories → items → ingredients → item_ingredients → option_groups/options → devices).
- [ ] **Step 2:** `npx supabase db reset` (runs seed). Verify: `psql "$(npx supabase status --output json | jq -r .DB_URL)" -c "select count(*) from items"` → ≥ 10; anon fetch of menu returns Demo Burger data.
- [ ] **Step 3:** **Commit** `feat: seed Demo Burger menu and demo devices`.

---

### Task 6: Frontend core lib — i18n, money, menu fetch, basket store

**Files:** Create `src/lib/{i18n.ts,money.ts,menu-types.ts,basket.ts}`, `src/lib/payments/provider.ts`, tests in `tests/unit/`.

**Interfaces produced (used by Tasks 7–10):**

```ts
// i18n.ts
export type Locale = "da" | "en";
export type LocalizedText = Partial<Record<Locale, string>>;
export function pickText(t: LocalizedText, locale: Locale): string; // falls back da→en→""
export const dict: Record<Locale, Record<string, string>>; // keys listed in Task 7
export function t(locale: Locale, key: string): string;

// money.ts
export function formatOre(ore: number): string; // 4900 → "49,00 kr."

// menu-types.ts
export type MenuIngredient = { id: string; name: LocalizedText; extraPriceOre: number;
  defaultIncluded: boolean; removable: boolean; addableAsExtra: boolean };
export type MenuOption = { id: string; name: LocalizedText; priceDeltaOre: number; isDefault: boolean };
export type MenuOptionGroup = { id: string; name: LocalizedText; required: boolean; options: MenuOption[] };
export type MenuItem = { id: string; categoryId: string; name: LocalizedText;
  description: LocalizedText; priceOre: number; imageUrl: string | null;
  ingredients: MenuIngredient[]; optionGroups: MenuOptionGroup[] };
export type Menu = { restaurantId: string; restaurantName: string;
  categories: { id: string; name: LocalizedText; items: MenuItem[] }[] };
export async function fetchMenu(slug: string): Promise<Menu | null>; // anon supabase, joins, sorted

// basket.ts (zustand). A line's identity = itemId + sorted mod ids (identical configs merge).
export type BasketLine = { key: string; item: MenuItem; quantity: number;
  removedIngredientIds: string[]; extraIngredientIds: string[]; optionIds: string[];
  displayUnitPriceOre: number };
export const useBasket: /* zustand store */ {
  lines: BasketLine[];
  addLine(item: MenuItem, mods: {removed: string[]; extras: string[]; options: string[]}): void;
  setQuantity(key: string, qty: number): void; // qty 0 removes
  clear(): void;
  totalOre(): number; count(): number;
  toRpcLines(): { item_id: string; quantity: number; removed_ingredient_ids: string[];
                  extra_ingredient_ids: string[]; option_ids: string[] }[];
};

// payments/provider.ts
export type PaymentResult = { ok: true } | { ok: false; error: string };
export interface PaymentProvider { pay(amountOre: number): Promise<PaymentResult>; }
export class MockPaymentProvider implements PaymentProvider {
  async pay() { await new Promise(r => setTimeout(r, 1500)); return { ok: true as const }; }
}
```

- [ ] **Step 1:** Failing unit tests: `formatOre` (0, 4900, 12345 → `"123,45 kr."`), `pickText` fallback, basket merge/quantity/total (display price = base + extras + option deltas), `toRpcLines` shape matches Task 3's line shape exactly.
- [ ] **Step 2:** Implement; `npm test` → PASS.
- [ ] **Step 3:** **Commit** `feat: i18n, money formatting, menu fetch and basket store`.

---

### Task 7: Kiosk shell — start, order type, menu browsing

**Files:** Create `src/app/kiosk/[slug]/page.tsx` (server component: `fetchMenu(slug)`, 404 if null, renders `<KioskApp menu={menu}/>`), `src/components/kiosk/{KioskApp,StartScreen,OrderTypeScreen,MenuScreen}.tsx`, `src/hooks/useIdleReset.ts`.

**Interfaces produced:** `KioskApp` owns a screen state machine `"start" | "orderType" | "menu" | "basket" | "checkout" | "confirmation"` plus `locale`, `orderType`, `activeItem` (for the Task 8 modal). Dict keys used (define all in Task 6's `dict`): `start.tapToBegin`, `orderType.title`, `orderType.dineIn` (*Spis her*), `orderType.takeaway` (*Tag med*), `menu.basket`, `basket.title`, `basket.empty`, `basket.total`, `basket.pay`, `item.addToBasket`, `item.remove`, `item.extras`, `checkout.paying`, `confirmation.title`, `confirmation.subtitle`.

Layout requirements: fullscreen, touch-first (min tap target 48px, text-xl+). MenuScreen: category rail left **20%** (vertical buttons, active highlighted), item grid right **80%** (cards: image placeholder, name, `formatOre(priceOre)`); persistent bottom bar with basket count + total; DA/EN flag toggle top-right on every screen.

- [ ] **Step 1:** `useIdleReset(onReset, timeoutMs = 90_000)` — resets on `pointerdown`/`keydown`; unit-test with fake timers.
- [ ] **Step 2:** Implement screens (client components, zustand basket from Task 6, no data fetching — menu comes as prop).
- [ ] **Step 3:** Manual verify: `npm run dev`, open `http://localhost:3000/kiosk/demo-burger` → start → Spis her/Tag med → categories switch item grid; EN toggle translates menu names.
- [ ] **Step 4:** **Commit** `feat: kiosk start, order type and menu screens`.

---

### Task 8: Item customization modal + basket screen

**Files:** Create `src/components/kiosk/{ItemModal,BasketScreen}.tsx`.

**Interfaces consumed:** `MenuItem` (Task 6), `useBasket.addLine/setQuantity/lines/totalOre`.

ItemModal behavior: shows default-included removable ingredients as toggle chips (tap = remove, shows strikethrough); `addable_as_extra` ingredients listed with `+{formatOre(extraPriceOre)}`; option groups as radio rows (default preselected; required groups must have a selection before "Tilføj til kurv" enables); live display price; quantity stepper (1–50). BasketScreen: lines with mods summarized (`− løg`, `+ bacon`), per-line stepper, remove, total, "Til betaling" button → checkout.

- [ ] **Step 1:** Implement both.
- [ ] **Step 2:** Manual verify at `/kiosk/demo-burger`: remove onion → chip strikethrough; add bacon → price rises 8,00 kr.; identical config added twice merges into qty 2.
- [ ] **Step 3:** **Commit** `feat: item customization and basket`.

---

### Task 9: Checkout (mock payment) → create_order → confirmation

**Files:** Create `src/components/kiosk/{CheckoutScreen,ConfirmationScreen}.tsx`; wire into `KioskApp`.

**Interfaces consumed:** `MockPaymentProvider.pay(totalOre)`, anon `supabase.rpc("create_order", { p_restaurant_slug, p_type, p_idempotency_key, p_lines: basket.toRpcLines() })`.

Flow: entering checkout generates `idempotencyKey = crypto.randomUUID()` **once** (reused across retries of the same basket); `pay()` spinner (~1.5 s, "Betaler…") → on success call RPC → on RPC failure show retry button (same key) → on success: `basket.clear()`, ConfirmationScreen shows order number huge (`text-9xl`), "Tak! Dit nummer" / dine-in vs takeaway line, auto-return to start after 10 s (and idle reset still armed).

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Manual verify: full order → confirmation shows number; `psql` check: `select order_number, total_ore, status from orders order by created_at desc limit 1` matches basket total, status `paid`; double-clicking pay does not create two orders.
- [ ] **Step 3:** **Commit** `feat: mock checkout and order confirmation`.

---

### Task 10: KDS realtime board

**Files:** Create `src/app/kds/[slug]/page.tsx`, `src/components/kds/{PairScreen,KdsBoard,OrderCard}.tsx`.

**Interfaces consumed:** `POST /api/device/session` (Task 4), `createDeviceClient` (Task 4), `advance_order_status` RPC, realtime `postgres_changes` on `orders`.

Behavior: if `localStorage["kds_device_token"]` missing → PairScreen (paste device token — dev token from seed; pairing-code UX comes with the admin stage). Exchange for JWT on load (re-exchange when < 1 h left, and on 401 clear + re-pair). Board: three columns **Nye** (`paid`) / **I gang** (`in_progress`) / **Klar** (`ready`); initial load: today's orders with `order_items` + `order_item_modifications` joined; subscribe to INSERT/UPDATE on `orders` filtered `restaurant_id=eq.<id>` (INSERT → fetch its lines, play beep via WebAudio oscillator — no audio asset; UPDATE → move card). OrderCard: `#order_number`, *Spis her/Tag med* badge, age (`mm:ss`, red > 10 min), lines with mods, one big advance button (Nye→"Start", I gang→"Klar", Klar→"Afsluttet" which removes card).

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** Manual verify with two windows: kiosk order → card pops on KDS with beep in < 2 s; advance to completed; wrong device token → re-pair screen.
- [ ] **Step 3:** **Commit** `feat: realtime KDS board with device pairing`.

---

### Task 11: Playwright e2e — kiosk → KDS

**Files:** Create `playwright.config.ts` (webServer: `npm run dev`, baseURL localhost:3000), `tests/e2e/kiosk-to-kds.spec.ts`.

- [ ] **Step 1:** Test: context A opens `/kds/demo-burger`, sets device token in localStorage, sees board. Context B `/kiosk/demo-burger`: start → *Spis her* → Burgere → item → remove an ingredient → add bacon → add to basket → basket → pay → expect confirmation number `N`. Context A: expect card `#N` (with `+ bacon` visible) within 10 s; click advance twice; card reaches **Klar**.
- [ ] **Step 2:** `npx playwright install chromium` (first run) then `npx playwright test` → PASS.
- [ ] **Step 3:** **Commit** `test: e2e kiosk to KDS flow`. Tag: `git tag demo-mvp`.

---

## Verification (whole plan)

1. `npx supabase db reset && npm run test:db && npm test` — all green.
2. `npx playwright test` — e2e green.
3. Manual demo rehearsal: two browser windows (kiosk + KDS), place a customized order, watch it arrive with sound, advance it. This is literally the Loomis Pay demo.
4. Security spot-checks: anon select on `orders` returns nothing; RPC with tampered price fields is impossible (no price accepted from client); Testaurant's device JWT sees zero Demo Burger orders.

## Self-review notes

- Line shape in Task 6 `toRpcLines()` matches Task 3 RPC exactly (`item_id, quantity, removed_ingredient_ids, extra_ingredient_ids, option_ids`).
- `formatOre` name consistent across Tasks 6–9; `advance_order_status` consistent across Tasks 4/10/11.
- Spec items deferred beyond Demo MVP (by design, per approved build order): admin dashboard, pairing-code flow (dev tokens seeded instead), rate limiting, full offline resilience, image uploads, pgTAP (covered by Vitest DB tests instead).
