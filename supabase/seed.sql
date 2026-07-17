-- Demo seed data: "Demo Burger" — a realistic Danish burger-restaurant menu
-- used for local development and the Loomis Pay / Burger Klubben demo.
-- Applied automatically by `npx supabase db reset` (see supabase/config.toml [db.seed]).

do $$
declare
  v_restaurant_id uuid;
  v_cat_burgere uuid;
  v_cat_sider uuid;
  v_cat_drikkevarer uuid;

  v_item_classic uuid;
  v_item_bacon_cheese uuid;
  v_item_truffle uuid;
  v_item_chicken uuid;
  v_item_veggie uuid;
  v_item_fries uuid;
  v_item_onion_rings uuid;
  v_item_chili_cheese_fries uuid;
  v_item_cola uuid;
  v_item_fanta uuid;
  v_item_water uuid;

  v_ing_salat uuid;
  v_ing_tomat uuid;
  v_ing_loeg uuid;
  v_ing_agurker uuid;
  v_ing_bacon uuid;
  v_ing_cheddar uuid;

  v_group_sauce uuid;
  v_group_size_cola uuid;
  v_group_size_fanta uuid;
  v_group_size_water uuid;
begin
  insert into restaurants (slug, name, active)
  values ('demo-burger', 'Burger Palace', true)
  returning id into v_restaurant_id;

  -- Categories
  insert into categories (restaurant_id, name, sort_order)
  values (v_restaurant_id, '{"da":"Burgere","en":"Burgers"}'::jsonb, 1)
  returning id into v_cat_burgere;

  insert into categories (restaurant_id, name, sort_order)
  values (v_restaurant_id, '{"da":"Sider","en":"Sides"}'::jsonb, 2)
  returning id into v_cat_sider;

  insert into categories (restaurant_id, name, sort_order)
  values (v_restaurant_id, '{"da":"Drikkevarer","en":"Drinks"}'::jsonb, 3)
  returning id into v_cat_drikkevarer;

  -- Items: Burgere
  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_burgere,
    '{"da":"Classic Burger","en":"Classic Burger"}'::jsonb,
    '{"da":"Saftig oksebøf med salat, tomat, løg og syltede agurker i et blødt briochebrød.","en":"Juicy beef patty with lettuce, tomato, onion and pickles in a soft brioche bun."}'::jsonb,
    6900, 1
  ) returning id into v_item_classic;

  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_burgere,
    '{"da":"Bacon Cheeseburger","en":"Bacon Cheeseburger"}'::jsonb,
    '{"da":"Oksebøf med sprødt bacon, cheddar, salat og vores specielle burgerdressing.","en":"Beef patty with crispy bacon, cheddar, lettuce and our special burger dressing."}'::jsonb,
    7900, 2
  ) returning id into v_item_bacon_cheese;

  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_burgere,
    '{"da":"Chicken Burger","en":"Chicken Burger"}'::jsonb,
    '{"da":"Sprød kyllingefilet med salat, tomat og chilimayo.","en":"Crispy chicken fillet with lettuce, tomato and chili mayo."}'::jsonb,
    6500, 3
  ) returning id into v_item_chicken;

  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_burgere,
    '{"da":"Vegetar Burger","en":"Veggie Burger"}'::jsonb,
    '{"da":"Grøntsagsbøf med salat, tomat, løg og syltede agurker.","en":"Vegetable patty with lettuce, tomato, onion and pickles."}'::jsonb,
    6500, 4
  ) returning id into v_item_veggie;

  -- Inactive (sold-out) item: exercises the item-level `active=false` path —
  -- hidden from the kiosk via public_read_items RLS, but visible to the admin
  -- dashboard (Stage 4 sold-out toggle) through the service role.
  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order, active)
  values (
    v_restaurant_id, v_cat_burgere,
    '{"da":"Trøffel Burger","en":"Truffle Burger"}'::jsonb,
    '{"da":"Sæsonburger med trøffelmayo og ristede svampe. Midlertidigt udsolgt.","en":"Seasonal burger with truffle mayo and roasted mushrooms. Temporarily sold out."}'::jsonb,
    8900, 5, false
  ) returning id into v_item_truffle;

  -- Items: Sider
  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_sider,
    '{"da":"Pommes Frites","en":"French Fries"}'::jsonb,
    '{"da":"Sprøde pommes frites med salt.","en":"Crispy fries with salt."}'::jsonb,
    3500, 1
  ) returning id into v_item_fries;

  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_sider,
    '{"da":"Løgringe","en":"Onion Rings"}'::jsonb,
    '{"da":"Panerede løgringe, sprødstegte.","en":"Battered onion rings, fried crispy."}'::jsonb,
    3900, 2
  ) returning id into v_item_onion_rings;

  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_sider,
    '{"da":"Chili Cheese Fries","en":"Chili Cheese Fries"}'::jsonb,
    '{"da":"Pommes frites med chili con carne og smeltet cheddar.","en":"Fries topped with chili con carne and melted cheddar."}'::jsonb,
    4500, 3
  ) returning id into v_item_chili_cheese_fries;

  -- Items: Drikkevarer
  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_drikkevarer,
    '{"da":"Cola","en":"Cola"}'::jsonb, '{}'::jsonb, 2500, 1
  ) returning id into v_item_cola;

  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_drikkevarer,
    '{"da":"Fanta","en":"Fanta"}'::jsonb, '{}'::jsonb, 2500, 2
  ) returning id into v_item_fanta;

  insert into items (restaurant_id, category_id, name, description, price_ore, sort_order)
  values (
    v_restaurant_id, v_cat_drikkevarer,
    '{"da":"Postevand","en":"Still Water"}'::jsonb, '{}'::jsonb, 2000, 3
  ) returning id into v_item_water;

  -- Ingredients (restaurant-scoped, shared across burger items)
  insert into ingredients (restaurant_id, name, extra_price_ore)
  values (v_restaurant_id, '{"da":"Salat","en":"Lettuce"}'::jsonb, 0)
  returning id into v_ing_salat;

  insert into ingredients (restaurant_id, name, extra_price_ore)
  values (v_restaurant_id, '{"da":"Tomat","en":"Tomato"}'::jsonb, 0)
  returning id into v_ing_tomat;

  insert into ingredients (restaurant_id, name, extra_price_ore)
  values (v_restaurant_id, '{"da":"Løg","en":"Onion"}'::jsonb, 0)
  returning id into v_ing_loeg;

  insert into ingredients (restaurant_id, name, extra_price_ore)
  values (v_restaurant_id, '{"da":"Syltede Agurker","en":"Pickles"}'::jsonb, 0)
  returning id into v_ing_agurker;

  insert into ingredients (restaurant_id, name, extra_price_ore)
  values (v_restaurant_id, '{"da":"Bacon","en":"Bacon"}'::jsonb, 800)
  returning id into v_ing_bacon;

  insert into ingredients (restaurant_id, name, extra_price_ore)
  values (v_restaurant_id, '{"da":"Cheddar Ost","en":"Cheddar Cheese"}'::jsonb, 700)
  returning id into v_ing_cheddar;

  -- item_ingredients: Classic Burger — default veg, removable; bacon/cheddar as paid extras
  insert into item_ingredients (item_id, ingredient_id, default_included, removable, addable_as_extra)
  values
    (v_item_classic, v_ing_salat, true, true, false),
    (v_item_classic, v_ing_tomat, true, true, false),
    (v_item_classic, v_ing_loeg, true, true, false),
    (v_item_classic, v_ing_agurker, true, true, false),
    (v_item_classic, v_ing_bacon, false, false, true),
    (v_item_classic, v_ing_cheddar, false, false, true);

  -- item_ingredients: Bacon Cheeseburger — bacon/cheddar included by default, still removable
  insert into item_ingredients (item_id, ingredient_id, default_included, removable, addable_as_extra)
  values
    (v_item_bacon_cheese, v_ing_salat, true, true, false),
    (v_item_bacon_cheese, v_ing_tomat, true, true, false),
    (v_item_bacon_cheese, v_ing_bacon, true, true, false),
    (v_item_bacon_cheese, v_ing_cheddar, true, true, false);

  -- item_ingredients: Chicken Burger — default veg, bacon/cheddar as paid extras
  insert into item_ingredients (item_id, ingredient_id, default_included, removable, addable_as_extra)
  values
    (v_item_chicken, v_ing_salat, true, true, false),
    (v_item_chicken, v_ing_tomat, true, true, false),
    (v_item_chicken, v_ing_bacon, false, false, true),
    (v_item_chicken, v_ing_cheddar, false, false, true);

  -- item_ingredients: Vegetar Burger — default veg only
  insert into item_ingredients (item_id, ingredient_id, default_included, removable, addable_as_extra)
  values
    (v_item_veggie, v_ing_salat, true, true, false),
    (v_item_veggie, v_ing_tomat, true, true, false),
    (v_item_veggie, v_ing_loeg, true, true, false),
    (v_item_veggie, v_ing_agurker, true, true, false);

  -- Option group: Sauce (Classic Burger) — single required choice
  insert into option_groups (item_id, name, required, sort_order)
  values (v_item_classic, '{"da":"Sauce","en":"Sauce"}'::jsonb, true, 1)
  returning id into v_group_sauce;

  insert into options (option_group_id, name, price_delta_ore, is_default, sort_order)
  values
    (v_group_sauce, '{"da":"Burgerdressing","en":"Burger Dressing"}'::jsonb, 0, true, 1),
    (v_group_sauce, '{"da":"BBQ","en":"BBQ"}'::jsonb, 0, false, 2),
    (v_group_sauce, '{"da":"Chipotle Mayo","en":"Chipotle Mayo"}'::jsonb, 0, false, 3);

  -- Option groups: Størrelse (size) on each drink — Normal (default) / Large (+5 kr)
  insert into option_groups (item_id, name, required, sort_order)
  values (v_item_cola, '{"da":"Størrelse","en":"Size"}'::jsonb, true, 1)
  returning id into v_group_size_cola;

  insert into options (option_group_id, name, price_delta_ore, is_default, sort_order)
  values
    (v_group_size_cola, '{"da":"Normal","en":"Normal"}'::jsonb, 0, true, 1),
    (v_group_size_cola, '{"da":"Large","en":"Large"}'::jsonb, 500, false, 2);

  insert into option_groups (item_id, name, required, sort_order)
  values (v_item_fanta, '{"da":"Størrelse","en":"Size"}'::jsonb, true, 1)
  returning id into v_group_size_fanta;

  insert into options (option_group_id, name, price_delta_ore, is_default, sort_order)
  values
    (v_group_size_fanta, '{"da":"Normal","en":"Normal"}'::jsonb, 0, true, 1),
    (v_group_size_fanta, '{"da":"Large","en":"Large"}'::jsonb, 500, false, 2);

  insert into option_groups (item_id, name, required, sort_order)
  values (v_item_water, '{"da":"Størrelse","en":"Size"}'::jsonb, true, 1)
  returning id into v_group_size_water;

  insert into options (option_group_id, name, price_delta_ore, is_default, sort_order)
  values
    (v_group_size_water, '{"da":"Normal","en":"Normal"}'::jsonb, 0, true, 1),
    (v_group_size_water, '{"da":"Large","en":"Large"}'::jsonb, 500, false, 2);
end $$;
