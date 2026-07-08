-- Task 10: owner-only write access to a restaurant's own display fields
-- (name + settings jsonb, used for the admin "Indstillinger" page's welcome
-- text). Per the brief: staff (role='staff') stay read-only; slug/active
-- must NOT be reachable from this UI at all.
--
-- Two layers of enforcement, same "RLS is the real boundary, app-layer is
-- defense in depth" philosophy as Task 9's write policies:
--   1. RLS: only a restaurant_members row with role='owner' for this exact
--      restaurant may UPDATE it at all (staff/cross-tenant/anon all denied).
--   2. Column-level grant: authenticated is only granted UPDATE on the
--      `name` and `settings` columns — even a bug in the server action that
--      forgot to whitelist fields would hit a Postgres permission error
--      trying to touch `slug`/`active`, not silently succeed.
create policy owner_update_restaurant on restaurants for update
  to authenticated
  using (
    exists (
      select 1 from restaurant_members m
      where m.restaurant_id = restaurants.id
        and m.user_id = auth.uid()
        and m.role = 'owner'
    )
  )
  with check (
    exists (
      select 1 from restaurant_members m
      where m.restaurant_id = restaurants.id
        and m.user_id = auth.uid()
        and m.role = 'owner'
    )
  );

-- Column-scoped grant (see note above) — replaces no prior grant (the Task 2
-- migration only granted `select` to authenticated on restaurants).
grant update (name, settings) on restaurants to authenticated;
