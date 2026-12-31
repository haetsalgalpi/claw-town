/* =========================================================
   mailbox.js — 📬 우편함 (운영자 '클로타운 시장' → 유저 전용)
   · 받은 우편 목록 · 편지 상세 · 보상(코인·티켓·가구·칭호·특수 재화) 수령
   · '클로타운 시장' 으로 로그인했을 때만 ✉️ 우편 보내기 탭이 열린다
   · 유저끼리는 보낼 수 없다 (서버 send_admin_mail 이 시장 계정만 허용)
   anon 키 + 세션 토큰만 쓴다. 비밀번호·토큰을 콘솔에 남기지 않는다.
   ========================================================= */
(function(){
  'use strict';

  var Store = window.ClawTown.storage;

  /* ---------- 상태 ---------- */
  var M = {
    open: false,
    tab: 'inbox',          /* inbox | send */
    view: 'list',          /* list | detail */
    current: null,         /* 열어 둔 우편 id */
    mail: [],
    vouchers: {},
    unread: 0,
    pending: 0,
    badge: 0,
    admin: null,
    busy: '',
    loaded: false,
    error: '',
    sent: '',              /* 방금 보낸 우편 안내 */
    draft: null,           /* 보내기 탭 입력값 (다시 그려도 남는다) */
    items: [],             /* 보내기 탭에 담은 재화 줄 */
    pickKey: '',           /* 재화 고르기 드롭다운에서 고른 key */
    pickQty: 1             /* 담을 때 쓸 수량 */
  };

  /* ---------- 🎁 보낼 수 있는 재화 목록 ----------
     · key 는 서버(claim_mail_reward)가 알아보는 값과 같아야 한다.
       공방 재료 = workshop.stock, 정원 씨앗 = seed_1~4 → garden.seeds[1~4],
       dia = 다이아(서버 지갑), 그 밖의 key = game.vouchers. */
  var ITEM_GROUPS = [
    { id:'mat', label:'공방 재료', items:[
      { key:'cotton', name:'몽글솜',       icon:'☁️', img:'assets/workshop/cotton.webp' },
      { key:'thread', name:'실타래',       icon:'🧵', img:'assets/workshop/thread.webp' },
      { key:'cloth',  name:'자투리 원단',   icon:'🧶', img:'assets/workshop/cloth.webp' },
      { key:'button', name:'별빛 단추',     icon:'🔘', img:'assets/workshop/button.webp' },
      { key:'wood',   name:'목재',         icon:'🪵', img:'assets/workshop/wood.webp' },
      { key:'fabric', name:'패브릭',       icon:'🧷', img:'assets/workshop/fabric.webp' },
      { key:'paint',  name:'페인트',       icon:'🎨', img:'assets/workshop/paint.webp' },
      { key:'parts',  name:'장식 부품',     icon:'⚙️', img:'assets/workshop/parts.webp' },
      { key:'gem',    name:'별빛 보석',     icon:'💎', img:'assets/workshop/gem.webp' },
      { key:'piece',  name:'한정 도안 조각', icon:'📜', img:'assets/workshop/piece.webp' }
    ]},
    { id:'seed', label:'정원 씨앗', items:[
      { key:'seed_1', name:'일반 씨앗', icon:'🌱', img:'assets/garden/seed-cream.webp' },
      { key:'seed_2', name:'중급 씨앗', icon:'🌿', img:'assets/garden/seed-green.webp' },
      { key:'seed_3', name:'고급 씨앗', icon:'🍇', img:'assets/garden/seed-violet.webp' },
      { key:'seed_4', name:'희귀 씨앗', icon:'✨', img:'assets/garden/seed-star.webp' }
    ]},
    { id:'voucher', label:'특수 재화', items:[
      { key:'dia', name:'다이아', icon:'💎', img:'assets/ui/currency/diamond.png' },
      { key:'furniture_voucher', name:'가구 교환권', icon:'🎟️' },
      { key:'doll_voucher',      name:'인형 교환권', icon:'🧸' },
      { key:'title_voucher',     name:'칭호 교환권', icon:'🎖️' }
    ]}
  ];
  var ITEM_BY_KEY = {};
  ITEM_GROUPS.forEach(function(g){
    g.items.forEach(function(it){ ITEM_BY_KEY[it.key] = it; });
  });
  function itemMeta(key){ return ITEM_BY_KEY[String(key || '').toLowerCase()] || null; }
  var TITLE_ICON_PATH = 'assets/titles/';
  var TITLE_ICON_VER = 'AntiqueTitle1';
  var badgeTimer = null, lastBadgeAt = 0, lastAccId = null;
  var lastDailyAt = 0;

  /* ---------- 🗓️ 매일 가구 효과 생산 우편 ----------
     · 로그인: 서버 RPC(ensure_daily_furniture_mail)가 한국 시간 날짜로 하루 1통만 만든다.
     · 비로그인: 같은 규칙을 이 기기(localStorage)에서 지킨다 — 날짜 키로 하루 1통.
     · 수령하면 코인은 지갑으로, 공방 재료는 workshop.stock 으로 들어간다. */
  var LOCAL_KEY = 'fxDailyMail';
  var MAT_NAME = {
    cotton: ['몽글솜','☁️'], thread: ['실타래','🧵'], cloth: ['자투리 원단','🧶'],
    button: ['별빛 단추','🔘'], wood: ['목재','🪵'], fabric: ['패브릭','🧷'],
    paint: ['페인트','🎨'], parts: ['장식 부품','⚙️'], gem: ['별빛 보석','💎'], piece: ['도안 조각','📜']
  };
  function kstDay(offsetDays){
    var t = Date.now() + (offsetDays || 0) * 86400000;
    try { return new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }); }
    catch(e){
      return new Date(t + 9 * 3600000).toISOString().slice(0, 10);
    }
  }
  function localBox(){
    var box = null;
    try { box = Store.get(LOCAL_KEY, null); } catch(e){}
    if(!box || typeof box !== 'object' || !Array.isArray(box.mails)) box = { mails: [] };
    return box;
  }
  function localSave(box){ try { Store.set(LOCAL_KEY, box); } catch(e){} }
  /* 비로그인 — 하루 1통, 7일 보관 (규칙은 furniture-effects.js 와 같은 코드) */
  function syncLocalDaily(){
    var box = localBox();
    var FXE = window.FurnitureFX;
    if (FXE && FXE.ensureDailyBox) {
      var out = FXE.ensureDailyBox(box, kstDay(0), null, 7);
      box.mails = out.mails;
    }
    localSave(box);
    return box;
  }
  function localPending(box){
    return (box.mails || []).filter(function(m){ return m.has_reward && !m.claimed; }).length;
  }

  function $(id){ return document.getElementById(id); }
  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
    });
  }
  function num(n){ return Number(n || 0).toLocaleString('ko-KR'); }

  /* ---------- ⏳ 유효기간 ----------
     · 보내기 탭: 무제한(기본) / 1·3·7·14·30일 / 직접 일수 입력
     · 서버 send_admin_mail 의 p_expire_days → mailbox_messages.expires_at
     · 남은 기간은 D-7 · N시간 남음 으로 보여 준다 (서버도 지난 우편은 목록에서 뺀다) */
  var EXPIRE_CHOICES = [
    { key:'none', label:'무제한' },
    { key:'1',    label:'1일' },
    { key:'3',    label:'3일' },
    { key:'7',    label:'7일' },
    { key:'14',   label:'14일' },
    { key:'30',   label:'30일' },
    { key:'custom', label:'직접' }
  ];
  var EXPIRE_MAX = 365;
  /* 초안 → 서버에 보낼 일수 (무제한·잘못된 값은 null) */
  function expireDays(d){
    if (!d || !d.expire || d.expire === 'none') return null;
    var n = Math.floor(Number(d.expire === 'custom' ? d.expireDays : d.expire));
    return (n >= 1 && n <= EXPIRE_MAX) ? n : null;
  }
  function expireLeft(iso){
    if (!iso) return null;
    var t = new Date(iso).getTime();
    if (isNaN(t)) return null;
    var left = t - Date.now();
    if (left <= 0) return { expired:true, days:0, hours:0, short:'기간 만료', at:new Date(t) };
    var days = Math.ceil(left / 86400000);
    var hours = Math.max(1, Math.ceil(left / 3600000));
    return { expired:false, days:days, hours:hours,
             short: days <= 1 ? hours + '시간 남음' : 'D-' + days, at:new Date(t) };
  }
  function dayLabel(d){
    var now = new Date();
    return (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '년 ' : '') +
      (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }
  function expirePill(iso){
    var e = expireLeft(iso);
    if (!e) return '';
    return '<span class="mi-pill exp' + (e.expired || e.days <= 2 ? ' soon' : '') + '">⏳ ' + esc(e.short) + '</span>';
  }
  function expireLine(iso){
    var e = expireLeft(iso);
    if (!e) return '';
    return '<p class="letter-expire' + (e.expired || e.days <= 2 ? ' soon' : '') + '">' +
      (e.expired ? '⏳ 기간이 지난 우편이에요 · 보상을 받을 수 없어요'
                 : '⏳ ' + esc(e.short) + ' · ' + esc(dayLabel(e.at)) + '까지 보관해요') + '</p>';
  }
  /* 확인 카드·힌트에 쓸 한 줄 설명 */
  function expireSummary(d){
    var days = expireDays(d);
    if (!days) return '무제한';
    return days + '일 후 만료 · ' + dayLabel(new Date(Date.now() + days * 86400000)) + '까지';
  }
  function expireHint(d){
    if (!d || !d.expire || d.expire === 'none') return '지우지 않는 한 우편함에 계속 남아요.';
    var days = expireDays(d);
    if (!days) return '1 ~ ' + EXPIRE_MAX + '일 사이로 적어 주세요.';
    return days + '일 동안 우편함에 남아요. 지나면 목록에서 사라지고 보상도 받을 수 없어요.';
  }
  function account(){
    var a = window.ClawCloud && window.ClawCloud.account;
    return (a && a.id && a.token) ? a : null;
  }
  function me(){ return window.ClawCloud ? window.ClawCloud.account : null; }
  function rpc(name, params){ return window.ClawCloud.rpc(name, params); }
  function toast(msg){
    var g = window.ClawTown && window.ClawTown.game;
    if (g && g.toast) return g.toast(msg);
    console.log('[mail]', msg);
  }

  /* ---------- 작은 그림 ---------- */
  function envIcon(open, cls){
    return open
      ? '<svg class="' + (cls || 'mi-env') + '" viewBox="0 0 32 28" aria-hidden="true">' +
          '<path d="M3 8.4 16 2.6 29 8.4v13.2a2.4 2.4 0 0 1-2.4 2.4H5.4A2.4 2.4 0 0 1 3 21.6z" fill="#fff4e4" stroke="#c98f74" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path d="M3.6 8.8 16 17.4l12.4-8.6" fill="none" stroke="#e0a98d" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path d="M3.4 22.4 12.6 14M28.6 22.4 19.4 14" fill="none" stroke="#e8c3ae" stroke-width="1.4" stroke-linecap="round"/>' +
          '<path d="M16 6.2c2.2-3.2 6-1.6 6 1.2 0 2.4-3.4 4.4-6 6-2.6-1.6-6-3.6-6-6 0-2.8 3.8-4.4 6-1.2z" fill="#ffb8d2"/>' +
        '</svg>'
      : '<svg class="' + (cls || 'mi-env') + '" viewBox="0 0 32 28" aria-hidden="true">' +
          '<path d="M3 8.4 16 2.6 29 8.4v13.2a2.4 2.4 0 0 1-2.4 2.4H5.4A2.4 2.4 0 0 1 3 21.6z" fill="#fff8ec" stroke="#c98f74" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path d="M3 8.4 16 16.6 29 8.4" fill="#ffe9d6" stroke="#c98f74" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path d="M24.4 15.2c1.5-2.2 4.2-1.1 4.2.9 0 1.7-2.4 3.1-4.2 4.2-1.8-1.1-4.2-2.5-4.2-4.2 0-2 2.7-3.1 4.2-.9z" fill="#ff8fbc" opacity=".92"/>' +
        '</svg>';
  }
  function stampSVG(){
    return '<svg viewBox="0 0 48 48" aria-hidden="true">' +
      '<rect x="5" y="5" width="38" height="38" rx="7" fill="#fff6e8" stroke="#e8b7c4" stroke-width="2" stroke-dasharray="3.4 3"/>' +
      '<path d="M17 20h14a2 2 0 0 1 2 2v1.6a2.4 2.4 0 0 0 0 4.4V30a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2v-2.4a2.4 2.4 0 0 0 0-4.4V22a2 2 0 0 1 2-2z" fill="#ffe0ec" stroke="#d9739a" stroke-width="1.6"/>' +
      '<path d="M28 21.6v9" stroke="#d9739a" stroke-width="1.3" stroke-dasharray="1.8 1.8"/>' +
      '<circle cx="24" cy="35" r="1.6" fill="#ffb8d2"/></svg>';
  }
  /* ---------- 날짜 ---------- */
  function mailDate(iso){
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var now = new Date();
    var p = function(n){ return (n < 10 ? '0' : '') + n; };
    if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate())
      return p(d.getHours()) + ':' + p(d.getMinutes());
    if (d.getFullYear() === now.getFullYear())
      return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
  }
  function preview(body){
    var s = String(body || '').replace(/\s+/g, ' ').trim();
    return s.length > 78 ? s.slice(0, 78) + '…' : s;
  }

  /* ---------- 보상 칩 ---------- */
  function titleOf(id){
    var list = (window.ClawCloud && window.ClawCloud.titles) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function furnitureOf(id){
    var d = window.MyRoomData;
    return d && d.itemById ? d.itemById(id) : null;
  }
  function chipCoin(n){
    return '<span class="mc mc-coin"><i class="mc-ico" aria-hidden="true">🪙</i><span>코인</span><b>+' + num(n) + '</b></span>';
  }
  function chipTicket(n){
    return '<span class="mc mc-ticket"><i class="mc-ico" aria-hidden="true">🎟️</i><span>티켓</span><b>+' + num(n) + '</b></span>';
  }
  /* 🎫 광산 입장권 보상(reward_mine_tickets) — 단일 입장권 풀(state.mine.tickets)에 상한 없이 합산된다 */
  function chipMineTicket(n){
    return '<span class="mc mc-ticket"><i class="mc-ico" aria-hidden="true">🎫</i><span>광산 입장권</span><b>+' + num(n) + '</b></span>';
  }
  function chipFurniture(id){
    var it = furnitureOf(id);
    var name = it ? it.name : id;
    var thumb = it && it.img ? '<img class="mc-thumb" src="' + esc(it.img) + '" alt="" loading="lazy" decoding="async">' : '<i class="mc-ico" aria-hidden="true">🛋️</i>';
    return '<span class="mc mc-furni">' + thumb + '<span>' + esc(name) + '</span><b>가구</b></span>';
  }
  function chipTitle(id){
    var t = titleOf(id);
    var name = t ? t.name : id;
    var ico = t && t.icon
      ? '<img class="mc-thumb sq" src="' + TITLE_ICON_PATH + esc(t.icon) + '?v=' + TITLE_ICON_VER + '" alt="" loading="lazy" decoding="async">'
      : '<i class="mc-ico" aria-hidden="true">' + esc((t && t.emoji) || '🎖️') + '</i>';
    return '<span class="mc mc-title">' + ico + '<span>' + esc(name) + '</span><b>칭호</b></span>';
  }
  /* 🧸 인형 보상 — 기념 인형(reward_dolls)은 그림·이름을 그대로 보여 준다 */
  function dollOf(id){
    var g = window.ClawTown && window.ClawTown.game;
    return g && g.dollById ? g.dollById(id) : null;
  }
  function chipDoll(id){
    var d = dollOf(id);
    var name = d ? d.name : id;
    var img = d && d.img ? d.img : 'assets/dolls/' + esc(id) + '.png';
    return '<span class="mc mc-doll">' +
      '<img class="mc-thumb" src="' + esc(img) + '" alt="" loading="lazy" decoding="async">' +
      '<span>' + esc(name) + '</span><b>인형</b></span>';
  }
  /* 목록용 아주 작은 보상 미리보기 (아이콘 + 수치만) */
  function compactChips(m){
    var out = [];
    if (m.reward_coins > 0) out.push('<span class="mi-rw coin">🪙 ' + num(m.reward_coins) + '</span>');
    if (m.reward_tickets > 0) out.push('<span class="mi-rw ticket">🎟️ ' + num(m.reward_tickets) + '</span>');
    if (m.reward_mine_tickets > 0) out.push('<span class="mi-rw ticket">🎫 ' + num(m.reward_mine_tickets) + '</span>');
    (m.reward_furniture || []).forEach(function(id){
      var it = furnitureOf(id);
      out.push('<span class="mi-rw furni">🛋️ ' + esc(it ? it.name : '가구') + '</span>');
    });
    if (m.reward_title) {
      var t = titleOf(m.reward_title);
      out.push('<span class="mi-rw title">🎖️ ' + esc(t ? t.name : '칭호') + '</span>');
    }
    (m.reward_dolls || []).forEach(function(id){
      var d0 = dollOf(id);
      out.push('<span class="mi-rw doll">🧸 ' + esc(d0 ? d0.name : id) + '</span>');
    });
    (m.reward_items || []).forEach(function(it){
      var meta = itemMeta(it.key);
      out.push('<span class="mi-rw item">' +
        (it.key === 'gem' ? '<img class="lr-inline-ico" src="assets/workshop/gem.webp" alt="" width="16" height="16">' : esc((meta && meta.icon) || it.icon || '🎁')) + ' ' +
        esc((meta && meta.name) || it.name || it.key) + ' ×' + num(it.amount) + '</span>');
    });
    return out.length ? '<span class="mi-rewards">' + out.join('') + '</span>' : '';
  }
  function chipItem(it){
    var meta = itemMeta(it.key);
    var amt = Number(it.amount) || 1;
    var name = esc((meta && meta.name) || it.name || it.key || '특수 재화');
    var ico = meta && meta.img
      ? '<img class="mc-thumb" src="' + esc(meta.img) + '" alt="" loading="lazy" decoding="async">'
      : '<i class="mc-ico" aria-hidden="true">' + esc(it.icon || '🎁') + '</i>';
    return '<span class="mc mc-item">' + ico + '<span>' + name + '</span><b>×' + num(amt) + '</b></span>';
  }
  function rewardChips(mail, opts){
    if (!mail) return '';
    var out = '';
    if (mail.reward_coins > 0) out += chipCoin(mail.reward_coins);
    if (mail.reward_tickets > 0) out += chipTicket(mail.reward_tickets);
    if (mail.reward_mine_tickets > 0) out += chipMineTicket(mail.reward_mine_tickets);
    (mail.reward_furniture || []).forEach(function(id){ out += chipFurniture(id); });
    if (mail.reward_title) out += chipTitle(mail.reward_title);
    (mail.reward_dolls || []).forEach(function(id){ out += chipDoll(id); });
    (mail.reward_items || []).forEach(function(it){ out += chipItem(it); });
    if (!out) return opts && opts.empty ? '<span class="mc mc-none">보상 없이 마음을 전하는 편지</span>' : '';
    return '<div class="mail-chips">' + out + '</div>';
  }

  /* ---------- 머리 · 탭 ---------- */
  function head(){
    var n = M.mail.length;
    var sub = account()
      ? (n ? '클로타운 시장님이 보낸 편지 <b>' + n + '</b>통' : '클로타운 시장님이 보내는 소식함')
      : '로그인하면 마을에서 온 편지를 받을 수 있어요';
    return '<div class="mail-head">' +
      '<div class="mail-logo" aria-hidden="true">' +
        '<span class="ml-env">' + envIcon(false, 'ml-env-svg') + '</span>' +
        '<span class="ml-heart" aria-hidden="true">💌</span>' +
      '</div>' +
      '<h2>우편함</h2>' +
      '<p class="mail-sub">' + sub + '</p>' +
      '</div>';
  }
  function tabs(){
    /* 탭은 시장(받은 우편 / 우편 보내기)일 때만 — 일반 유저는 목록 하나뿐이라 숨긴다 */
    if (!account() || !(window.ClawCloud.isMayor && window.ClawCloud.isMayor())) return '';
    var html = '<div class="mail-tabs" role="tablist">' +
      '<button type="button" class="mail-tab' + (M.tab === 'inbox' ? ' on' : '') + '" data-mailtab="inbox" role="tab" aria-selected="' + (M.tab === 'inbox') + '">' +
        '<span aria-hidden="true">📬</span> 받은 우편' +
        (M.unread ? '<span class="mail-tab-n">' + M.unread + '</span>' : '') + '</button>';
    if (window.ClawCloud && window.ClawCloud.isMayor && window.ClawCloud.isMayor()) {
      html += '<button type="button" class="mail-tab' + (M.tab === 'send' ? ' on' : '') + '" data-mailtab="send" role="tab" aria-selected="' + (M.tab === 'send') + '">' +
        '<span aria-hidden="true">✉️</span> 우편 보내기</button>';
    }
    return html + '</div>';
  }

  /* 보낸이 '클로타운 시장' — 누르면 시장님 마이룸 구경으로 */
  function senderButton(cls){
    return '<button type="button" class="' + cls + '" data-sender="클로타운 시장" ' +
      'title="클로타운 시장님의 마이룸 구경" aria-label="클로타운 시장님의 마이룸 구경">' +
      '<span aria-hidden="true">🏠</span> 마이룸 구경</button>';
  }

  /* ---------- 받은 우편 목록 ---------- */
  function listPane(){
    if (!account()) {
      var box = syncLocalDaily();
      if (box.mails.length) {
        M.mail = box.mails;
        M.loaded = true;
        M.pending = localPending(box);
        return '<div class="mail-guest-note">💡 닉네임으로 로그인하면 계정의 가구 효과 생산품을 어느 기기에서나 받아요.</div>' +
          mailListHtml();
      }
      return '<div class="mail-guest">' +
        '<div class="mg-art" aria-hidden="true">' + envIcon(false, 'mg-env') + '</div>' +
        '<b>아직 누구인지 몰라요</b>' +
        '<p>닉네임으로 로그인하면 클로타운 시장님이 보낸 편지와 선물을 받을 수 있어요.</p>' +
        '<button type="button" class="mail-primary" data-maillogin="1">로그인 · 회원가입</button>' +
        '</div>';
    }
    if (M.error) {
      return '<div class="mail-guest"><div class="mg-art" aria-hidden="true">📭</div>' +
        '<b>우편함을 열지 못했어요</b><p>' + esc(M.error) + '</p>' +
        '<button type="button" class="mail-primary" data-mailreload="1">다시 불러오기</button></div>';
    }
    if (!M.loaded) {
      return '<div class="mail-loading" role="status">' +
        '<span class="ml-spin" aria-hidden="true"></span> 우편함을 열고 있어요…</div>';
    }
    if (!M.mail.length) {
      return '<div class="mail-guest mail-empty">' +
        '<div class="mg-art" aria-hidden="true">' + envIcon(false, 'mg-env') + '</div>' +
        '<b>아직 도착한 우편이 없어요</b>' +
        '<p>마을 소식과 선물은 여기로 조용히 배달돼요.</p>' +
        '</div>';
    }

    /* 내 특수 재화는 '내 정보' 모달로 옮겼다 — 우편함은 편지와 보상 수령만 */
    return mailListHtml();
  }
  /* 목록(로그인·비로그인이 같은 모양을 쓴다) */
  function mailListHtml(){
    var html = '';
    if (M.pending) {
      html += '<div class="mail-sum">' +
        '<span class="ms-ico" aria-hidden="true">🎁</span>' +
        '<span class="ms-txt"><b>받을 보상이 ' + M.pending + '통</b><small>한 번에 받아 둘 수 있어요</small></span>' +
        '<button type="button" class="mail-claim-all" data-claimall="1"' + (M.busy ? ' disabled' : '') + '>모두 받기</button>' +
        '</div>';
    }
    html += '<ul class="mail-list">';
    M.mail.forEach(function(m){
      var unread = !m.read_at;
      var claimable = m.has_reward && !m.claimed;
      var cls = 'mail-item' + (unread ? ' unread' : '') + (claimable ? ' reward' : '') + (m.claimed ? ' done' : '');
      html += '<li><div class="' + cls + '" data-mail="' + m.id + '" role="button" tabindex="0" aria-label="' + esc(m.title) + ' 편지 열기">' +
        '<span class="mi-stamp' + (unread ? ' is-new' : '') + '" aria-hidden="true">' + envIcon(!unread) + '</span>' +
        '<span class="mi-body">' +
          '<span class="mi-top"><b class="mi-title">' + esc(m.title) + '</b>' +
          '<span class="mi-date">' + esc(mailDate(m.created_at)) + '</span></span>' +
          (m.body ? '<span class="mi-preview">' + esc(preview(m.body)) + '</span>' : '<span class="mi-preview dim">내용 없이 보낸 편지</span>') +
          compactChips(m) +
          '<span class="mi-tags">' + senderButton('mi-from') +
            (claimable ? '<span class="mi-pill gift">🎁 보상 있음</span>' : '') +
            (m.claimed ? '<span class="mi-pill done">수령 완료</span>' : '') +
            expirePill(m.expires_at) +
          '</span>' +
        '</span>' +
        '</div></li>';
    });
    html += '</ul>';
    return html;
  }

  /* ---------- 편지 상세 ---------- */
  function findMail(id){
    for (var i = 0; i < M.mail.length; i++) if (String(M.mail[i].id) === String(id)) return M.mail[i];
    return null;
  }
  function detailPane(){
    var m = findMail(M.current);
    if (!m) { M.view = 'list'; return listPane(); }
    var claimable = m.has_reward && !m.claimed;
    var nick = (me() && me().nickname) || '마을 친구';
    var html = '<button type="button" class="mail-back" data-mailback="1"><span aria-hidden="true">←</span> 우편함</button>';
    html += '<article class="letter">' +
      '<span class="letter-stamp" aria-hidden="true">' + stampSVG() + '</span>' +
      '<div class="letter-from"><span class="lf-ico" aria-hidden="true">' + envIcon(false, 'lf-env') + '</span>' +
        '<span class="lf-txt"><b>클로타운 시장</b><small>' + esc(mailDate(m.created_at)) + '</small></span>' +
        senderButton('lf-visit') + '</div>' +
      expireLine(m.expires_at) +
      '<h3 class="letter-title">' + esc(m.title) + '</h3>' +
      '<p class="letter-body">' + (m.body ? esc(m.body).replace(/\n/g, '<br>') : '<span class="dim">(내용 없음)</span>') + '</p>' +
      '<div class="letter-sign"><span>' + esc(nick) + ' 님에게</span><b>클로타운 시장 드림</b></div>' +
      '</article>';
    if (m.has_reward) {
      html += '<div class="letter-gift">' +
        '<div class="lg-head"><span aria-hidden="true">🎁</span><b>' + (m.claimed ? '받은 선물' : '도착한 선물') + '</b></div>' +
        rewardChips(m) +
        '</div>';
    }
    if (claimable) {
      html += '<button type="button" class="mail-primary mail-claim' + (M.busy ? ' is-busy' : '') + '" data-claim="' + m.id + '"' + (M.busy ? ' disabled' : '') + '>' +
        '<span aria-hidden="true">🎁</span> ' + (M.busy === 'claim' ? '받는 중…' : '보상 받기') + '</button>';
    } else if (m.has_reward && m.claimed) {
      html += '<p class="mail-claimed">🎁 ' + esc(mailDate(m.claimed_at)) + '에 보상을 받았어요 · 일주일 뒤 우편함에서 사라져요</p>';
    }
    return html;
  }

  /* ---------- 우편 보내기 (시장 전용) ---------- */
  function ensureDraft(){
    if (!M.draft) {
      M.draft = { target:'all', limit:10, nicks:'', title:'', body:'',
                  coins:'', tickets:'', furniture:'', dolls:'', title_id:'',
                  expire:'none', expireDays:'' };
      M.items = [];
    }
  }
  function itemRowHtml(it, i){
    var meta = itemMeta(it.key);
    var ico = meta && meta.img
      ? '<img class="msi-img" src="' + esc(meta.img) + '" alt="" loading="lazy" decoding="async">'
      : '<span class="msi-ico" aria-hidden="true">' + esc(it.icon || '🎁') + '</span>';
    var body = meta
      ? '<span class="msi-label">' + esc(meta.name) + '</span>' +
        '<span class="msi-tag">' + esc(it.key) + '</span>'
      : '<input class="msi-name" data-itemfield="name" data-i="' + i + '" value="' + esc(it.name || '') + '" placeholder="이름 (가구 교환권)" maxlength="40">' +
        '<input class="msi-key" data-itemfield="key" data-i="' + i + '" value="' + esc(it.key || '') + '" placeholder="key" maxlength="40" inputmode="latin">';
    return '<div class="ms-item" data-itemrow="' + i + '">' + ico + body +
      '<input class="msi-amt" data-itemfield="amount" data-i="' + i + '" value="' + esc(it.amount || 1) + '" type="number" min="1" max="100000" inputmode="numeric" aria-label="수량">' +
      '<button type="button" class="msi-del" data-itemdel="' + i + '" aria-label="재화 빼기">✕</button>' +
      '</div>';
  }
  /* 고르기 드롭다운 — 공방 재료 / 정원 씨앗 / 특수 재화 묶음 */
  function itemOptions(){
    var out = '<option value="">— 재화 고르기 —</option>';
    ITEM_GROUPS.forEach(function(g){
      out += '<optgroup label="' + esc(g.label) + '">';
      g.items.forEach(function(it){
        out += '<option value="' + esc(it.key) + '"' + (M.pickKey === it.key ? ' selected' : '') + '>' +
          esc(it.name) + '</option>';
      });
      out += '</optgroup>';
    });
    return out;
  }
  function sendPane(){
    ensureDraft();
    var d = M.draft;
    var players = M.admin && typeof M.admin.players === 'number' ? M.admin.players : null;
    var targetHint = d.target === 'first_n'
      ? '가입이 빠른 순서로 앞에서 ' + (Number(d.limit) || 1) + '명에게 보내요'
      : d.target === 'nicknames'
        ? '닉네임을 쉼표로 구분해 적어 주세요'
        : (players !== null ? '지금 마을에 있는 유저 ' + players + '명 모두에게 보내요' : '마을의 모든 유저에게 보내요');

    var html = '<form class="ms-form" id="mailSendForm" novalidate>' +
      '<div class="ms-field">' +
        '<label>받는 사람</label>' +
        '<div class="ms-seg" role="tablist">' +
          ['all|전체 유저', 'first_n|초기 N명', 'nicknames|특정 닉네임'].map(function(pair){
            var p = pair.split('|');
            return '<button type="button" class="ms-seg-btn' + (d.target === p[0] ? ' on' : '') + '" data-target="' + p[0] + '" role="tab" aria-selected="' + (d.target === p[0]) + '">' + p[1] + '</button>';
          }).join('') +
        '</div>' +
        '<p class="ms-hint">' + esc(targetHint) + '</p>' +
        (d.target === 'first_n'
          ? '<div class="ms-inline"><input id="msLimit" type="number" min="1" max="1000000" value="' + esc(Number(d.limit) || 10) + '" inputmode="numeric"><span>명</span></div>'
          : '') +
        (d.target === 'nicknames'
          ? '<div class="ms-inline wide"><input id="msNicks" type="text" value="' + esc(d.nicks) + '" placeholder="닉네임, 닉네임" autocomplete="off"></div>'
          : '') +
      '</div>' +
      '<div class="ms-field"><label>제목</label>' +
        '<input id="msTitle" type="text" maxlength="80" value="' + esc(d.title) + '" placeholder="예: 얼리버드 감사 선물"></div>' +
      '<div class="ms-field"><label>내용</label>' +
        '<textarea id="msBody" rows="4" maxlength="4000" placeholder="마을 친구에게 전할 말을 적어 주세요">' + esc(d.body) + '</textarea></div>' +

      '<div class="ms-field ms-field-expire"><label>⏳ 유효기간</label>' +
        '<div class="ms-chips" role="group" aria-label="유효기간">' +
          EXPIRE_CHOICES.map(function(c){
            var on = (d.expire || 'none') === c.key;
            return '<button type="button" class="ms-chip' + (on ? ' on' : '') + '" data-expire="' + c.key + '" aria-pressed="' + on + '">' + esc(c.label) + '</button>';
          }).join('') +
        '</div>' +
        (d.expire === 'custom'
          ? '<div class="ms-inline"><input id="msExpireDays" type="number" min="1" max="' + EXPIRE_MAX + '" inputmode="numeric" value="' + esc(d.expireDays || '') + '" placeholder="7" aria-label="유효기간 일수"><span>일</span></div>'
          : '') +
        '<p class="ms-hint">' + esc(expireHint(d)) + '</p>' +
      '</div>' +

      '<fieldset class="ms-rewards"><legend>🎁 보상 <small>없어도 보낼 수 있어요</small></legend>' +
        '<div class="ms-row">' +
          '<label class="ms-mini"><span aria-hidden="true">🪙</span>코인' +
            '<input id="msCoins" type="number" min="0" max="1000000" inputmode="numeric" value="' + esc(d.coins) + '" placeholder="0"></label>' +
          '<label class="ms-mini"><span aria-hidden="true">🎟️</span>티켓' +
            '<input id="msTickets" type="number" min="0" max="1000" inputmode="numeric" value="' + esc(d.tickets) + '" placeholder="0"></label>' +
        '</div>' +
        '<div class="ms-row">' +
          '<label class="ms-mini wide"><span aria-hidden="true">🛋️</span>가구 id' +
            '<input id="msFurniture" type="text" value="' + esc(d.furniture) + '" placeholder="pearl_lamp, acorn_lamp" autocomplete="off"></label>' +
        '</div>' +
        '<div class="ms-row">' +
          '<label class="ms-mini wide"><span aria-hidden="true">🧸</span>인형 id' +
            '<input id="msDolls" type="text" value="' + esc(d.dolls) + '" placeholder="pini_pink, gipi_butter" autocomplete="off"></label>' +
        '</div>' +
        '<div class="ms-row">' +
          '<label class="ms-mini wide"><span aria-hidden="true">🎖️</span>칭호' +
            '<select id="msTitleId">' + titleOptions(d.title_id) + '</select></label>' +
        '</div>' +
        '<div class="ms-special">' +
          '<div class="ms-special-head"><b>✨ 재화 담기</b><small>공방 재료 · 정원 씨앗 · 교환권</small></div>' +
          '<div class="ms-pick">' +
            '<select id="msItemPick" aria-label="담을 재화 고르기">' + itemOptions() + '</select>' +
            '<input id="msItemQty" type="number" min="1" max="100000" value="' + esc(M.pickQty || 1) + '" inputmode="numeric" aria-label="수량">' +
            '<button type="button" class="ms-pick-add" data-addpicked="1">담기</button>' +
          '</div>' +
          (M.items.length
            ? '<div class="ms-items">' + M.items.map(itemRowHtml).join('') + '</div>'
            : '<p class="ms-none">아직 담은 재화가 없어요</p>') +
          '<button type="button" class="ms-additem" data-additem="1">＋ 직접 입력 (key)</button>' +
        '</div>' +
      '</fieldset>' +

      '<div class="ms-confirm" id="msConfirm" hidden></div>' +
      '<button type="submit" class="mail-primary mail-send"' + (M.busy ? ' disabled' : '') + '>' +
        '<span aria-hidden="true">✉️</span> ' + (M.busy === 'send' ? '보내는 중…' : '우편 보내기') + '</button>' +
      '<p class="ms-warn">보낸 우편은 취소할 수 없어요. 대상을 다시 확인해 주세요.</p>' +
      '</form>';

    if (M.sent) html = '<div class="ms-sent">✅ ' + esc(M.sent) + '</div>' + html;

    var recent = (M.admin && M.admin.recent) || [];
    if (recent.length) {
      html += '<div class="ms-recent"><h4>최근 보낸 우편</h4><ul>';
      recent.forEach(function(r){
        var tgt = r.target_type === 'all' ? '전체 ' + (r.targets || 0) + '명'
          : r.target_type === 'first_n' ? '초기 ' + (r.target_limit || 0) + '명'
          : '지정 ' + (r.targets || 0) + '명';
        var bits = [];
        if (r.reward_coins > 0) bits.push('🪙' + num(r.reward_coins));
        if (r.reward_tickets > 0) bits.push('🎟️' + num(r.reward_tickets));
        if ((r.reward_furniture || []).length) bits.push('🛋️' + r.reward_furniture.length);
        if (r.reward_title) bits.push('🎖️');
        if ((r.reward_dolls || []).length) bits.push('🧸' + r.reward_dolls.length);
        (r.reward_items || []).forEach(function(it){
          var meta = itemMeta(it.key);
          bits.push(esc((meta && meta.name) || it.name || it.icon || '🎁') + ' ' + num(it.amount));
        });
        var ex = expireLeft(r.expires_at);
        if (ex) bits.push('⏳ ' + esc(ex.short));
        html += '<li><span class="mr-title">' + esc(r.title) + '</span>' +
          '<span class="mr-meta">' + esc(tgt) + ' · ' + esc(mailDate(r.created_at)) +
          ' · 받음 ' + (r.claimed || 0) + '/' + (r.targets || 0) + '</span>' +
          (bits.length ? '<span class="mr-bits">' + bits.join(' ') + '</span>' : '') +
          '</li>';
      });
      html += '</ul></div>';
    }
    return html;
  }
  function titleOptions(sel){
    var list = (window.ClawCloud && window.ClawCloud.titles) || [];
    var out = '<option value="">— 없음 —</option>';
    list.forEach(function(t){
      if (!t || !t.id) return;
      out += '<option value="' + esc(t.id) + '"' + (sel === t.id ? ' selected' : '') + '>' + esc((t.emoji || '🎖️') + ' ' + t.name) + '</option>';
    });
    return out;
  }

  /* ---------- 그리기 ---------- */
  function paneHtml(){
    if (!account() || M.tab === 'inbox') return M.view === 'detail' ? detailPane() : listPane();
    if (!(window.ClawCloud.isMayor && window.ClawCloud.isMayor())) return listPane();
    return sendPane();
  }
  function render(){
    var body = $('mailBody');
    if (!body) return;
    body.innerHTML = head() + tabs() + '<div class="mail-pane">' + paneHtml() + '</div>';
    bind();
  }
  function renderList(){
    /* 목록만 다시 그린다 (스크롤 유지) */
    var pane = document.querySelector('#mailBody .mail-pane');
    if (!pane) return render();
    var top = pane.scrollTop;
    pane.innerHTML = M.view === 'detail' ? detailPane() : listPane();
    pane.scrollTop = top;
    bind();
  }

  /* ---------- 이벤트 ---------- */
  function bind(){
    var body = $('mailBody');
    if (!body) return;

    body.querySelectorAll('[data-mailtab]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var tab = btn.getAttribute('data-mailtab');
        if (tab === M.tab) return;
        M.tab = tab; M.view = 'list'; M.current = null; M.sent = '';
        render();
      });
    });
    body.querySelectorAll('[data-mail]').forEach(function(row){
      row.addEventListener('click', function(ev){
        if (ev.target && ev.target.closest && ev.target.closest('[data-sender]')) return;
        openDetail(row.getAttribute('data-mail'));
      });
      row.addEventListener('keydown', function(ev){
        if (ev.key !== 'Enter' && ev.key !== ' ') return;
        ev.preventDefault();
        openDetail(row.getAttribute('data-mail'));
      });
    });
    body.querySelectorAll('[data-sender]').forEach(function(btn){
      btn.addEventListener('click', function(ev){
        ev.stopPropagation();
        ev.preventDefault();
        visitSender(btn.getAttribute('data-sender'));
      });
    });
    body.querySelectorAll('[data-mailback]').forEach(function(btn){
      btn.addEventListener('click', function(){ M.view = 'list'; M.current = null; render(); });
    });
    body.querySelectorAll('[data-claim]').forEach(function(btn){
      btn.addEventListener('click', function(){ claim(btn.getAttribute('data-claim')); });
    });
    body.querySelectorAll('[data-claimall]').forEach(function(btn){
      btn.addEventListener('click', function(){ claim(null); });
    });
    body.querySelectorAll('[data-mailreload]').forEach(function(btn){
      btn.addEventListener('click', function(){ load(true); });
    });
    body.querySelectorAll('[data-maillogin]').forEach(function(btn){
      btn.addEventListener('click', function(){
        close();
        setTimeout(function(){ window.ClawCloud.open('info'); }, 240);
      });
    });

    var form = $('mailSendForm');
    if (form) bindSend(form);
  }

  function visitSender(nickname){
    if (!nickname) return;
    if (!window.ClawCloud || !window.ClawCloud.visitMyRoom) return;
    var active = document.querySelector('.screen.active');
    var back = active ? active.id.replace(/^screen-/, '') : 'town';
    close();
    window.ClawCloud.visitMyRoom(nickname, { returnScreen: back });
  }
  function openDetail(id){
    M.current = id;
    M.view = 'detail';
    render();
    var mail = findMail(id);
    var card = document.querySelector('#mailModal .modal-card');
    if (card) card.scrollTop = 0;
    if (mail && !mail.read_at) markRead(id);
  }
  function markRead(id){
    var a = account(); if (!a) return;
    rpc('mark_mail_read', { p_player_id: a.id, p_secret: a.token, p_mail_id: Number(id) })
      .then(function(r){
        if (!r || r.ok === false) return;
        applyList(r);
        updateBadge();
        /* 상세를 보고 있는 중이면 조용히 목록만 갱신 */
        if (M.open) renderList();
      });
  }

  function applyList(r){
    if (!r || r.ok === false) return false;
    if (Array.isArray(r.mail)) M.mail = r.mail.map(function(mail){
      if (mail.claimed || !mail.reward_furniture?.length) return mail;
      return Object.assign({}, mail, {reward_furniture: eligibleFurniture(mail.reward_furniture)});
    });
    if (typeof r.unread === 'number') M.unread = r.unread;
    if (typeof r.pending === 'number') M.pending = r.pending;
    if (typeof r.badge === 'number') M.badge = r.badge;
    else M.badge = M.unread + M.pending;
    if (r.vouchers && typeof r.vouchers === 'object') setVouchers(r.vouchers);
    if (r.admin !== undefined) M.admin = r.admin;
    M.loaded = true;
    M.error = '';
    return true;
  }
  /* 우편함이 받은 최신 특수 재화 — 게임 세이브와 같은 값을 보게 맞춰 둔다.
     그래야 수령 직후 '내 정보'를 열어도 바로 최신으로 보인다. */
  function setVouchers(v){
    M.vouchers = v;
    try {
      var g = window.ClawTown && window.ClawTown.game;
      if (g && g.state) g.state.vouchers = v;
    } catch (e) {}
  }
  function updateBadge(){
    var btn = $('btnMail'), badge = $('mailBadge');
    if (!btn || !badge) return;
    var n = M.badge || 0;
    /* 비로그인도 이 기기의 가구 효과 생산 우편은 배지로 알린다 */
    badge.hidden = !n;
    badge.textContent = n > 99 ? '99+' : String(n);
    btn.classList.toggle('has-mail', !!n);
    btn.setAttribute('aria-label', n ? '우편함 · 새 우편 ' + n + '통' : '우편함');
    badge.classList.toggle('many', n > 9);
  }

  /* ---------- 불러오기 ---------- */
  var loadingMailbox = null;
  function load(force){
    var a = account();
    if (!a) {
      var box = syncLocalDaily();
      M.mail = box.mails;
      M.loaded = true;
      M.error = '';
      M.pending = localPending(box);
      M.badge = M.pending;
      M.vouchers = {};
      updateBadge();
      if (M.open) render();
      return Promise.resolve();
    }
    if (M.busy === 'load') return loadingMailbox;
    M.busy = 'load';
    if (M.open && !M.loaded) render();
    loadingMailbox = rpc('get_my_mailbox', { p_player_id: a.id, p_secret: a.token })
      .then(function(r){
        M.busy = '';
        lastBadgeAt = Date.now();
        if (!r || r.ok === false) {
          M.error = (r && r.error) || '우편함을 불러오지 못했어요';
          M.loaded = false;
          if (M.open) render();
          updateBadge();
          return;
        }
        applyList(r);
        updateBadge();
        if (M.open) render();
      })
      .catch(function(){
        M.busy = '';
        M.error = '연결을 확인한 뒤 다시 시도해 주세요';
        if (M.open) render();
      });
    return loadingMailbox;
  }
  function refreshBadgeQuiet(force){
    if (!account() || M.busy) return;
    if (!force && Date.now() - lastBadgeAt < 15000) return;
    if (M.open) return;
    load(false);
  }

  /* ---------- 보상 수령 ---------- */
  function eligibleFurniture(ids){
    return (ids || []).filter(function(id){ if (id === 'cozy_first_bed') {
        return !window.ClawTown.game.state.residentTour?.workshopWelcome && !window.MyRoom?.state.owned[id];
      }
      return id !== 'citizen_certificate'; });
  }

  function grantLocal(r){
    var g = window.ClawTown && window.ClawTown.game;
    if (!g || !g.state) return;
    var st = g.state;
    var credits = r.credits || {};
    st.mailbox = {
      coinCredits: Number(credits.coins) || 0,
      ticketCredits: Number(credits.tickets) || 0
    };
    if (r.vouchers && typeof r.vouchers === 'object') st.vouchers = r.vouchers;
    var rewards = r.rewards || {};
    /* ✨ 가구 효과 생산품 — 공방 재료 보관함(st.workshop.stock)으로 */
    var mats = rewards.items;
    if (mats && typeof mats === 'object') {
      var ws = (st.workshop && typeof st.workshop === 'object') ? st.workshop :
        { revision: 0, stock: {}, plans: {}, locked: {}, crafted: {}, gift: -1 };
      ws.stock = (ws.stock && typeof ws.stock === 'object') ? ws.stock : {};
      Object.keys(mats).forEach(function(k){
        if (k === 'coins' || k === 'dia') return;
        ws.stock[k] = (Number(ws.stock[k]) || 0) + (Number(mats[k]) || 0);
      });
      ws.revision = (Number(ws.revision) || 0) + 1;
      st.workshop = ws;
    }
    /* 🌿 관리자 우편의 정원 씨앗 — garden.seeds[1..4] 로 (정원 씨앗 상점과 같은 칸) */
    var seeds = rewards.seeds;
    if (seeds && typeof seeds === 'object') {
      var gd = (st.garden && typeof st.garden === 'object' && !Array.isArray(st.garden)) ? st.garden : {
        v: 2, can: 1, unlocked: 3, plots: [null,null,null,null,null,null,null,null,null],
        dex: {}, seeds: {}, harvests: 0, planted: 0, dexRewards: {}, bulk: false, tour: null, seen: 0
      };
      gd.seeds = (gd.seeds && typeof gd.seeds === 'object' && !Array.isArray(gd.seeds)) ? gd.seeds : {};
      Object.keys(seeds).forEach(function(k){
        var id = Number(k);
        if (!(id >= 1 && id <= 4)) return;
        gd.seeds[id] = (Number(gd.seeds[id]) || 0) + (Number(seeds[k]) || 0);
      });
      if (!Array.isArray(gd.plots)) gd.plots = [null,null,null,null,null,null,null,null,null];
      gd.revision = (Number(gd.revision) || 0) + 1;
      st.garden = gd;
    }
    if (rewards.title) {
      st.mailTitles = st.mailTitles || {};
      st.mailTitles[rewards.title] = true;
    }
    var furn = rewards.furniture || [];
    if (furn.length) {
      var mr = Store.get('myroom', null) || {};
      mr.owned = mr.owned || {};
      furn.forEach(function(id){ mr.owned[id] = true; });
      Store.set('myroom', mr);
      /* 메모리에 들고 있는 마이룸 상태에도 반영 — 새로고침 없이 바로 소장·장착되도록 */
      try { if (window.MyRoom && window.MyRoom.absorbOwned) window.MyRoom.absorbOwned(furn); } catch (e) {}
      try { if (window.MyRoom && window.MyRoom.render && document.querySelector('#screen-myroom.active')) window.MyRoom.render('myroom'); } catch (e) {}
    }
    /* 🧸 인형 보상 — 기념 인형은 도감(found)과 보유(got)에 함께 기록한다.
       서버(claim_mail_reward)도 같은 값을 적어 두지만, 이 기기 화면에 바로 보이려면 여기서도 반영해야 한다. */
    var dolls = rewards.dolls || [];
    if (dolls.length) {
      if (!st.got || typeof st.got !== 'object') st.got = {};
      if (!st.found || typeof st.found !== 'object') st.found = {};
      dolls.forEach(function(id){
        if (!/^[a-z0-9_]{1,40}$/.test(String(id || ''))) return;
        st.got[id] = (Number(st.got[id]) || 0) + 1;
        st.found[id] = true;
      });
      try { if (window.ClawTown.refreshFriends) window.ClawTown.refreshFriends(); } catch (e) {}
    }
    /* 💎 다이아 — 서버가 알려 준 잔액을 그대로 쓴다. 상단 바는 다이아 상점 잔액을 읽는다 */
    if (typeof r.dia === 'number' && window.ClawTools) window.ClawTools.dia = r.dia;
    var c = Number(rewards.coins) || 0, t = Number(rewards.tickets) || 0;
    if (c || t) g.addCurrency(c, t, 'mail');
    else if (g.refreshWallet) g.refreshWallet();
    /* 🎫 광산 입장권(mineTickets) — 단일 입장권 풀 state.mine.tickets 에 상한 없이 합산.
       서버 응답의 tickets {day, count} 가 정본이라 함께 오면 그 값으로 맞추고,
       없을 때만 rewards.mineTickets 만큼 더한다. */
    var mt = Number(rewards.mineTickets) || 0;
    var sv = r.tickets;
    try {
      var ML = window.MineLink;
      if (sv && typeof sv === 'object' && typeof sv.day === 'string' && isFinite(Number(sv.count)) && ML && ML.setTickets) {
        ML.setTickets(sv);
      } else if (mt > 0 && ML && ML.addBonusTickets) {
        ML.addBonusTickets(mt);
      } else if (mt > 0) {
        if (!st.mine || typeof st.mine !== 'object') st.mine = {};
        var tk0 = (st.mine.tickets && typeof st.mine.tickets === 'object') ? st.mine.tickets : { day: '', count: 5 };
        st.mine.tickets = Object.assign({}, tk0, { count: (Number(tk0.count) || 0) + mt });
      }
    } catch (e) {}
    if (r.player && window.ClawCloud.applyGrant) {
      var stock = Object.assign({}, mats), got = {};
      delete stock.coins; delete stock.dia;
      dolls.forEach(function(id){ got[id] = (got[id] || 0) + 1; });
      window.ClawCloud.applyGrant(r.player, { coins:c, tickets:t, stock:stock, got:got });
    }
    if (window.ClawCloud && window.ClawCloud.pushSave) window.ClawCloud.pushSave();
  }
  function claimToast(rewards){
    var bits = [];
    if (rewards.coins > 0) bits.push('+' + num(rewards.coins) + ' 코인');
    if (rewards.tickets > 0) bits.push('+' + num(rewards.tickets) + ' 티켓');
    if (rewards.dia > 0) bits.push('다이아 ' + num(rewards.dia) + '개');
    if (rewards.mineTickets > 0) bits.push('광산 입장권 +' + num(rewards.mineTickets));
    if ((rewards.furniture || []).length) bits.push('가구 ' + rewards.furniture.length + '개');
    if ((rewards.dolls || []).length) {
      bits.push(rewards.dolls.map(function(id){
        var d0 = dollOf(id);
        return (d0 ? d0.name : id) + ' 인형';
      }).join(' · '));
    }
    if (rewards.title) {
      var t = titleOf(rewards.title);
      bits.push((t ? t.name : '새 칭호') + ' 칭호');
    }
    if (rewards.items && typeof rewards.items === 'object') {
      Object.keys(rewards.items).forEach(function(k){
        if (k === 'dia') return;
        var meta = itemMeta(k);
        var meta2 = (!meta && MAT_NAME[k]) ? MAT_NAME[k] : null;
        bits.push((meta ? meta.name : (meta2 ? meta2[0] : k)) + ' ' + num(rewards.items[k]));
      });
    }
    if (rewards.seeds && typeof rewards.seeds === 'object') {
      Object.keys(rewards.seeds).forEach(function(k){
        var meta = itemMeta('seed_' + k);
        bits.push((meta ? meta.name : '정원 씨앗 ' + k) + ' ' + num(rewards.seeds[k]));
      });
    }
    return bits.length ? '🎁 ' + bits.join(' · ') + ' 받았어요!' : '🎁 선물을 받았어요';
  }
  /* 비로그인 — 이 기기 우편함의 생산품 수령 (id 가 없으면 받을 것 모두) */
  function claimLocal(id){
    var g = window.ClawTown && window.ClawTown.game;
    if (!g || !g.state) return;
    var FXE = window.FurnitureFX;
    if (!FXE || !FXE.claimDailyBox) return;
    var box = localBox();
    var out = FXE.claimDailyBox(box, id, new Date().toISOString());
    if (!out.claimed.length) { toast('이미 받은 보상이에요'); return; }
    box.mails = out.mails;
    localSave(box);
    var st = g.state;
    var ws = (st.workshop && typeof st.workshop === 'object') ? st.workshop :
      { revision: 0, stock: {}, plans: {}, locked: {}, crafted: {}, gift: -1 };
    ws.stock = (ws.stock && typeof ws.stock === 'object') ? ws.stock : {};
    Object.keys(out.items).forEach(function(k){ ws.stock[k] = (Number(ws.stock[k]) || 0) + out.items[k]; });
    ws.revision = (Number(ws.revision) || 0) + 1;
    st.workshop = ws;
    if (out.coins > 0 && g.earnCoins) g.earnCoins(out.coins);
    else if (g.writeProfile) g.writeProfile();
    var bits = [];
    if (out.coins > 0) bits.push('+' + num(out.coins) + ' 코인');
    Object.keys(out.items).forEach(function(k){
      var meta = MAT_NAME[k] || [k, '🎁'];
      bits.push(meta[0] + ' ' + num(out.items[k]));
    });
    toast('🎁 ' + (bits.length ? bits.join(' · ') + ' 받았어요!' : '선물을 받았어요'));
    M.mail = box.mails;
    M.pending = localPending(box);
    M.badge = M.pending;
    updateBadge();
    render();
  }
  function claim(id){
    if (String(id || '').indexOf('local-') === 0) { claimLocal(id); return; }
    var a = account();
    if (!a || M.busy) return;
    M.busy = 'claim';
    render();
    rpc('claim_mail_reward', {
      p_player_id: a.id, p_secret: a.token,
      p_mail_id: id == null ? null : Number(id)
    }).then(function(r){
      M.busy = '';
      /* 기다리는 사이 계정이 바뀌었으면 늦은 답을 쓰지 않는다. 받은 보상은 서버에 있어 다시 로그인하면 보인다 */
      var now = account();
      if (!now || now.id !== a.id || now.token !== a.token) { render(); return; }
      if (!r || r.ok === false) {
        toast((r && r.error) || '보상을 받지 못했어요 · 잠시 후 다시 시도해 주세요');
        render();
        return;
      }
      applyList(r);
      updateBadge();
      var got = r.claimed || [];
      if (!got.length) {
        toast('이미 받은 보상이에요');
        render();
        return;
      }
      if(r.rewards?.furniture) r.rewards.furniture = eligibleFurniture(r.rewards.furniture);
      grantLocal(r);
      if (got.length === 1) toast(claimToast(r.rewards || {}));
      else {
        var rw = r.rewards || {};
        var kinds = Object.keys(rw.items || {}).filter(function(k){ return k !== 'dia'; }).length + Object.keys(rw.seeds || {}).length;
        toast('🎁 우편 ' + got.length + '통의 보상을 받았어요' +
          (rw.coins ? ' · +' + num(rw.coins) + ' 코인' : '') +
          (rw.tickets ? ' · +' + num(rw.tickets) + ' 티켓' : '') +
          (rw.dia ? ' · 다이아 ' + num(rw.dia) + '개' : '') +
          (rw.mineTickets ? ' · 광산 입장권 +' + num(rw.mineTickets) : '') +
          (kinds ? ' · 재화 ' + kinds + '종' : ''));
      }
      render();
    }).catch(function(){
      M.busy = '';
      toast('연결을 확인한 뒤 다시 시도해 주세요');
      render();
    });
  }

  /* ---------- 🗓️ 오늘 몫 확인 (로그인) ---------- */
  function ensureDaily(force){
    var a = account();
    if (!a) return Promise.resolve(null);
    if (!force && Date.now() - lastDailyAt < 60000) return Promise.resolve(null);
    lastDailyAt = Date.now();
    return rpc('ensure_daily_furniture_mail', { p_player_id: a.id, p_secret: a.token })
      .then(function(r){
        if (!r || r.ok === false) return null;
        if (r.created) {
          toast('🗓️ 가구 효과 생산품이 우편함에 도착했어요');
          if (M.open) return load(true);
          return load(false);
        }
        return null;
      })
      .catch(function(){ return null; });
  }

  /* ---------- 보내기 (시장 전용) ---------- */
  function bindSend(form){
    ensureDraft();
    var d = M.draft;

    form.querySelectorAll('[data-target]').forEach(function(btn){
      btn.addEventListener('click', function(){
        d.target = btn.getAttribute('data-target');
        render();
      });
    });
    var limit = $('msLimit');
    if (limit) limit.addEventListener('input', function(){ d.limit = limit.value; });
    var nicks = $('msNicks');
    if (nicks) nicks.addEventListener('input', function(){ d.nicks = nicks.value; });
    var t = $('msTitle');
    if (t) t.addEventListener('input', function(){ d.title = t.value; });
    var b = $('msBody');
    if (b) b.addEventListener('input', function(){ d.body = b.value; });
    var c = $('msCoins');
    if (c) c.addEventListener('input', function(){ d.coins = c.value; });
    var tk = $('msTickets');
    if (tk) tk.addEventListener('input', function(){ d.tickets = tk.value; });
    var f = $('msFurniture');
    if (f) f.addEventListener('input', function(){ d.furniture = f.value; });
    var dl = $('msDolls');
    if (dl) dl.addEventListener('input', function(){ d.dolls = dl.value; });
    var ti = $('msTitleId');
    if (ti) ti.addEventListener('change', function(){ d.title_id = ti.value; });

    form.querySelectorAll('[data-expire]').forEach(function(btn){
      btn.addEventListener('click', function(){
        d.expire = btn.getAttribute('data-expire');
        if (d.expire === 'custom' && !String(d.expireDays || '').trim()) d.expireDays = '7';
        render();
      });
    });
    var ed = $('msExpireDays');
    if (ed) ed.addEventListener('input', function(){ d.expireDays = ed.value; });

    var pick = $('msItemPick');
    if (pick) pick.addEventListener('change', function(){ M.pickKey = pick.value; });
    var pq = $('msItemQty');
    if (pq) pq.addEventListener('input', function(){ M.pickQty = pq.value; });
    form.querySelectorAll('[data-addpicked]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var key = (pick && pick.value) || M.pickKey || '';
        var meta = itemMeta(key);
        if (!meta) { toast('담을 재화를 골라 주세요'); return; }
        var qtyEl = $('msItemQty');
        var qty = Math.max(1, Math.min(100000, Math.floor(Number((qtyEl && qtyEl.value) || M.pickQty) || 1)));
        var found = null;
        M.items.forEach(function(x){ if (x.key === key) found = x; });
        if (found) found.amount = Math.min(100000, (Number(found.amount) || 0) + qty);
        else M.items.push({ key:key, name:meta.name, icon:meta.icon, amount:qty, img:meta.img || '' });
        M.pickKey = '';
        M.pickQty = 1;
        render();
        toast('✨ ' + meta.name + ' ×' + num(qty) + ' 담았어요');
      });
    });
    form.querySelectorAll('[data-additem]').forEach(function(btn){
      btn.addEventListener('click', function(){
        M.items.push({ key:'', name:'', icon:'🎁', amount:1 });
        render();
      });
    });
    form.querySelectorAll('[data-itemdel]').forEach(function(btn){
      btn.addEventListener('click', function(){
        M.items.splice(Number(btn.getAttribute('data-itemdel')), 1);
        render();
      });
    });
    form.querySelectorAll('[data-itemfield]').forEach(function(inp){
      inp.addEventListener('input', function(){
        var i = Number(inp.getAttribute('data-i'));
        var field = inp.getAttribute('data-itemfield');
        if (!M.items[i]) return;
        M.items[i][field] = inp.value;
      });
    });

    form.addEventListener('submit', function(ev){
      ev.preventDefault();
      if (M.busy) return;
      var err = validate(d);
      if (err) { toast(err); return; }
      showConfirm();
    });
  }
  function collectItems(){
    var out = [];
    M.items.forEach(function(it){
      var key = String(it.key || '').trim().toLowerCase();
      var amount = Math.max(1, Math.min(100000, Math.floor(Number(it.amount) || 1)));
      if (!key) return;
      out.push({ key:key, name:String(it.name || '').trim() || key, icon:String(it.icon || '🎁'), amount:amount });
    });
    return out;
  }
  /* 🧸 보낼 인형 id — 소문자·숫자·밑줄, 한 통에 4종까지 */
  function collectDolls(){
    return String((M.draft && M.draft.dolls) || '').split(',')
      .map(function(x){ return x.trim().toLowerCase(); }).filter(Boolean);
  }
  function targetLabel(d){
    if (d.target === 'first_n') return '초기 ' + (Number(d.limit) || 1) + '명';
    if (d.target === 'nicknames') {
      var n = String(d.nicks || '').split(',').map(function(x){ return x.trim(); }).filter(Boolean);
      return '지정 ' + n.length + '명 (' + n.join(', ') + ')';
    }
    var players = M.admin && typeof M.admin.players === 'number' ? M.admin.players + '명' : '전체';
    return '전체 유저 ' + players;
  }
  function validate(d){
    ensureDraft();
    if (!String(d.title || '').trim()) return '제목을 적어 주세요';
    if (d.target === 'first_n' && !(Number(d.limit) >= 1)) return '초기 몇 명에게 보낼지 적어 주세요';
    if (d.target === 'nicknames') {
      var n = String(d.nicks || '').split(',').map(function(x){ return x.trim(); }).filter(Boolean);
      if (!n.length) return '받을 닉네임을 적어 주세요';
    }
    var items = collectItems();
    for (var i = 0; i < items.length; i++) {
      if (!/^[a-z0-9_]{1,40}$/.test(items[i].key)) return '재화 key 는 영문 소문자·숫자·밑줄로 적어 주세요';
    }
    if (items.length > 16) return '재화는 한 통에 16종까지 담을 수 있어요';
    var dollIds = collectDolls();
    for (var k = 0; k < dollIds.length; k++) {
      if (!/^[a-z0-9_]{1,40}$/.test(dollIds[k])) return '인형 id 는 영문 소문자·숫자·밑줄로 적어 주세요';
    }
    if (dollIds.length > 4) return '인형은 한 통에 4종까지 담을 수 있어요';
    if (d.expire === 'custom' && !expireDays(d))
      return '유효기간은 1 ~ ' + EXPIRE_MAX + '일 사이로 적어 주세요';
    M.items.forEach(function(it){
      if (!String(it.key || '').trim() && String(it.name || '').trim()) it.key = 'item_' + Math.random().toString(36).slice(2, 7);
    });
    return '';
  }
  function showConfirm(){
    ensureDraft();
    var d = M.draft;
    var box = $('msConfirm');
    if (!box) return;
    var fake = {
      reward_coins: Math.max(0, Math.floor(Number(d.coins) || 0)),
      reward_tickets: Math.max(0, Math.floor(Number(d.tickets) || 0)),
      reward_furniture: String(d.furniture || '').split(',').map(function(x){ return x.trim().toLowerCase(); }).filter(Boolean),
      reward_dolls: collectDolls(),
      reward_title: d.title_id || null,
      reward_items: collectItems()
    };
    box.hidden = false;
    box.innerHTML = '<div class="msc-box">' +
      '<b class="msc-title">이대로 보낼까요?</b>' +
      '<p class="msc-row"><span>받는 사람</span><b>' + esc(targetLabel(d)) + '</b></p>' +
      '<p class="msc-row"><span>제목</span><b>' + esc(String(d.title).trim()) + '</b></p>' +
      '<p class="msc-row"><span>유효기간</span><b>' + esc(expireSummary(d)) + '</b></p>' +
      (rewardChips(fake) || '<p class="msc-none">보상 없음</p>') +
      '<div class="msc-actions">' +
        '<button type="button" class="msc-cancel" data-sendcancel="1">취소</button>' +
        '<button type="button" class="mail-primary msc-go" data-sendgo="1">보내기</button>' +
      '</div></div>';
    box.querySelector('[data-sendcancel]').addEventListener('click', function(){ box.hidden = true; box.innerHTML = ''; });
    box.querySelector('[data-sendgo]').addEventListener('click', function(){ doSend(); });
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  function doSend(){
    var a = account();
    if (!a || M.busy) return;
    var d = M.draft;
    var nicks = d.target === 'nicknames'
      ? String(d.nicks || '').split(',').map(function(x){ return x.trim(); }).filter(Boolean)
      : null;
    var params = {
      p_player_id: a.id, p_secret: a.token,
      p_title: String(d.title || '').trim(),
      p_body: String(d.body || '').trim(),
      p_target_type: d.target,
      p_target_limit: d.target === 'first_n' ? Math.max(1, Math.floor(Number(d.limit) || 1)) : null,
      p_target_nicknames: nicks,
      p_reward_coins: Math.max(0, Math.floor(Number(d.coins) || 0)),
      p_reward_tickets: Math.max(0, Math.floor(Number(d.tickets) || 0)),
      p_reward_furniture: String(d.furniture || '').split(',').map(function(x){ return x.trim().toLowerCase(); }).filter(Boolean),
      p_reward_dolls: collectDolls(),
      p_reward_title: d.title_id || null,
      p_reward_items: collectItems(),
      p_expire_days: expireDays(d)
    };
    M.busy = 'send';
    render();
    rpc('send_admin_mail', params).then(function(r){
      M.busy = '';
      if (!r || r.ok === false) {
        toast((r && r.error) || '우편을 보내지 못했어요');
        render();
        return;
      }
      M.sent = '우편을 보냈어요 · ' + (r.targets || 0) + '명에게 배달' +
        (r.expire_days ? ' · ' + r.expire_days + '일 후 만료' : ' · 무제한');
      toast('✉️ 우편을 보냈어요 · ' + (r.targets || 0) + '명');
      M.draft = { target:'all', limit:10, nicks:'', title:'', body:'',
                  coins:'', tickets:'', furniture:'', dolls:'', title_id:'',
                  expire:'none', expireDays:'' };
      M.items = [];
      load(true);
    }).catch(function(){
      M.busy = '';
      toast('연결을 확인한 뒤 다시 시도해 주세요');
      render();
    });
    var confirmBox = $('msConfirm');
    if (confirmBox) { confirmBox.hidden = true; confirmBox.innerHTML = ''; }
  }

  /* ---------- 열기 / 닫기 ---------- */
  function open(){
    var modal = $('mailModal');
    if (!modal) return;
    M.open = true;
    M.error = '';
    modal.classList.remove('hidden');
    requestAnimationFrame(function(){ modal.classList.add('on'); });
    modal.setAttribute('aria-hidden', 'false');
    if (!account()) { M.tab = 'inbox'; M.view = 'list'; render(); return; }
    if (!window.ClawCloud.isMayor || !window.ClawCloud.isMayor()) M.tab = 'inbox';
    render();
    load(true);
    ensureDaily(true);
    var closeBtn = $('mailClose');
    if (closeBtn) setTimeout(function(){ try { closeBtn.focus(); } catch (e) {} }, 80);
  }
  function close(){
    var modal = $('mailModal');
    if (!modal || !M.open) return;
    M.open = false;
    M.view = 'list';
    M.current = null;
    M.sent = '';
    modal.classList.remove('on');
    modal.setAttribute('aria-hidden', 'true');
    setTimeout(function(){ if (modal && modal.getAttribute('aria-hidden') === 'true') modal.classList.add('hidden'); }, 220);
  }

  /* ---------- 초기화 ---------- */
  function init(){
    var btn = $('btnMail');
    if (btn) btn.addEventListener('click', function(){ M.open ? close() : open(); });
    var closeBtn = $('mailClose');
    if (closeBtn) closeBtn.addEventListener('click', close);
    var modal = $('mailModal');
    if (modal) modal.addEventListener('click', function(ev){ if (ev.target === modal) close(); });
    document.addEventListener('keydown', function(ev){
      if (ev.key === 'Escape' && M.open) close();
    });
    lastAccId = account() ? account().id : null;
    /* 비로그인 — 이 기기의 일일 생산 우편을 먼저 확인해 배지까지 맞춰 둔다 */
    if (!lastAccId) load(false);
    if (window.ClawCloud && window.ClawCloud.onChange) {
      window.ClawCloud.onChange(function(){
        var cur = account() ? account().id : null;
        var switched = cur !== lastAccId;
        lastAccId = cur;
        if (!cur) {
          M.mail = []; M.loaded = false; M.vouchers = {}; M.badge = 0;
          M.tab = 'inbox'; M.view = 'list'; M.admin = null;
          load(false);
          return;
        }
        updateBadge();
        /* 칭호·재화만 바뀐 경우(수령 직후)에는 다시 불러오지 않는다 */
        if (!switched) { if (!M.open) refreshBadgeQuiet(true); return; }
        lastDailyAt = 0;
        ensureDaily(true);
        if (M.open) load(true);
        else refreshBadgeQuiet(true);
      });
    }
    document.addEventListener('visibilitychange', function(){
      if (document.visibilityState === 'visible') refreshBadgeQuiet(false);
    });
    /* 90초마다 조용히 새 우편 확인 */
    clearInterval(badgeTimer);
    badgeTimer = setInterval(function(){ refreshBadgeQuiet(false); }, 90000);
    updateBadge();
    refreshBadgeQuiet(true);
  }

  window.ClawMail = {
    open: open, close: close,
    ensureDaily: ensureDaily,
    refresh: function(){
      var owner = account();
      if (M.busy !== 'load') return load(true);
      return loadingMailbox.then(function(){ if (owner === account()) return load(true); });
    },
    get badge(){ return M.badge; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
