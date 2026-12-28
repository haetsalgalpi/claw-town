/* 마이룸 프리셋의 가구 효과 슬롯 저장·복원 — 실행: node scripts/test-preset-effect-slots.cjs (CHROME_BIN 필요, 외부 접속 차단) */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const eq = assert.deepStrictEqual, ROOT = path.resolve(__dirname, '..');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route('http://127.0.0.1:8086/**', r => {
      const u = decodeURIComponent(new URL(r.request().url()).pathname);
      return r.fulfill({ path: ROOT + (u === '/' ? '/index.html' : u) }).catch(() => r.abort());
    });
    await p.goto('http://127.0.0.1:8086/');
    await p.waitForFunction(() => window.MyRoom && window.MineLink && window.FurnitureFX && window.ClawTown.game);
    const r = await p.evaluate(() => {
      const M = window.MyRoom, S = M.state, out = {};
      const fx = window.MyRoomData.ROOM_ITEMS.filter(i => !i.rewardOnly && window.FurnitureFX.hasEffect(i.id)).map(i => i.id).slice(0, 5);
      const plain = window.MyRoomData.ROOM_ITEMS.find(i => !window.FurnitureFX.hasEffect(i.id)).id;
      const slots = v => { S.effectSlots = v.slice(); S.unlockedEffectSlots = v.length; };
      const [A, B, C, X, Y] = fx;
      [A, B, C].forEach(id => { S.owned[id] = true; }); S.owned[plain] = true; delete S.owned[X]; delete S.owned[Y];
      const sets = window.MineLink.mine().sets;
      slots([A, B, null]);
      const room = M.captureSet();
      out.captured = [room.effectSlots, [A, B, null]];
      S.effectSlots[0] = C;
      out.copy = [room.effectSlots[0], A];                       /* 저장본은 지금 슬롯과 따로 */
      sets[0] = { room: JSON.parse(JSON.stringify(room)), gear: [] };
      M.presetApply(0, 'room'); out.room = [S.effectSlots, [C, B, null]];
      M.presetApply(0, 'dolls'); out.dolls = [S.effectSlots, [C, B, null]];
      out.applied = [M.presetApply(0, 'all').ok, true]; out.all = [S.effectSlots, [A, B, null]];
      out.stored = [window.ClawTown.storage.get('myroom', {}).effectSlots, [A, B, null]];
      /* 옛 프리셋: 키가 없으면 지금 슬롯 유지 */
      delete sets[0].room.effectSlots; slots([null, C, A]);
      M.presetApply(0, 'all'); out.old = [S.effectSlots, [null, C, A]];
      /* 미보유 · 중복 · 효과 없는 가구 · 잘못된 값은 빼고 담는다 */
      sets[0].room.effectSlots = [X, A, A];
      const plan = M.presetApply(0, 'all').plan; out.unowned = [S.effectSlots, [null, A, null]];
      out.skipped = [plan.skippedFurniture.length, 1];
      sets[0].room.effectSlots = [plain, 7, 'nope']; M.presetApply(0, 'all'); out.junk = [S.effectSlots, [null, null, null]];
      /* 저장할 때 5칸이었어도 지금 열린 칸까지만 */
      slots([null, null, null]); sets[0].room.effectSlots = [A, B, null, C, null];
      M.presetApply(0, 'all'); out.locked = [[S.effectSlots, S.unlockedEffectSlots], [[A, B, null], 3]];
      /* 3칸 프리셋을 5칸이 열린 방에 적용해도 열린 칸은 줄지 않는다 */
      slots([null, null, null, null, C]); sets[0].room.effectSlots = [A, B, null];
      M.presetApply(0, 'all'); out.wider = [[S.effectSlots, S.unlockedEffectSlots], [[A, B, null, null, null], 5]];
      return out;
    });
    Object.keys(r).forEach(k => eq(r[k][0], r[k][1], k));
    eq(errors, [], '페이지 오류 없음');
    console.log('preset effect slots OK ' + Object.keys(r).length);
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
