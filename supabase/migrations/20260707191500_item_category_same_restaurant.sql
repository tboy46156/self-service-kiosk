-- Task 9 review fix I1 (see .superpowers/sdd/task-9-review.md): enforce that
-- an item's category belongs to the item's own restaurant, at the database
-- layer.
--
-- The reviewer live-reproduced this gap: members_write_items only checks
-- items.restaurant_id in its using/with check, and Postgres FK-existence
-- checks bypass RLS on the referenced table — so the owner of restaurant A
-- could insert/update their OWN item with restaurant B's category_id. No
-- cross-tenant data is read or written, but the item silently vanishes from
-- A's kiosk (getMenuCategories groups items under the restaurant's own
-- categories only) with no error.
--
-- Fix: replace the single-column items.category_id FK with a composite FK
-- on (category_id, restaurant_id) referencing categories(id, restaurant_id).
-- A category id can now only be referenced together with ITS OWN
-- restaurant_id, so a mismatched pair fails the FK — regardless of write
-- path (server action, direct PostgREST call, future admin tooling, even
-- service_role: constraints, unlike RLS, bind everyone).
--
-- The supporting unique constraint on categories(id, restaurant_id) is
-- logically redundant with the primary key on id, but Postgres requires the
-- FK's referenced columns to have a matching unique constraint.
--
-- `on delete cascade` is preserved from the Task 2 FK: deleting a category
-- still deletes its items (same behavior, now keyed on the composite pair,
-- which always matches because this very constraint guarantees it).

alter table categories
  add constraint categories_id_restaurant_id_key unique (id, restaurant_id);

alter table items
  drop constraint items_category_id_fkey;

alter table items
  add constraint items_category_id_restaurant_id_fkey
  foreign key (category_id, restaurant_id)
  references categories (id, restaurant_id)
  on delete cascade;
