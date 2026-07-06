-- Task 4 review fixes for create_order() (see .superpowers/sdd/task-4-review.md):
--
-- I1: enforce required option groups. option_groups.required already exists
--     in the schema (default true); the RPC now rejects any line that has no
--     selected option for a required group of that item
--     ('missing_required_option'). Without this, a crafted anon call could
--     skip a mandatory upcharge group and under-pay.
--
-- I2: gap-free daily order numbers under idempotency races. The counter
--     upsert now lives INSIDE the same begin/exception block as the orders
--     insert: when a losing duplicate call catches unique_violation, the
--     plpgsql sub-transaction rollback also undoes its counter increment,
--     so no order number is burned (customers see 1, 2, 3 — no gaps).
--
-- M3 (minor, defense-in-depth): CHECK constraint tying modification kind to
--     the correct ref column. The wrong-kind ref column must be NULL; the
--     matching column is allowed to be NULL only because the FKs are
--     "on delete set null" (order history survives menu deletions).

alter table order_item_modifications
  add constraint order_item_modifications_kind_ref check (
    (kind = 'option' and ingredient_id is null)
    or (kind in ('remove_ingredient', 'add_extra') and option_id is null)
  );

-- Full replacement of create_order(); identical to the Task 4 version except
-- for the two fixes above (required-group check after the option loop, and
-- the counter upsert moved inside the guarded block).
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

  perform 1 from restaurants where id = v_restaurant_id and active;
  if not found then
    raise exception 'restaurant_inactive';
  end if;

  -- Idempotency: an identical (restaurant, key) pair returns the existing
  -- order untouched — nothing new is created, no counter is consumed.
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

  -- Two passes over the same lines: pass 1 validates every line and sums
  -- the total (nothing is written yet, so a rejected order never consumes
  -- an order number); pass 2 (after the order row exists) re-walks the
  -- identical lines to insert order_items/order_item_modifications. Menu
  -- data cannot change mid-function (single transaction, no other writer),
  -- so pass 2 recomputes exactly what pass 1 validated.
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

      -- Removed ingredients: must be linked to this item as removable.
      -- Price is unchanged (delta 0); a modification row is still recorded.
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

      -- Paid extras: must be linked to this item as addable_as_extra.
      -- Price comes from ingredients.extra_price_ore, never the client.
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

      -- Options: must belong to an option group on this exact item; at
      -- most one option per group (single-select), enforced here rather
      -- than in the schema since option_groups has no such column yet.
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
