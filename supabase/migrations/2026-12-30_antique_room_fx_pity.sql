-- 스테인드글라스 빛무리(antique_room_fx): 일일 도안 조각 2개 → 확정 천장 -1회 (효과 28 → 36)
-- 클라이언트 js/furniture-effects.js ITEM_ROWS 와 같은 값. 이 행이 바뀌면 하루 생산 우편에서도 빠진다.
-- 되돌리기: update public.furniture_effects set effect_no = '28', value = 2 where item_id = 'antique_room_fx';
update public.furniture_effects
   set effect_no = '36', value = -1
 where item_id = 'antique_room_fx' and effect_no = '28' and value = 2;
