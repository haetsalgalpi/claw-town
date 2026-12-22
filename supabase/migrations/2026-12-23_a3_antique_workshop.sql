-- =====================================================================
-- 🌿 a3 자연·판타지관 +12종 · 🕰️ 골동품 가게 13종 DB 반영 (2026-12-23 KST)
-- 대상: 운영 Supabase kopdlvsgbkmkfvjkabgj
-- · _p0_doll_ids(): save_player 의 got/found/awakening 화이트리스트에 a3 신규 12종 추가 (186 → 198)
-- · _p0_furniture_ids(): save_player 의 myroom.owned 화이트리스트에 골동품 가게 13종 추가 (108 → 121)
-- · furniture_effects: 클라이언트 ITEM_ROWS 와 같은 효과 배정 행 13개 추가(골동품 가게)
-- · _furniture_exchange_ids() 는 바꾸지 않는다 — 골동품 가게는 공방 시즌 뽑기 전용(craftOnly)이라
--   상점 코인·가구 교환권 대상이 아니다.
-- =====================================================================

CREATE OR REPLACE FUNCTION public._p0_doll_ids()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select array['abyssinian','acorn_squirrel','alpaca_baby','ancient_crystal_dragon','apprentice_wizard_cat','apron_dog','aqua_beluga_prince','aqua_clownfish','aqua_jellyfish','aqua_manta_ray','aqua_octopus','aqua_otter','aqua_pearl','aqua_pufferfish','aqua_seahorse','aqua_shark','aqua_starfish','aqua_turtle','aqua_whale_shark','aurora_fox','aurora_reindeer','baby_mandragora','baby_seal','bath_bathtub','bath_bubbles','bath_capybara','bath_chick','bath_duck','bath_eggs','bath_little_princess','bath_loofah','bath_scrub_towel','bath_secret_prince','bath_shampoo','bath_snail','bath_soap','bichon','billboard_robot','blanket_hamster','blueberry_macaron_cat','broomstick_hamster','cactus_bear','cake_bear','calico_orig','capybara_yuzu','cauldron_octopus','cheesetabby','cherry_deer','choco_cake_bear','choco_cornet_hedgehog','choux_fish','claw_raccoon_boss','cloud_sheep','clover_rabbit','coin_fairy','cotton_candy_sheep','creamsoda_seal','crescent_cat','crescent_fox','crystal_ball_rabbit','custard_pudding_duck','dew_axolotl','dew_snail','donut_panda','dream_butterfly_cat','dream_cloud_sheep','dream_eater_tapir','dreamcatcher_owl','drizzle_tadpole','dwarf_djungarian','dwarf_pudding','eggroll_puppy','fennec','flame_baby_dragon','fluffy_fox','fluffy_squirrel','food_avocado','food_banana','food_bubbletea_bear','food_cherry_twins','food_croissant_fox','food_egg_sushi_chick','food_fried_egg','food_grapes','food_honey_bear','food_hotteok_squirrel','food_milk_cat','food_pancake_cat','food_pretzel','food_royal_tea_rabbit','food_star_churros','food_tangerine_duck','frost_crane','gale_wolf_pup','gipi_butter','golden_black_dominant','golden_potato_fairy','golden_sepia_banded','guardian_phoenix','honeybee_corgi','kimbap_chick','king_potato','lmd_beetle','lmd_coatrack','lmd_earmuffs','lmd_ferret','lmd_mirror','lmd_mitten','lmd_moa','lmd_mole','lmd_purse','lmd_scarf','lmd_sparrow','lmd_top','lullaby_musicbox_cat','magic_candle_ghost','magic_key_ferret','mainecoon','maple_koala','melon_frog','melonpan_turtle','milkyway_dream_fairy','mist_chinchilla','mochi_bear','moon_rabbit','moss_frog','moss_golem','mushroom_hedgehog','otter_baby','paint_blob','paint_brush','paint_cat','paint_crayon','paint_creator','paint_dragon','paint_eraser','paint_ink_ghost','paint_origami','paint_portrait','paint_red_tube','paint_scribble','paint_turtle','pajama_otter','peach_tart_fox','pearl_shell_bunny','pillow_rabbit','pinecone_owl','pini_pink','potion_slime','quokka','ragdoll','rainbow_alpaca','rainbow_jelly','redbean_fish','redpanda','ribbon_cat','roborovski','rose_witch_bear','siamese','sleeping_baby_dragon','sleepy_penguin','snow_bunny','spellbook_owl','star_candy_bear','star_ghost','stardust_bat','starlight_unicorn','strawberry_cat','strawberry_crepe_otter','strawberry_mochi_rabbit','strawberry_parfait_princess','striped_squirrel','sun_lion','sunset_haetae','tabby_bell_cat','takoyaki_octo','thunder_dragon','tteokbokki','tulip_duck','tuxedo','wish_guardian_angel','wish_lucky_cat','wish_moon_goldfish','wish_rainbow_fairy','wish_star_bunny','wish_star_queen','xmas_angel','xmas_ballerina','xmas_cocoa_otter','xmas_fairy','xmas_gift_hamster','xmas_gingerbread','xmas_nutcracker','xmas_penguin','xmas_rudolph','xmas_santa_bear','xmas_snow_bunny','xmas_tree_cat']::text[]
$function$
;

CREATE OR REPLACE FUNCTION public._p0_furniture_ids()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select array['acorn_background','acorn_bed','acorn_chest','acorn_clock','acorn_display','acorn_floor','acorn_lamp','acorn_rug','acorn_shelf','acorn_slippers','acorn_table','acorn_window','antique_background','antique_decor_center','antique_decor_left','antique_decor_right','antique_floor','antique_main_display','antique_rest_area','antique_room_fx','antique_rug','antique_special_display','antique_table','antique_wall_left','antique_wall_right','atelier_accessory','atelier_bed','atelier_box','atelier_clock','atelier_display','atelier_floor','atelier_lamp','atelier_rug','atelier_shelf','atelier_table','atelier_wallpaper','atelier_window','citizen_certificate','cozy_first_bed','mine_lantern','mine_ore_box','mine_rainbow_terrarium','mine_relic_stand','moonlight_background','moonlight_basket','moonlight_bed','moonlight_clock','moonlight_display','moonlight_floor','moonlight_lamp','moonlight_rug','moonlight_shelf','moonlight_slippers','moonlight_table','moonlight_window','pearl_accessory','pearl_bed','pearl_box','pearl_clock','pearl_display','pearl_floor','pearl_lamp','pearl_rug','pearl_shelf','pearl_table','pearl_wallpaper','pearl_window','starlit_background','starlit_bed','starlit_chest','starlit_clock','starlit_display','starlit_floor','starlit_lamp','starlit_rug','starlit_secret','starlit_shelf','starlit_slippers','starlit_table','starlit_window','starter_background','starter_bed','starter_clock','starter_display','starter_floor','starter_lamp','starter_moving_box','starter_rug','starter_shelf','starter_slippers','starter_table','starter_window','strawberry_background','strawberry_basket','strawberry_bed','strawberry_clock','strawberry_display','strawberry_floor','strawberry_lamp','strawberry_rug','strawberry_shelf','strawberry_slippers','strawberry_table','strawberry_window','wish_moon_musicbox','wish_star_dome','wish_star_lamp','wish_star_window','xmas_background','xmas_bell_tower','xmas_cocoa_stall','xmas_floor','xmas_gifts','xmas_rug','xmas_shelf','xmas_sleigh','xmas_snow_fx','xmas_snowglobe','xmas_snowman','xmas_tree','xmas_wreath']::text[]
$function$
;

INSERT INTO public.furniture_effects (item_id, effect_no, value) VALUES
  ('antique_background',      '18', -15),
  ('antique_floor',           '24',   5),
  ('antique_wall_left',       '02',   5),
  ('antique_wall_right',      '14',  -8),
  ('antique_main_display',    '16', -15),
  ('antique_rest_area',       '15',  20),
  ('antique_table',           '05',  10),
  ('antique_rug',             '06',   3),
  ('antique_decor_left',      '03',  10),
  ('antique_decor_center',    '17',  10),
  ('antique_decor_right',     '19',   8),
  ('antique_special_display', '07',   3),
  ('antique_room_fx',         '28',   2)
ON CONFLICT (item_id) DO UPDATE SET effect_no = EXCLUDED.effect_no, value = EXCLUDED.value;
