-- Task 9 (admin menu CRUD): member-scoped write access on every menu table.
-- Until now categories/items/ingredients/item_ingredients/option_groups/
-- options only had public READ policies (Task 2) — the admin dashboard needs
-- INSERT/UPDATE/DELETE for restaurant members (owner or staff), always
-- scoped to restaurant_members membership, never open to anon.
--
-- Pattern: `for all to authenticated`, using + with check both requiring an
-- exists(...) membership row. `to authenticated` follows the Task 7 lesson
-- (permissive policies with no role clause apply to EVERY role, including
-- anon — evaluating the restaurant_members subquery for anon would fail
-- with a permission error the moment anon gets any grant on these tables,
-- which the mutation grants below do). A `for all` policy also acts as an
-- extra (redundant, harmless) SELECT policy scoped to the member's own
-- restaurant — it just ORs with the existing `public_read_*` policies.
--
-- No policy touches `restaurants` (no delete anywhere per the brief; no new
-- write surface on it at all — restaurant settings/creation stay out of
-- scope for Task 9) and no new anon grant is added on any table.
--
-- Delete-vs-soft-delete: categories/items keep their `active` flag as the
-- UI's primary "remove" affordance (brief: prefer soft-delete via
-- `active=false`) — the admin UI never calls DELETE on categories or items.
-- ingredients/item_ingredients/option_groups/options have no `active`
-- column, so the UI *does* hard-delete rows there; every FK below already
-- allows it safely:
--   - item_ingredients / option_groups / options: `on delete cascade` from
--     their parent (items/option_groups), Task 2 migration — deleting an
--     item cascades them away already, so deleting a single link/group/
--     option row is no bigger a hazard.
--   - order_item_modifications.ingredient_id / .option_id: `on delete set
--     null` (Task 4 migration) — orders snapshot names/prices at order time
--     (name_snapshot, price_delta_ore), so deleting a live ingredient/option
--     never corrupts order history, it just nulls the now-meaningless FK.

create policy members_write_categories on categories for all to authenticated
  using (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = categories.restaurant_id and m.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = categories.restaurant_id and m.user_id = auth.uid()
  ));

create policy members_write_items on items for all to authenticated
  using (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = items.restaurant_id and m.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = items.restaurant_id and m.user_id = auth.uid()
  ));

create policy members_write_ingredients on ingredients for all to authenticated
  using (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = ingredients.restaurant_id and m.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from restaurant_members m
    where m.restaurant_id = ingredients.restaurant_id and m.user_id = auth.uid()
  ));

-- item_ingredients has no restaurant_id of its own — scope through the item,
-- AND require the linked ingredient to belong to the same restaurant (the
-- brief's "always restaurant_id membership-checked": without the ingredient
-- check, a member could link their own item to another restaurant's
-- ingredient id, leaking its existence and corrupting the link).
create policy members_write_item_ingredients on item_ingredients for all to authenticated
  using (exists (
    select 1 from items i
    join restaurant_members m on m.restaurant_id = i.restaurant_id
    where i.id = item_ingredients.item_id and m.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from items i
    join ingredients ing on ing.restaurant_id = i.restaurant_id
    join restaurant_members m on m.restaurant_id = i.restaurant_id
    where i.id = item_ingredients.item_id
      and ing.id = item_ingredients.ingredient_id
      and m.user_id = auth.uid()
  ));

create policy members_write_option_groups on option_groups for all to authenticated
  using (exists (
    select 1 from items i
    join restaurant_members m on m.restaurant_id = i.restaurant_id
    where i.id = option_groups.item_id and m.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from items i
    join restaurant_members m on m.restaurant_id = i.restaurant_id
    where i.id = option_groups.item_id and m.user_id = auth.uid()
  ));

create policy members_write_options on options for all to authenticated
  using (exists (
    select 1 from option_groups g
    join items i on i.id = g.item_id
    join restaurant_members m on m.restaurant_id = i.restaurant_id
    where g.id = options.option_group_id and m.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from option_groups g
    join items i on i.id = g.item_id
    join restaurant_members m on m.restaurant_id = i.restaurant_id
    where g.id = options.option_group_id and m.user_id = auth.uid()
  ));

-- Data API grants: anon/service_role already have their grants (Task 2).
-- authenticated had select-only; add write. Still no grant of any kind for
-- anon here, and restaurants is untouched (no insert/update/delete grant
-- for anyone but service_role).
grant insert, update, delete on categories, items, ingredients, item_ingredients, option_groups, options
  to authenticated;
