-- Task 12 review FIX (Important): idempotency MUST win over the rate limiter.
--
-- The previous rate-limiting migration (20260708200000_rate_limiting.sql)
-- checked/incremented the per-device rate-limit counter BEFORE the
-- idempotency short-circuit. That broke the core invariant "a replay of an
-- already-placed order always returns that same order" the moment a busy
-- kiosk hit its 20/60s limit: a customer's network retry of an
-- already-succeeded order would come back `rate_limited` instead of the
-- cached order_id (reviewer reproduced this live; regression-pinned in
-- tests/db/rate-limiting.test.ts).
--
-- FIX (this migration): CREATE OR REPLACE create_order() with the two steps
-- reordered — the idempotency lookup (return the cached order if this key
-- already exists) now happens BEFORE the rate-limit counter is touched. So:
--   - an ALREADY-SEEN key short-circuits to its original order without
--     consuming a rate-limit slot (and cannot be denied), and
--   - a BRAND-NEW key still counts against and is still capped by the 20/60s
--     limiter exactly as before (a new key over the limit still raises
--     `rate_limited`).
-- The device_claim_valid() auth check stays first of all (an unpaired device
-- must not even reach the idempotency lookup). Grants + search_path are
-- preserved identically (grant execute to the `device` role; search_path =
-- public). Applied via `supabase migration up --local` (no db reset, no
-- image pulls); nothing else in the schema changes.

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
  -- Stays FIRST — an unpaired/revoked/wrong-restaurant device must not even
  -- reach the idempotency lookup or the rate limiter.
  if not device_claim_valid('kiosk', v_restaurant_id) then
    raise exception 'device_not_authorized';
  end if;

  -- Task 12 review FIX: idempotency WINS over the rate limiter. An
  -- already-seen key returns its original order here, BEFORE the rate-limit
  -- counter is touched — so a replay never consumes a slot and can never be
  -- denied with `rate_limited`.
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

  -- Task 12: per-device rate limit, now checked only for a BRAND-NEW key
  -- (already-seen keys short-circuited above). Atomic single UPDATE under
  -- the row lock, so concurrent NEW-key calls for the same device serialize
  -- here instead of racing past the check.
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
      -- I2 (Task 4 review, carried forward unchanged from the committed
      -- device-pairing migration): the counter upsert sits INSIDE this
      -- exception block on purpose. If the orders insert hits
      -- unique_violation (a concurrent call won the race for the same
      -- idempotency key), catching the exception rolls back this
      -- sub-transaction — INCLUDING the counter increment — so the losing
      -- call does not burn an order number. (This structure must be
      -- preserved verbatim; the previous rate-limiting migration accidentally
      -- moved the counter upsert outside the block, which was masked by the
      -- device-row lock serializing concurrent calls until this fix removed
      -- that serialization — the reorder unmasked and this restores it.)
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

revoke all on function create_order(jsonb) from public;
grant execute on function create_order(jsonb) to device;
