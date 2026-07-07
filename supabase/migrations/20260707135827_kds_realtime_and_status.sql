-- Task 7 (KDS realtime kitchen board): enable Realtime on `orders`, open a
-- narrow anon-read window onto TODAY's non-completed orders (+ their line
-- items/modifications, so the board can render cards without ever joining
-- live menu tables), and add advance_order_status() as the only write path
-- for kitchen staff to move an order through the status pipeline.
--
-- ⚠️ Anon-read tradeoff (brief Part A step 3, "prefer the simple RLS path"):
-- ANY caller holding the public anon key can read ANY restaurant's today,
-- non-completed orders (order-level fields + line items/modifications) --
-- there is no device/restaurant pairing yet. This is the same class of
-- exposure Task 4 already accepted for create_order() (anon can create an
-- order for any active restaurant); it is bounded to "today, still open"
-- rows (never full order history) and is explicitly called out here to be
-- tightened by the Stage 4 device-pairing task. The alternative (broadcast
-- from a trigger, keeping RLS fully closed) was considered and rejected for
-- v1 per the brief's own preference -- it adds a trigger + a second delivery
-- path for the exact same "any kiosk can watch the board" exposure, without
-- reducing it, since anon can already read the initial-load query results
-- through the RPC layer's usual channels.

-- Step 0 (bugfix surfaced by this task): Task 4's `members_read_orders` /
-- `members_read_order_items` / `members_read_order_item_modifications`
-- policies (and restaurant_members' own `members_read_own`) were created
-- without a `TO authenticated` clause, so -- per Postgres RLS semantics --
-- they apply to EVERY role, anon included. That was harmless while anon had
-- no table-level grant at all on these tables (the grant check fails first),
-- but Step 2 below gives anon a real SELECT grant on orders/order_items/
-- order_item_modifications. Once anon can reach the table, Postgres must
-- evaluate ALL applicable permissive policies (they're OR'd together) --
-- including members_read_orders' `exists (select ... from restaurant_members
-- m where m.user_id = auth.uid())` subquery, which anon has NO grant to even
-- read, regardless of what it would return. That subquery evaluation fails
-- with a permission error before Postgres ever gets to consult the new
-- anon-scoped policy, breaking anon's reads entirely (caught by this
-- migration's own db tests). Scoping the existing policies to `authenticated`
-- is the fix: anon then only ever evaluates its own policy.
alter policy members_read_own on restaurant_members to authenticated;
alter policy members_read_orders on orders to authenticated;
alter policy members_read_order_items on order_items to authenticated;
alter policy members_read_order_item_modifications on order_item_modifications to authenticated;

-- Step 1 (Part A.2): add `orders` to the realtime publication so INSERT/UPDATE
-- events are shipped over Postgres Changes. `full` replica identity means the
-- `old` record on UPDATE carries every previous column value, not just the
-- primary key -- not strictly needed today (the KDS board only reads
-- `payload.new`), but it is what Supabase's own docs recommend for realtime
-- tables and costs nothing at this row volume; it also means a later task
-- that wants to diff old/new (e.g. "who changed this and from what") does not
-- need a follow-up migration.
alter table orders replica identity full;
alter publication supabase_realtime add table orders;

-- Step 2 (Part A.3): anon can SELECT today's non-completed orders, and their
-- line items / modifications (needed for the board to render order cards --
-- name_snapshot, quantity, modifications -- without ever joining live menu
-- tables). "Today" is evaluated in the restaurant's operating timezone
-- (Europe/Copenhagen), the same boundary create_order() already uses for
-- daily order numbering, so "today's board" and "today's order numbers"
-- agree.
create policy anon_read_todays_open_orders on orders for select
  to anon
  using (
    status <> 'completed'
    and (created_at at time zone 'Europe/Copenhagen')::date
      = (now() at time zone 'Europe/Copenhagen')::date
  );

create policy anon_read_todays_open_order_items on order_items for select
  to anon
  using (exists (
    select 1 from orders o
    where o.id = order_items.order_id
      and o.status <> 'completed'
      and (o.created_at at time zone 'Europe/Copenhagen')::date
        = (now() at time zone 'Europe/Copenhagen')::date
  ));

create policy anon_read_todays_open_order_item_modifications on order_item_modifications for select
  to anon
  using (exists (
    select 1 from order_items oi
    join orders o on o.id = oi.order_id
    where oi.id = order_item_modifications.order_item_id
      and o.status <> 'completed'
      and (o.created_at at time zone 'Europe/Copenhagen')::date
        = (now() at time zone 'Europe/Copenhagen')::date
  ));

grant select on orders, order_items, order_item_modifications to anon;

-- Step 3 (Part A.4): advance_order_status() -- the only write path for the
-- KDS board. SECURITY DEFINER (same reasoning as create_order: the migration
-- role has BYPASSRLS locally, so the function does its own scoping checks
-- instead of relying on RLS). Deviation from the brief's literal
-- `advance_order_status(order_id, from_status)`: a third `p_restaurant_id`
-- parameter is added ("scoped like create_order" -- create_order's scoping
-- technique is validating the caller-supplied restaurant_id against the
-- row's actual restaurant_id, e.g. item_wrong_restaurant). Without it there
-- would be no way to reject "cross-restaurant order_id" (a db test the brief
-- itself requires), since order_id alone does not let the RPC distinguish
-- "the board's own order" from "some other restaurant's order that happens
-- to share the anon key". The KDS board already knows its own restaurant_id
-- from the slug lookup, so passing it is free.
--
-- The transition is implicit, not a parameter: given the order's CURRENT
-- status (which must equal p_from_status, or the call is rejected as stale
-- -- optimistic concurrency), the next status is looked up from the fixed
-- chain paid -> in_progress -> ready -> completed. Any p_from_status outside
-- that chain (pending_payment, completed, cancelled, garbage) is rejected as
-- invalid_transition before the order is even looked up.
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

  -- Optimistic concurrency: reject if the order has already moved on (or
  -- moved backward, or was never in p_from_status to begin with) since the
  -- board last read it.
  if v_order.status <> p_from_status then
    raise exception 'stale_order_status';
  end if;

  update orders set status = v_next_status where id = p_order_id;

  return jsonb_build_object('order_id', p_order_id, 'status', v_next_status);
end;
$$;

revoke all on function advance_order_status(uuid, uuid, text) from public;
-- v1: anon (unauthenticated kitchen tablets, same trust model as
-- create_order) -- tightened to device-paired/staff credentials in Stage 4.
grant execute on function advance_order_status(uuid, uuid, text) to anon, authenticated;

-- Step 4 (test/ops introspection only): which tables are in the
-- supabase_realtime publication. service_role only -- this backs
-- tests/db/kds.test.ts's assertion that Part A.2 actually took effect; it is
-- deliberately NOT granted to anon/authenticated, since it exposes schema
-- internals rather than product data.
create or replace function realtime_publication_tables()
returns setof text
language sql
security definer
set search_path = public
as $$
  select tablename::text from pg_publication_tables where pubname = 'supabase_realtime';
$$;

revoke all on function realtime_publication_tables() from public;
grant execute on function realtime_publication_tables() to service_role;
