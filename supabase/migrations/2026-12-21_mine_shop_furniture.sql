-- =====================================================================
-- ⛏️ 광산 단품 가구 4종 상점 연결 (2026-12-21 KST)
-- 대상: 운영 Supabase kopdlvsgbkmkfvjkabgj
-- · _p0_furniture_ids(): save_player 의 myroom.owned 화이트리스트에 4종 추가
--   (누락하면 서버 저장 시 구매한 가구가 조용히 지워진다)
-- · _furniture_exchange_ids(): 가구 교환권(use_furniture_voucher) 허용 목록에 4종 추가
-- · furniture_effects: 클라이언트 ITEM_ROWS 와 같은 효과 배정 행 4개 추가(광산 31~34)
-- =====================================================================

CREATE OR REPLACE FUNCTION public._p0_furniture_ids()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array['acorn_background','acorn_bed','acorn_chest','acorn_clock','acorn_display','acorn_floor','acorn_lamp','acorn_rug','acorn_shelf','acorn_slippers','acorn_table','acorn_window','atelier_accessory','atelier_bed','atelier_box','atelier_clock','atelier_display','atelier_floor','atelier_lamp','atelier_rug','atelier_shelf','atelier_table','atelier_wallpaper','atelier_window','citizen_certificate','cozy_first_bed','mine_lantern','mine_ore_box','mine_rainbow_terrarium','mine_relic_stand','moonlight_background','moonlight_basket','moonlight_bed','moonlight_clock','moonlight_display','moonlight_floor','moonlight_lamp','moonlight_rug','moonlight_shelf','moonlight_slippers','moonlight_table','moonlight_window','pearl_accessory','pearl_bed','pearl_box','pearl_clock','pearl_display','pearl_floor','pearl_lamp','pearl_rug','pearl_shelf','pearl_table','pearl_wallpaper','pearl_window','starlit_background','starlit_bed','starlit_chest','starlit_clock','starlit_display','starlit_floor','starlit_lamp','starlit_rug','starlit_secret','starlit_shelf','starlit_slippers','starlit_table','starlit_window','starter_background','starter_bed','starter_clock','starter_display','starter_floor','starter_lamp','starter_moving_box','starter_rug','starter_shelf','starter_slippers','starter_table','starter_window','strawberry_background','strawberry_basket','strawberry_bed','strawberry_clock','strawberry_display','strawberry_floor','strawberry_lamp','strawberry_rug','strawberry_shelf','strawberry_slippers','strawberry_table','strawberry_window','wish_moon_musicbox','wish_star_dome','wish_star_lamp','wish_star_window','xmas_background','xmas_bell_tower','xmas_cocoa_stall','xmas_floor','xmas_gifts','xmas_rug','xmas_shelf','xmas_sleigh','xmas_snow_fx','xmas_snowglobe','xmas_snowman','xmas_tree','xmas_wreath']::text[]
$function$;

CREATE OR REPLACE FUNCTION public._furniture_exchange_ids()
 RETURNS text[]
 LANGUAGE sql IMMUTABLE
AS $function$
  select array[
    /* 🍓 딸기우유 코티지 */
    'strawberry_clock','strawberry_shelf','strawberry_bed','strawberry_window',
    'strawberry_basket','strawberry_table','strawberry_slippers','strawberry_lamp',
    'strawberry_background','strawberry_floor','strawberry_rug','strawberry_display',
    /* 🎄 크리스마스 마을 (시즌 중에만 교환 — 시즌 판정은 클라이언트와 동일) */
    'xmas_wreath','xmas_shelf','xmas_sleigh','xmas_bell_tower',
    'xmas_gifts','xmas_cocoa_stall','xmas_snowman','xmas_tree',
    'xmas_background','xmas_floor','xmas_rug','xmas_snowglobe',
    /* 🌰 도토리 오두막 */
    'acorn_clock','acorn_shelf','acorn_bed','acorn_window',
    'acorn_chest','acorn_table','acorn_slippers','acorn_lamp',
    'acorn_background','acorn_floor','acorn_rug','acorn_display',
    /* 🐚 바닷속 진주 궁전 */
    'pearl_clock','pearl_shelf','pearl_bed','pearl_window',
    'pearl_box','pearl_table','pearl_accessory','pearl_lamp',
    'pearl_wallpaper','pearl_floor','pearl_rug','pearl_display',
    /* 🎨 알록달록 아틀리에 */
    'atelier_clock','atelier_shelf','atelier_bed','atelier_window',
    'atelier_box','atelier_table','atelier_accessory','atelier_lamp',
    'atelier_wallpaper','atelier_floor','atelier_rug','atelier_display',
    /* ⛏️ 광산 단품 가구 4종 (상시) */
    'mine_lantern','mine_ore_box','mine_rainbow_terrarium','mine_relic_stand'
  ]::text[]
$function$;

INSERT INTO public.furniture_effects (item_id, effect_no, value) VALUES
  ('mine_lantern',           '31', 2),
  ('mine_ore_box',           '32', 8),
  ('mine_rainbow_terrarium', '33', 4),
  ('mine_relic_stand',       '34', 5)
ON CONFLICT (item_id) DO UPDATE SET effect_no = EXCLUDED.effect_no, value = EXCLUDED.value;
