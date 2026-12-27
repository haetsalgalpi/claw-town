/* =========================================================
   art-slots.js — 🎨 고정 크기 <img> 원화 슬롯 (지피 PNG 교체용)
   ---------------------------------------------------------
   · 레벨 배지 · XP 아이콘 · 광산 점수 트로피 · 1·2·3위 메달 자리를
     언제나 같은 크기의 슬롯(width/height · aspect-ratio 고정)으로 그린다.
   · ★ 지피가 원화 PNG를 납품하면 아래 ART 의 src 경로만 채우면 된다.
       levelBadge → 예: 'assets/ui/level-badge.png'
       xpIcon     → 예: 'assets/ui/xp-icon.png'
       mineTrophy → 예: 'assets/ui/mine-score-trophy.png'
       medal1/2/3 → 예: 'assets/ui/rank-medal-1.png' …
     src 가 채워진 슬롯은 <img> 로 그려지고, 비어 있으면 임시 표시(이모지)가 나온다.
     파일이 없거나 로드에 실패하면 onerror 로 임시 표시로 돌아간다(깨진 이미지 0).
   · 슬롯 헬퍼: ClawArt.slot('levelBadge', { w, h, alt, cls, attrs }) → HTML 문자열
              ClawArt.setSrc('mineTrophy', 'assets/ui/…png') → 런타임 교체(테스트용)
   ========================================================= */
(function(global){
  'use strict';

  var ART = {
    levelBadge: { src:'assets/ui/level-badge.png', w:44, h:44, alt:'레벨 배지',   fallback:'🎖️', cls:'art-level-badge' },
    xpIcon:     { src:'assets/ui/xp-icon.png?v=XpStar1', w:16, h:16, alt:'경험치',     fallback:'✨',  cls:'art-xp-icon' },
    mineTrophy: { src:'assets/ui/mine-score-trophy.png', w:34, h:34, alt:'광산 점수',  fallback:'🏆',  cls:'art-mine-trophy' },
    medal1:     { src:'assets/ui/rank-medal-1.png', w:26, h:26, alt:'1위',        fallback:'🥇',  cls:'art-medal art-medal-1' },
    medal2:     { src:'assets/ui/rank-medal-2.png', w:26, h:26, alt:'2위',        fallback:'🥈',  cls:'art-medal art-medal-2' },
    medal3:     { src:'assets/ui/rank-medal-3.png', w:26, h:26, alt:'3위',        fallback:'🥉',  cls:'art-medal art-medal-3' }
  };

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){
      return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c];
    });
  }

  function slot(name, opts){
    var a = ART[name];
    if (!a) return '';
    opts = opts || {};
    var w = Math.max(1, Math.round(Number(opts.w || a.w) || 1));
    var h = Math.max(1, Math.round(Number(opts.h || a.h) || 1));
    var hasImg = !!a.src;
    var cls = 'art-slot ' + a.cls + (hasImg ? '' : ' is-fallback') + (opts.cls ? ' ' + opts.cls : '');
    var style = 'width:' + w + 'px;height:' + h + 'px;aspect-ratio:' + w + ' / ' + h;
    var alt = opts.alt != null ? opts.alt : a.alt;
    var inner;
    if (hasImg) {
      inner = '<img class="art-img" src="' + esc(a.src) + '" width="' + w + '" height="' + h + '" alt="' + esc(alt) +
        '" loading="lazy" decoding="async" onerror="this.parentNode.classList.add(\'is-fallback\');this.remove()">' +
        '<span class="art-fb" aria-hidden="true">' + esc(a.fallback) + '</span>';
    } else {
      inner = '<span class="art-fb" aria-hidden="true">' + esc(a.fallback) + '</span>';
    }
    return '<span class="' + cls + '" data-art-slot="' + name + '" style="' + style + '"' +
      (opts.attrs ? ' ' + opts.attrs : '') + '>' + inner + '</span>';
  }

  function path(name){ return ART[name] ? ART[name].src : ''; }
  function setSrc(name, src){ if (ART[name]) ART[name].src = src || ''; }

  global.ClawArt = { ART: ART, slot: slot, path: path, setSrc: setSrc };
})(typeof window !== 'undefined' ? window : globalThis);
