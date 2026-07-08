-- Task 11 (Stage 4, final part): device pairing + closing the deliberately
-- open v1 anon surface.
--
-- CREDENTIAL MECHANISM (verified live against this exact local stack before
-- writing this migration — see task-11-report.md for the full trace):
-- a dedicated, NOLOGIN Postgres role `device` is granted to `authenticator`.
-- A Next.js route handler signs a JWT server-side with SUPABASE_JWT_SECRET
-- (HS256, via the already-installed `jose` package) carrying
-- { role: "device", device_id, device_kind, restaurant_id }. PostgREST's
-- JWKS locally includes an `oct` (HMAC) key equal to SUPABASE_JWT_SECRET
-- (confirmed by decoding it), so it verifies this JWT the same way it
-- verifies a GoTrue-issued one, and — per PostgREST's own documented
-- behaviour ("When a request contains a valid JWT with a role claim,
-- PostgREST will switch to the database role with that name... SET LOCAL
-- ROLE") — switches the session to `SET LOCAL ROLE device` for the
-- duration of the request. This was proven live with a throwaway role +
-- curl before being adopted here (see report). Realtime's Postgres Changes
-- authorizes each subscriber the same way (its own docs: "grant table
-- SELECT permissions to the database role found in your access token"),
-- and supabase-js's `accessToken` client option feeds the same custom JWT
-- to both the REST client and the Realtime client (confirmed by reading
-- node_modules/@supabase/supabase-js's SupabaseClient.ts and
-- @supabase/realtime-js's RealtimeClient.ts).
--
-- Why a dedicated role instead of reusing `authenticated` (the brief's
-- other suggested option): a device token structurally cannot match any
-- existing `to authenticated` policy (those all key off auth.uid() against
-- restaurant_members, which a device has no row in), so there is zero risk
-- of a device credential accidentally satisfying — or a future admin
-- policy accidentally being satisfied by — a device claim. The two
-- credential types literally cannot cross paths.
--
-- Revocation model: tokens are long-lived (180 days) but carry no inherent
-- authority — every device-gated check re-verifies, live, that
-- devices.status = 'paired' for that exact device_id/kind/restaurant_id via
-- device_claim_valid() below (SECURITY DEFINER, so it can read `devices`
-- regardless of the caller's own RLS visibility into that table). Revoking
-- a device (owner-only, flips status to 'revoked') therefore takes effect
-- on the device's very next request — no token expiry/rotation needed to
-- make revocation real.

-- ── devices table ───────────────────────────────────────────────────────
create table devices (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  kind text not null check (kind in ('kiosk', 'kds')),
  name text not null,
  status text not null default 'pending' check (status in ('pending', 'paired', 'revoked')),
  pairing_code_hash text,
  pairing_code_expires_at timestamptz,
  paired_at timestamptz,
  created_at timestamptz not null default now()
);

alter table devices enable row level security;

-- Members (staff or owner) of a restaurant can see its devices and create
-- new pending ones (the admin "Ny enhed" action generates the pairing code
-- and inserts here). Only the OWNER can update (rename/revoke) or delete —
-- per the brief, "owner-only revoke/delete is fine".
create policy devices_members_select on devices for select
  to authenticated
  using (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = devices.restaurant_id and m.user_id = auth.uid()
  ));

create policy devices_members_insert on devices for insert
  to authenticated
  with check (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = devices.restaurant_id and m.user_id = auth.uid()
  ));

create policy devices_owner_update on devices for update
  to authenticated
  using (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = devices.restaurant_id and m.user_id = auth.uid() and m.role = 'owner'
  ))
  with check (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = devices.restaurant_id and m.user_id = auth.uid() and m.role = 'owner'
  ));

create policy devices_owner_delete on devices for delete
  to authenticated
  using (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = devices.restaurant_id and m.user_id = auth.uid() and m.role = 'owner'
  ));

-- Data API grants (see Task 2 migration for why these are explicit). No
-- anon grant at all — the pairing-code lookup (an unauthenticated device
-- entering its code) is done server-side by the route handler using the
-- service-role key, never through anon's Data API grant, so a pairing code
-- hash is never reachable by a plain anon client.
grant select, insert, update, delete on devices to authenticated;
grant select, insert, update, delete on devices to service_role;

-- ── the `device` Postgres role ──────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'device') then
    create role device nologin;
  end if;
end
$$;

grant device to authenticator;
grant usage on schema public to device;

-- ── device_claim_valid(): the one place that reads a device JWT's claims
-- and cross-checks them against the live `devices` row. SECURITY DEFINER
-- (owned by the migration role, which locally has BYPASSRLS) so it can read
-- `devices` regardless of the caller's own role/RLS visibility — the
-- `device` role itself gets NO grant on `devices` at all; this function is
-- its only window onto that table, and it only ever returns a boolean.
create or replace function device_claim_valid(p_kind text, p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from devices d
    where d.id = nullif(auth.jwt()->>'device_id', '')::uuid
      and d.restaurant_id = p_restaurant_id
      and d.kind = p_kind
      and d.status = 'paired'
      and auth.jwt()->>'role' = 'device'
      and auth.jwt()->>'device_kind' = p_kind
      and coalesce(nullif(auth.jwt()->>'restaurant_id', '')::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
        = p_restaurant_id
  );
$$;

revoke all on function device_claim_valid(text, uuid) from public;
grant execute on function device_claim_valid(text, uuid) to device;

-- ── Task 4 closure: create_order() now requires a KIOSK device claim ────
-- matching p_restaurant_id (plain anon — no grant at all below — is
-- rejected before it can even reach this function; a `kds`-kind or
-- wrong-restaurant device token is rejected by device_claim_valid()).
create or replace function create_order(payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restaurant_id uuid := nullif(payload->>'restaurant_id', '')::uuid;
  v_order_type text := payload->>'order_type';
  v_idempotency_key text := payload->>'idempotency_key';
  v_lines jsonb := coalesce(payload->'lines', '[]'::jsonb);
  v_existing orders%rowtype;
  v_order_id uuid;
  v_order_number int;
  v_order_date date := (now() at time zone 'Europe/Copenhagen')::date;
  v_total_ore int := 0;
  v_pass int;
  v_i int;
  v_line jsonb;
  v_item_id uuid;
  v_quantity int;
  v_item record;
  v_line_total int;
  v_removed_ids uuid[];
  v_extra_ids uuid[];
  v_option_ids uuid[];
  v_rid uuid;
  v_ing record;
  v_opt record;
  v_seen_groups uuid[];
  v_order_item_id uuid;
begin
  if v_restaurant_id is null then
    raise exception 'invalid_restaurant';
  end if;
  if v_order_type not in ('dine_in', 'takeaway') then
    raise exception 'invalid_order_type';
  end if;
  if v_idempotency_key is null or length(trim(v_idempotency_key)) = 0 then
    raise exception 'invalid_idempotency_key';
  end if;
  if jsonb_array_length(v_lines) = 0 then
    raise exception 'empty_order';
  end if;

  -- Task 11: the caller must be a PAIRED kiosk device for THIS restaurant.
  if not device_claim_valid('kiosk', v_restaurant_id) then
    raise exception 'device_not_authorized';
  end if;

  perform 1 from restaurants where id = v_restaurant_id and active;
  if not found then
    raise exception 'restaurant_inactive';
  end if;

  select * into v_existing from orders
    where restaurant_id = v_restaurant_id and idempotency_key = v_idempotency_key;
  if found then
    return jsonb_build_object(
      'order_id', v_existing.id,
      'order_number', v_existing.order_number,
      'total_ore', v_existing.total_ore,
      'status', v_existing.status
    );
  end if;

  for v_pass in 1..2 loop
    for v_i in 0 .. jsonb_array_length(v_lines) - 1 loop
      v_line := v_lines -> v_i;
      v_item_id := nullif(v_line->>'item_id', '')::uuid;
      v_quantity := nullif(v_line->>'quantity', '')::int;

      if v_item_id is null then
        raise exception 'invalid_line';
      end if;
      if v_quantity is null or v_quantity <= 0 then
        raise exception 'invalid_quantity';
      end if;

      select i.id, i.restaurant_id, i.name, i.price_ore, i.active, c.active as category_active
        into v_item
        from items i
        join categories c on c.id = i.category_id
        where i.id = v_item_id;
      if not found then
        raise exception 'item_not_found';
      end if;
      if v_item.restaurant_id <> v_restaurant_id then
        raise exception 'item_wrong_restaurant';
      end if;
      if not v_item.active or not v_item.category_active then
        raise exception 'item_inactive';
      end if;

      v_line_total := v_item.price_ore;

      if v_pass = 2 then
        insert into order_items (order_id, item_id, name_snapshot, unit_price_ore, quantity)
        values (v_order_id, v_item.id, v_item.name, v_item.price_ore, v_quantity)
        returning id into v_order_item_id;
      end if;

      v_removed_ids := array(
        select jsonb_array_elements_text(coalesce(v_line->'removed_ingredient_ids', '[]'::jsonb))::uuid
      );
      foreach v_rid in array v_removed_ids loop
        select ing.id, ing.name into v_ing
          from item_ingredients ii
          join ingredients ing on ing.id = ii.ingredient_id
          where ii.item_id = v_item_id and ii.ingredient_id = v_rid and ii.removable;
        if not found then
          raise exception 'invalid_modifier';
        end if;
        if v_pass = 2 then
          insert into order_item_modifications (order_item_id, kind, ingredient_id, name_snapshot, price_delta_ore)
          values (v_order_item_id, 'remove_ingredient', v_ing.id, v_ing.name, 0);
        end if;
      end loop;

      v_extra_ids := array(
        select jsonb_array_elements_text(coalesce(v_line->'extra_ingredient_ids', '[]'::jsonb))::uuid
      );
      foreach v_rid in array v_extra_ids loop
        select ing.id, ing.name, ing.extra_price_ore into v_ing
          from item_ingredients ii
          join ingredients ing on ing.id = ii.ingredient_id
          where ii.item_id = v_item_id and ii.ingredient_id = v_rid and ii.addable_as_extra;
        if not found then
          raise exception 'invalid_modifier';
        end if;
        v_line_total := v_line_total + v_ing.extra_price_ore;
        if v_pass = 2 then
          insert into order_item_modifications (order_item_id, kind, ingredient_id, name_snapshot, price_delta_ore)
          values (v_order_item_id, 'add_extra', v_ing.id, v_ing.name, v_ing.extra_price_ore);
        end if;
      end loop;

      v_seen_groups := array[]::uuid[];
      v_option_ids := array(
        select jsonb_array_elements_text(coalesce(v_line->'option_ids', '[]'::jsonb))::uuid
      );

      foreach v_rid in array v_option_ids loop
        select o.id, o.name, o.price_delta_ore, o.option_group_id into v_opt
          from options o
          join option_groups g on g.id = o.option_group_id
          where o.id = v_rid and g.item_id = v_item_id;
        if not found then
          raise exception 'invalid_modifier';
        end if;
        if v_opt.option_group_id = any (v_seen_groups) then
          raise exception 'invalid_modifier';
        end if;
        v_seen_groups := array_append(v_seen_groups, v_opt.option_group_id);
        v_line_total := v_line_total + v_opt.price_delta_ore;
        if v_pass = 2 then
          insert into order_item_modifications (order_item_id, kind, option_id, name_snapshot, price_delta_ore)
          values (v_order_item_id, 'option', v_opt.id, v_opt.name, v_opt.price_delta_ore);
        end if;
      end loop;

      -- Required groups (I1): every required option group of this item must
      -- have exactly one selection in v_seen_groups. A skipped required
      -- group would silently drop its price delta (and leave the kitchen
      -- without e.g. a size), so it is rejected outright.
      if v_pass = 1 then
        perform 1 from option_groups g
          where g.item_id = v_item_id
            and g.required
            and not (g.id = any (v_seen_groups));
        if found then
          raise exception 'missing_required_option';
        end if;
      end if;

      if v_pass = 1 then
        v_total_ore := v_total_ore + v_line_total * v_quantity;
      end if;
    end loop;

    if v_pass = 1 then
      -- All lines validated. Assign the next per-restaurant, per-day order
      -- number atomically: the upsert takes a row lock on the counter's
      -- key, so concurrent create_order() calls for the same restaurant
      -- and day serialize here instead of colliding.
      --
      -- I2: the counter upsert sits INSIDE this exception block on purpose.
      -- If the orders insert below hits unique_violation (a concurrent call
      -- won the race for the same idempotency key), catching the exception
      -- rolls back this sub-transaction — including the counter increment —
      -- so the losing call does not burn an order number.
      begin
        insert into order_daily_counters (restaurant_id, order_date, last_number)
        values (v_restaurant_id, v_order_date, 1)
        on conflict (restaurant_id, order_date)
        do update set last_number = order_daily_counters.last_number + 1
        returning last_number into v_order_number;

        insert into orders (restaurant_id, order_number, type, status, total_ore, idempotency_key)
        values (v_restaurant_id, v_order_number, v_order_type, 'paid', v_total_ore, v_idempotency_key)
        returning id into v_order_id;
      exception when unique_violation then
        -- Lost a race against a concurrent call with the same idempotency
        -- key: return the row the other call created. If no such row exists
        -- the violation came from somewhere unexpected — re-raise it.
        select * into v_existing from orders
          where restaurant_id = v_restaurant_id and idempotency_key = v_idempotency_key;
        if not found then
          raise;
        end if;
        return jsonb_build_object(
          'order_id', v_existing.id,
          'order_number', v_existing.order_number,
          'total_ore', v_existing.total_ore,
          'status', v_existing.status
        );
      end;
    end if;
  end loop;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'total_ore', v_total_ore,
    'status', 'paid'
  );
end;
$$;

revoke all on function create_order(jsonb) from public, anon, authenticated;
grant execute on function create_order(jsonb) to device;

-- ── Task 7 closure: advance_order_status() now requires a KDS device ────
-- claim matching p_restaurant_id.
create or replace function advance_order_status(
  p_order_id uuid,
  p_restaurant_id uuid,
  p_from_status text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_status text;
  v_order orders%rowtype;
begin
  if not device_claim_valid('kds', p_restaurant_id) then
    raise exception 'device_not_authorized';
  end if;

  v_next_status := case p_from_status
    when 'paid' then 'in_progress'
    when 'in_progress' then 'ready'
    when 'ready' then 'completed'
    else null
  end;

  if v_next_status is null then
    raise exception 'invalid_transition';
  end if;

  select * into v_order from orders where id = p_order_id;
  if not found then
    raise exception 'order_not_found';
  end if;

  if v_order.restaurant_id <> p_restaurant_id then
    raise exception 'order_wrong_restaurant';
  end if;

  if v_order.status <> p_from_status then
    raise exception 'stale_order_status';
  end if;

  update orders set status = v_next_status where id = p_order_id;

  return jsonb_build_object('order_id', p_order_id, 'status', v_next_status);
end;
$$;

revoke all on function advance_order_status(uuid, uuid, text) from public, anon, authenticated;
grant execute on function advance_order_status(uuid, uuid, text) to device;

-- ── Task 7-review M1 + M2 fix + anon-read closure ───────────────────────
-- Drop the v1 anon policies/grant entirely (no more unscoped "anyone with
-- the public anon key" read of today's orders).
drop policy anon_read_todays_open_orders on orders;
drop policy anon_read_todays_open_order_items on order_items;
drop policy anon_read_todays_open_order_item_modifications on order_item_modifications;
revoke select on orders, order_items, order_item_modifications from anon;

-- Replace with device-scoped (KDS-only) policies. M1 fix: bound to the
-- three WORKING statuses (paid, in_progress, ready) rather than
-- `status <> 'completed'` — a `pending_payment` or `cancelled` order from
-- today is no longer readable (it never should have been; the KDS board
-- never rendered those anyway, since kds.ts's own status set only knows
-- paid/in_progress/ready/completed, but the RLS layer itself is now the one
-- enforcing that, not just app-side filtering). M2: the today boundary
-- (Europe/Copenhagen) is unchanged in logic from Task 7, now pinned by a db
-- test (tests/db/devices.test.ts).
create policy device_kds_read_working_orders on orders for select
  to device
  using (
    status in ('paid', 'in_progress', 'ready')
    and (created_at at time zone 'Europe/Copenhagen')::date
      = (now() at time zone 'Europe/Copenhagen')::date
    and device_claim_valid('kds', restaurant_id)
  );

create policy device_kds_read_working_order_items on order_items for select
  to device
  using (exists (
    select 1 from orders o
    where o.id = order_items.order_id
      and o.status in ('paid', 'in_progress', 'ready')
      and (o.created_at at time zone 'Europe/Copenhagen')::date
        = (now() at time zone 'Europe/Copenhagen')::date
      and device_claim_valid('kds', o.restaurant_id)
  ));

create policy device_kds_read_working_order_item_modifications on order_item_modifications for select
  to device
  using (exists (
    select 1 from order_items oi
    join orders o on o.id = oi.order_id
    where oi.id = order_item_modifications.order_item_id
      and o.status in ('paid', 'in_progress', 'ready')
      and (o.created_at at time zone 'Europe/Copenhagen')::date
        = (now() at time zone 'Europe/Copenhagen')::date
      and device_claim_valid('kds', o.restaurant_id)
  ));

grant select on orders, order_items, order_item_modifications to device;
