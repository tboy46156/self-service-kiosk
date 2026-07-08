-- Task 12: rate limiting on order creation AND on the device pairing
-- endpoint (Task 11 review's open minor — a 6-digit single-use pairing code
-- had no attempt limiter, so a scripted loop could brute-force the 10^6 code
-- space within its 10-minute TTL).
--
-- Both limiters use the exact same fixed-window-reset algorithm, mirrored in
-- pure/unit-tested TypeScript at src/lib/rate-limit.ts (applyRateLimit) —
-- see that file's comment for why a fixed-reset window (not a sliding log)
-- is "the simplest sound local-capable approach" here: a single counter row
-- per key, no per-attempt log table to prune.
--
--  - create_order(): 20 orders / 60s per PAIRED KIOSK DEVICE (device_id from
--    the device JWT claim already verified by device_claim_valid()). Reuses
--    the existing `devices` row — two new columns, no new table.
--  - pairing attempts: 20 attempts / 10 minutes per (restaurant_id, kind) —
--    the same window as the pairing code's own TTL, so a scripted loop can
--    search at most 20 of 1,000,000 possible codes before the code (and the
--    window) expire. New `pairing_attempts` table, service_role-only (the
--    pairing route already uses the service-role client for the lookup
--    itself — see src/app/api/devices/pair/route.ts).

-- ── order-creation limiter: two new columns on devices ─────────────────────
alter table devices
  add column rate_window_started_at timestamptz,
  add column rate_window_count int not null default 0;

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
  v_device_id uuid := nullif(auth.jwt()->>'device_id', '')::uuid;
  v_rate_window interval := interval '60 seconds';
  v_rate_max int := 20;
  v_rate_count int;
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

  -- Task 12: per-device rate limit, checked BEFORE the idempotency
  -- short-circuit below on purpose — a replay of an already-created order
  -- (same idempotency_key) still counts as an attempt against the window,
  -- so a device cannot use idempotent replays to dodge the limiter. This
  -- update is atomic (single UPDATE...RETURNING under the row's own lock),
  -- so concurrent create_order calls for the same device serialize here
  -- instead of racing past each other.
  update devices
    set rate_window_started_at = case
          when rate_window_started_at is null
            or now() - rate_window_started_at > v_rate_window
          then now()
          else rate_window_started_at
        end,
        rate_window_count = case
          when rate_window_started_at is null
            or now() - rate_window_started_at > v_rate_window
          then 1
          else rate_window_count + 1
        end
    where id = v_device_id
    returning rate_window_count into v_rate_count;

  if v_rate_count is null or v_rate_count > v_rate_max then
    raise exception 'rate_limited';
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

      -- Required groups (Task 4 review I1, carried forward unchanged):
      -- every required option group of this item must have exactly one
      -- selection in v_seen_groups.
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
      insert into order_daily_counters (restaurant_id, order_date, last_number)
      values (v_restaurant_id, v_order_date, 1)
      on conflict (restaurant_id, order_date)
      do update set last_number = order_daily_counters.last_number + 1
      returning last_number into v_order_number;

      begin
        insert into orders (restaurant_id, order_number, type, status, total_ore, idempotency_key)
        values (v_restaurant_id, v_order_number, v_order_type, 'paid', v_total_ore, v_idempotency_key)
        returning id into v_order_id;
      exception when unique_violation then
        select * into v_existing from orders
          where restaurant_id = v_restaurant_id and idempotency_key = v_idempotency_key;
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

revoke all on function create_order(jsonb) from public;
grant execute on function create_order(jsonb) to device;

-- ── pairing-attempt limiter: new table + SECURITY DEFINER function ─────────
-- No RLS policies at all (nobody needs direct table access — service_role
-- bypasses RLS anyway, and the function below is SECURITY DEFINER); grants
-- are service_role-only, matching `devices`' own "no anon grant" precedent
-- for anything pairing-code-adjacent.
create table pairing_attempts (
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  kind text not null check (kind in ('kiosk', 'kds')),
  window_started_at timestamptz not null default now(),
  attempt_count int not null default 0,
  primary key (restaurant_id, kind)
);

alter table pairing_attempts enable row level security;

grant select, insert, update, delete on pairing_attempts to service_role;

-- Returns true if this attempt is allowed, false if the (restaurant, kind)
-- pair is currently rate-limited. Called by the pairing route BEFORE it
-- looks up the code, so a rate-limited caller never even reaches the
-- pairing_code_hash comparison.
create or replace function register_pairing_attempt(p_restaurant_id uuid, p_kind text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window interval := interval '10 minutes';
  v_max int := 20;
  v_count int;
begin
  insert into pairing_attempts (restaurant_id, kind, window_started_at, attempt_count)
  values (p_restaurant_id, p_kind, now(), 1)
  on conflict (restaurant_id, kind) do update
    set window_started_at = case
          when now() - pairing_attempts.window_started_at > v_window
          then now()
          else pairing_attempts.window_started_at
        end,
        attempt_count = case
          when now() - pairing_attempts.window_started_at > v_window
          then 1
          else pairing_attempts.attempt_count + 1
        end
  returning attempt_count into v_count;

  return v_count <= v_max;
end;
$$;

revoke all on function register_pairing_attempt(uuid, text) from public;
grant execute on function register_pairing_attempt(uuid, text) to service_role;
