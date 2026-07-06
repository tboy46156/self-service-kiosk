-- Orders backend: restaurant_members (needed for the RLS policies below —
-- the plan's data model lists this table, but no earlier migration created
-- it yet), orders + order_items + order_item_modifications, a per-restaurant
-- per-day order-number counter, and the create_order() RPC that is the only
-- write path for kiosks.

create table restaurant_members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  order_number int not null,
  type text not null check (type in ('dine_in', 'takeaway')),
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'paid', 'in_progress', 'ready', 'completed', 'cancelled')),
  total_ore int not null check (total_ore >= 0),
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  unique (restaurant_id, idempotency_key)
);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  item_id uuid references items(id) on delete set null,
  name_snapshot jsonb not null,          -- {"da":"...","en":"..."} at order time
  unit_price_ore int not null check (unit_price_ore >= 0),
  quantity int not null check (quantity > 0)
);

create table order_item_modifications (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references order_items(id) on delete cascade,
  kind text not null check (kind in ('remove_ingredient', 'add_extra', 'option')),
  ingredient_id uuid references ingredients(id) on delete set null,
  option_id uuid references options(id) on delete set null,
  name_snapshot jsonb not null,
  price_delta_ore int not null default 0
);

-- Internal-only counter backing per-restaurant, per-day order numbering.
-- Never exposed via the Data API (no anon/authenticated grants below);
-- create_order() upserts it atomically to hand out the next number.
create table order_daily_counters (
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  order_date date not null,
  last_number int not null default 0,
  primary key (restaurant_id, order_date)
);

alter table restaurant_members enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table order_item_modifications enable row level security;
alter table order_daily_counters enable row level security;

-- restaurant_members: a user can see their own membership rows (used to
-- drive admin/KDS access checks in later tasks).
create policy members_read_own on restaurant_members for select
  using (user_id = auth.uid());

-- orders / order_items / order_item_modifications: no anon access at all
-- (kiosks only ever go through create_order()). Authenticated staff can
-- read rows for restaurants they belong to, same membership pattern as
-- restaurant_members above.
create policy members_read_orders on orders for select
  using (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = orders.restaurant_id and m.user_id = auth.uid()
  ));

create policy members_read_order_items on order_items for select
  using (exists (
    select 1 from orders o
    join restaurant_members m on m.restaurant_id = o.restaurant_id and m.user_id = auth.uid()
    where o.id = order_items.order_id
  ));

create policy members_read_order_item_modifications on order_item_modifications for select
  using (exists (
    select 1 from order_items oi
    join orders o on o.id = oi.order_id
    join restaurant_members m on m.restaurant_id = o.restaurant_id and m.user_id = auth.uid()
    where oi.id = order_item_modifications.order_item_id
  ));

-- Data API grants (see Task 2 migration for why these are explicit: newer
-- Supabase CLI/platform versions no longer auto-expose migration-created
-- tables). anon gets nothing on the orders tables — the RPC below is the
-- only path in for kiosks. authenticated gets read-only, gated by the
-- membership policies above. service_role manages everything server-side.
grant select on restaurant_members to authenticated;
grant select, insert, update, delete on restaurant_members to service_role;

grant select on orders, order_items, order_item_modifications to authenticated;
grant select, insert, update, delete on orders, order_items, order_item_modifications to service_role;

-- order_daily_counters has no anon/authenticated grants at all — it is
-- internal bookkeeping for create_order() only.
grant select, insert, update, delete on order_daily_counters to service_role;

-- create_order(): the only write path for orders. SECURITY DEFINER, owned
-- by the migration role (postgres), which has BYPASSRLS locally — so this
-- function can see/write rows regardless of the RLS policies above, and
-- must therefore do its own restaurant-scoping checks instead of relying on
-- RLS. It never trusts client-sent prices: every øre is recomputed here.
--
-- Input shape (payload jsonb):
--   {
--     "restaurant_id": uuid,
--     "order_type": "dine_in" | "takeaway",
--     "idempotency_key": text,
--     "lines": [
--       { "item_id": uuid, "quantity": int,
--         "removed_ingredient_ids": [uuid], "extra_ingredient_ids": [uuid],
--         "option_ids": [uuid] }
--     ]
--   }
-- Output: { "order_id": uuid, "order_number": int, "total_ore": int, "status": text }
--
-- v1 note (per plan: mock "Pay" step creates the order): status is set to
-- 'paid' directly on creation rather than 'pending_payment', since there is
-- no real payment step yet.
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

      if v_pass = 1 then
        v_total_ore := v_total_ore + v_line_total * v_quantity;
      end if;
    end loop;

    if v_pass = 1 then
      -- All lines validated. Assign the next per-restaurant, per-day order
      -- number atomically: the upsert takes a row lock on the counter's
      -- key, so concurrent create_order() calls for the same restaurant
      -- and day serialize here instead of colliding.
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
        -- Lost a race against a concurrent call with the same idempotency
        -- key: fall back to returning the row the other call created.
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
grant execute on function create_order(jsonb) to anon, authenticated;
