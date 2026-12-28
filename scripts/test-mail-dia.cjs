/* 우편 다이아 — 받자마자 상단 다이아가 바뀌고, 다른 재료로 잘못 들어가지 않으며, 기다리는 사이 계정이 바뀌면 반영하지 않는가
   실행: node scripts/test-mail-dia.cjs (playwright-core · CHROME_BIN) · 외부 요청은 모두 막고 서버는 흉내만 낸다 */
'use strict';
const { chromium } = require('playwright-core'), assert = require('assert'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL0 = 'http://127.0.0.1:8096/', eq = assert.deepStrictEqual;
const copy = v => JSON.parse(JSON.stringify(v));
const db = { coins: 1000, tickets: 0, seq: 3, state: null, dia: 40, hold: null };
const letter = (id, n) => ({ id, title: '선물', body: '', created_at: new Date().toISOString(), read: true, claimed: false, has_reward: true, reward_items: [{ key: 'dia', amount: n }] });
let mails = [letter(1, 50), letter(2, 5), letter(3, 5), letter(4, 9)];
const player = () => ({ id: 'p1', nickname: 'TEST', coins: db.coins, tickets: db.tickets, save_seq: db.seq, state: copy(db.state) });
async function handle(name, a) {
  if (name === 'get_player') return { ok: true, player: player(), coupons_used: 0 };
  if (name === 'save_player') { db.coins = a.p_coins; db.tickets = a.p_tickets; db.state = copy(a.p_state); db.seq++; return { ok: true, player: player(), save_seq: db.seq }; }
  if (name === 'get_dia_shop') return { ok: true, dia: db.dia, used: {} };
  if (name === 'claim_mail_reward') {
    const got = mails.filter(m => !m.claimed && (a.p_mail_id == null || m.id === a.p_mail_id)), n = got.reduce((s, m) => s + m.reward_items[0].amount, 0);
    got.forEach(m => { m.claimed = true; }); db.dia += n;
    if (db.hold) await db.hold;
    return { ok: true, claimed: got.map(m => m.id), rewards: { dia: n, items: { dia: n } }, dia: db.dia, mail: copy(mails), unread: 0, pending: 0, credits: {} };
  }
  if (/mail/.test(name)) return { ok: true, mail: copy(mails), unread: 0, pending: mails.filter(m => !m.claimed).length };
  return { ok: true };
}

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })).newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept());
    await p.exposeFunction('__rpc', (n, a) => handle(n, a));
    await p.addInitScript(() => {
      const q = { from() { return this; }, select() { return this; }, order() { return this; }, limit: () => Promise.resolve({ data: [] }), channel() { return this; }, on() { return this; }, subscribe() { return this; } };
      window.supabase = { createClient: () => ({ ...q, rpc: (n, a) => window.__rpc(n, a || {}).then(data => ({ data, error: null }), e => ({ data: null, error: { message: String(e) } })) }) };
    });
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(URL0 + '**', r => { const f = decodeURIComponent(new URL(r.request().url()).pathname); return r.fulfill({ path: ROOT + (f === '/' ? '/index.html' : f) }).catch(() => r.abort()); });
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.game);
    const game = await p.evaluate(() => JSON.parse(JSON.stringify(ClawTown.game.state)));
    Object.assign(game, { coins: 1000, lastCoin: Date.now() + 9e6, residentTour: { owner: 'p1', index: 99, done: true, skipped: true }, workshopTour: { owner: 'p1', index: 99, skipped: true, granted: true } });
    db.state = { game, myroom: {}, onboarding_completed: true };
    await p.evaluate(() => { localStorage.clear(); ClawTown.storage.set('account', { id: 'p1', token: 'tok', nickname: 'TEST', save_seq: 3 }); });
    await p.goto(URL0, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.ClawTown && ClawTown.cloud && ClawTown.cloud.isSynced());
    const dia = n => p.waitForFunction(n => document.getElementById('hudDia').textContent === String(n), n, { timeout: 5000 });
    const said = () => p.evaluate(() => document.getElementById('toast').textContent);
    await dia(40);
    await p.addStyleTag({ content: '#dailyBannerModal { display: none !important; }' });   /* 하루 한 번 뜨는 배너가 클릭을 가리지 않게 */
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); ClawMail.open(); });
    await p.waitForTimeout(500);
    eq(/다이아 ×50/.test(await p.locator('.mail-item').first().innerText()), true, '목록에 이름이 보인다');
    const claim = async id => { await p.locator(`[data-mail="${id}"], [data-open="${id}"]`).first().click(); await p.locator('[data-claim]').click(); };
    /* 1) 하나 받기 */
    await claim(1); await dia(90); eq(await said(), '🎁 다이아 50개 받았어요!');
    eq(await p.evaluate(() => (ClawTown.game.state.workshop || { stock: {} }).stock.dia), undefined, '공방 재료로 들어가지 않는다');
    /* 2) 기다리는 사이 다른 계정이 되면 옛 계정 다이아를 보이지 않는다 */
    let release; db.hold = new Promise(r => { release = r; });
    await p.evaluate(() => { const c = window.ClawCloud, real = c.account; window.__who = real; Object.defineProperty(c, 'account', { configurable: true, get: () => window.__who });
      window.__late = 0; const set = ClawTown.game.addCurrency; ClawTown.game.addCurrency = function () { window.__late++; return set.apply(this, arguments); }; });
    await p.evaluate(() => { const b = document.querySelector('[data-mailback], .mail-back'); if (b) b.click(); });
    await claim(4); await p.evaluate(() => { ClawTools.dia = 7; window.__real = window.__who; window.__who = { id: 'p2', token: 'x' }; });
    release(); db.hold = null; await p.waitForTimeout(400);
    eq(await p.evaluate(() => [ClawTools.dia === 99, document.getElementById('hudDia').textContent === '99']), [false, false], '늦은 답');
    await p.evaluate(() => { window.__who = window.__real; ClawTools.dia = 99; });
    /* 3) 모두 받기 */
    await p.evaluate(() => { const b = document.querySelector('[data-mailback], .mail-back'); if (b) b.click(); });
    await p.locator('[data-claimall]').click(); await dia(109); eq(await said(), '🎁 우편 2통의 보상을 받았어요 · 다이아 10개');
    eq(errors, []); console.log('mail dia OK');
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
