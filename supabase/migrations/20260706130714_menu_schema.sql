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

-- Data API grants. Newer Supabase CLI/platform versions no longer auto-expose
-- tables created by migrations to the PostgREST roles (auto_expose_new_tables
-- is unset/false and the legacy auto-grant behaviour is being removed), so
-- grant access explicitly. anon/authenticated are read-only; which rows they
-- can see is still governed by the RLS policies above. service_role bypasses
-- RLS and is used server-side to manage menu data.
grant select on restaurants, categories, items, ingredients, item_ingredients, option_groups, options
  to anon, authenticated;
grant select, insert, update, delete on restaurants, categories, items, ingredients, item_ingredients, option_groups, options
  to service_role;
