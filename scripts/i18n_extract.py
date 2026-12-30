#!/usr/bin/env python3
"""js/i18n-en.js (영어 번역 사전) 생성·갱신 스크립트.

index.html 과 js/*.js 를 훑어 사용자에게 보이는 한국어 문구를 모으고,
이미 채워 둔 번역은 그대로 두면서 새 문구만 빈 값("")으로 추가한다.

    python3 scripts/i18n_extract.py            # 갱신 (기존 번역 유지)
    python3 scripts/i18n_extract.py --stats    # 통계만 보기

챗GPT는 이 스크립트를 건드리지 않고 js/i18n-en.js 의 빈 문자열만 채우면 된다.
"""
import json
import os
import re
import sys
from html.parser import HTMLParser

HANGUL = re.compile(r'[\uac00-\ud7a3]')
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

# 파일 → 사전 구역
SECTION_OF = {
    'js/data.js': 'dolls',
    'js/aquarium-data.js': 'dolls',
    'js/paint-world.js': 'dolls',
    'js/little-tailor.js': 'dolls',
    'js/confession-room.js': 'dolls',
    'js/bubbly-bathhouse.js': 'dolls',
    'js/push-machine.js': 'dolls',
    'js/myroom-data.js': 'room',
    'js/myroom.js': 'room',
    'js/myroom-share.js': 'room',
    'js/furniture-effects.js': 'room',
    'js/bag.js': 'room',
    'js/mine-data.js': 'mine',
    'js/mine.js': 'mine',
    'js/mine-link.js': 'mine',
    'js/garden-data.js': 'garden',
    'js/garden.js': 'garden',
    'js/workshop-data.js': 'workshop',
    'js/workshop-core.js': 'workshop',
    'js/workshop-mine.js': 'workshop',
    'js/workshop-practice.js': 'workshop',
    'js/workshop.js': 'workshop',
    'js/partner-dialogues.js': 'story',
    'js/ethan.js': 'story',
    'js/paco.js': 'story',
    'js/resident-tour.js': 'story',
    'js/cloud.js': 'social',
    'js/mailbox.js': 'social',
    'js/sandwich.js': 'minigame',
    'js/physics.js': 'minigame',
}
DEFAULT_SECTION = 'town'   # game.js · wish · guide · collections · audio 등

SECTIONS = [
    ('ui', 'index.html 정적 UI — 상단바·탭·버튼·화면 제목·모달·안내 문구'),
    ('html', 'index.html 문장 조각 — <b> 같은 태그가 섞인 문장 (data-i18n-html. 태그 유지 필수)'),
    ('dolls', '인형 172종 이름·설명·팁, 기계 10대 이름·소개 (js/data.js · aquarium · paint-world · bathhouse · push-machine)'),
    ('room', '마이룸 가구·테마·슬롯·가방·가구 효과 (js/myroom-data.js · myroom.js · furniture-effects.js · bag.js · myroom-share.js)'),
    ('mine', '새싹 광산 재능·장신구·블록·안내 (js/mine-data.js · mine.js · mine-link.js)'),
    ('garden', '마법의 정원 식물·씨앗·물뿌리개·도감 (js/garden-data.js · garden.js)'),
    ('workshop', '파코의 공방 도안·제작·재료·연출 (js/workshop*)'),
    ('story', '주민 대화·튜토리얼·말풍선 (js/partner-dialogues.js · ethan.js · paco.js · resident-tour.js)'),
    ('social', '계정·로그인·우편함 (js/cloud.js · mailbox.js)'),
    ('minigame', '샌드위치 알바 (js/sandwich.js · physics.js)'),
    ('town', '마을·뽑기방·상점·식당·소원의 분수·칭호·전광판·안내 (js/game.js 등)'),
]
SECTION_ORDER = [s[0] for s in SECTIONS]

# 문장 조각(조사로 시작하는 토막)은 번역 대상에서 뺀다
FRAGMENT_HEAD = ('은 ', '는 ', '이 ', '가 ', '을 ', '를 ', '에 ', '의 ', '도 ', '만 ', '와 ', '과 ',
                 '로 ', '며 ', '고 ', '면 ', '서 ', '나 ', '한 ', ', ', '. ', '· ', '/ ', ') ', '! ')
SKIP_TAGS = {'script', 'style', 'svg', 'head'}


def norm(s):
    return re.sub(r'\s+', ' ', s.replace('\n', ' ')).strip()


def keep(text):
    """번역 목록에 넣을 만한 문구인지."""
    t = text.strip()
    if not t or not HANGUL.search(t):
        return False
    if len(t) > 400:
        return False
    if t.startswith(FRAGMENT_HEAD):
        return False
    if len(HANGUL.findall(t)) < 1:
        return False
    return True


# ---------------------------------------------------------------- index.html

class HtmlScan(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []          # [(tag, has_element_child, direct_texts)]
        self.out = []            # (section, text)
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'svg', 'title'):
            self.skip += 1
            return
        if self.skip:
            return
        d = dict(attrs)
        for k in ('title', 'aria-label', 'placeholder', 'alt'):
            v = d.get(k)
            if v and keep(v):
                self.out.append(('ui', norm(v)))
        if d.get('data-i18n-html') is not None:
            v = d.get('data-i18n-html')
            if v and HANGUL.search(v):
                self.out.append(('html', v))
            self.skip += 1
            self.stack.append((tag, True, [], True))
            return
        if tag in ('br', 'img', 'input', 'meta', 'link', 'hr', 'source', 'use', 'path',
                   'circle', 'rect', 'ellipse', 'line', 'polygon', 'stop'):
            if not self.stack:
                return
            return
        if self.stack:
            self.stack[-1] = (self.stack[-1][0], True, self.stack[-1][2], self.stack[-1][3])
        self.stack.append((tag, False, [], False))

    def handle_startendtag(self, tag, attrs):
        pass

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'svg', 'title'):
            if self.skip:
                self.skip -= 1
            return
        if self.skip and self.stack and self.stack[-1][3]:
            if tag == self.stack[-1][0]:
                self.stack.pop()
                self.skip -= 1
            return
        if tag in ('br', 'img', 'input', 'meta', 'link', 'hr'):
            return
        if not self.stack:
            return
        tag_open, has_child, texts, skipblock = self.stack.pop()
        if skipblock:
            return
        text = norm(' '.join(texts))
        if not has_child:
            if keep(text):
                self.out.append(('ui', text))
        else:
            # 태그로 나뉜 문장: 조각은 data-i18n-html 몫으로 두고, 라벨만 남긴다
            for t in texts:
                t = norm(t)
                if keep(t) and len(t) >= 2:
                    # 조각이 아니라 앞뒤로 붙는 라벨인지: 문장부호로 시작/끝나면 버린다
                    if t[-1] in '·—…' or t.startswith(('·', '—', '…')):
                        continue
                    self.out.append(('ui', t))

    def handle_data(self, data):
        if self.skip or not self.stack:
            return
        t = norm(data)
        if not t:
            return
        self.stack[-1][2].append(t)


# ---------------------------------------------------------------- js/*.js

def strip_js_comments(src):
    out = []
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        if c == '/' and i + 1 < n and src[i + 1] == '/':
            j = src.find('\n', i)
            if j < 0:
                break
            i = j
            continue
        if c == '/' and i + 1 < n and src[i + 1] == '*':
            j = src.find('*/', i + 2)
            i = n if j < 0 else j + 2
            continue
        if c in ('"', "'", '`'):
            q = c
            j = i + 1
            while j < n:
                if src[j] == '\\':
                    j += 2
                    continue
                if src[j] == q:
                    j += 1
                    break
                j += 1
            out.append(src[i:j])
            i = j
            continue
        out.append(c)
        i += 1
    return ''.join(out)


STR_RE = re.compile(r"""('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)""")


def unquote(tok):
    body = tok[1:-1]
    return body.replace('\\n', ' ').replace("\\'", "'").replace('\\"', '"').replace('\\`', '`')


def js_entries(path):
    src = open(path, encoding='utf-8').read()
    clean = strip_js_comments(src)
    out = []
    chain_re = re.compile(
        r"""((?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"))"""
        r"""((?:\s*\+\s*[^+;,\n]+?\s*\+\s*(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"))+)""")
    consumed = set()
    for m in chain_re.finditer(clean):
        parts = [unquote(m.group(1))]
        segs = re.split(r'\s*\+\s*', m.group(2).strip())
        for s in segs:
            if s.startswith("'") or s.startswith('"'):
                parts.append(unquote(s))
            else:
                parts.append('\x00')
        joined = ''.join(parts)
        joined = re.sub(r'\x00+', '\x00', joined).replace('\x00', '{0}').strip()
        if '{0}' in joined and HANGUL.search(joined) and len(joined) > 3:
            out.append(joined)
            consumed.add(m.group(1))
    for m in STR_RE.finditer(clean):
        tok = m.group(1)
        if tok in consumed:
            continue
        body = unquote(tok)
        if not HANGUL.search(body):
            continue
        if tok.startswith('`') and '${' in body:
            body = re.sub(r'\$\{[^{}]*\}', '{0}', body)
            body = re.sub(r'(\{0\})(\s*)\{0\}', lambda mm: '{0}' + mm.group(2), body)
        body = body.strip()
        if keep(body):
            out.append(body)
    return out


# ---------------------------------------------------------------- 기존 번역

def existing():
    """지금 js/i18n-en.js 에 채워 둔 번역 (키 → 번역)."""
    path = os.path.join(ROOT, 'js', 'i18n-en.js')
    if not os.path.exists(path):
        return {}
    flat = {}
    line_re = re.compile(r'^\s{4}("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*"),?\s*$')
    for line in open(path, encoding='utf-8'):
        m = line_re.match(line.rstrip('\n'))
        if not m:
            continue
        try:
            k = json.loads(m.group(1))
            v = json.loads(m.group(2))
        except ValueError:
            continue
        flat[k] = v
    return flat


# ---------------------------------------------------------------- main

def collect():
    entries = {}   # text -> section
    order = []

    def add(sec, text):
        text = text.strip()
        if not text or not HANGUL.search(text):
            return
        if text in entries:
            return
        entries[text] = sec
        order.append(text)

    path = os.path.join(ROOT, 'index.html')
    p = HtmlScan()
    p.feed(open(path, encoding='utf-8').read())
    for sec, text in p.out:
        add(sec, text)

    jsdir = os.path.join(ROOT, 'js')
    for fn in sorted(os.listdir(jsdir)):
        if not fn.endswith('.js') or fn.startswith('i18n'):
            continue
        rel = 'js/' + fn
        sec = SECTION_OF.get(rel, DEFAULT_SECTION)
        for text in js_entries(os.path.join(jsdir, fn)):
            add(sec, text)

    return entries, order


def write(entries, order, old, stats_only=False):
    grouped = {s: [] for s in SECTION_ORDER}
    for text in order:
        grouped.setdefault(entries[text], []).append(text)

    total = len(order)
    filled = sum(1 for t in order if old.get(t))

    if stats_only:
        print(f'전체 {total}개 · 번역 완료 {filled}개 · 남음 {total - filled}개')
        for s, desc in SECTIONS:
            rows = grouped.get(s, [])
            n = sum(1 for t in rows if old.get(t))
            print(f'{n:5d}/{len(rows):5d}  {s:10s} {desc[:40]}')
        return

    labels = dict(SECTIONS)
    out = []
    out.append('/* =========================================================\n'
               '   js/i18n-en.js — 클로 타운 영어 번역 사전\n'
               '   ---------------------------------------------------------\n'
               '   · 왼쪽(키)은 화면에 나오는 한국어 원문입니다. 코드가 이 문자열로 찾으므로\n'
               '     절대 고치거나 지우지 마세요. (오타 수정이 필요하면 원본 코드도 같이 고쳐야 합니다)\n'
               '   · 오른쪽 빈 문자열("")에 영어 번역을 채우면 영어 모드에 그 문구가 나옵니다.\n'
               '   · 비워 두면 한국어가 그대로 나옵니다(빈칸·undefined 없음). 일부만 채워도 됩니다.\n'
               '   · {0} 은 숫자·시간·이름이 들어가는 자리입니다. 그대로 두고 순서만 지키세요.\n'
               '   · "html" 구역은 <b> <br> 같은 태그가 섞인 문장입니다. 태그를 그대로 유지하세요.\n'
               '   · 새 문구는 python3 scripts/i18n_extract.py 로 추가합니다(기존 번역은 유지).\n'
               '   ========================================================= */\n'
               'window.I18N_EN = {\n'
               '  "meta": {\n'
               '    "note": "영어 번역 사전. 빈 값은 한국어로 대체됩니다.",\n'
               f'    "total": {total}, "filled": {filled}\n'
               '  },\n')
    for s, desc in SECTIONS:
        rows = grouped.get(s, [])
        if not rows:
            continue
        out.append(f'  /* ---------- {s} — {desc}\n     {len(rows)}개 ---------- */\n')
        out.append(f'  "{s}": {{\n')
        for t in rows:
            out.append('    %s: %s,\n' % (json.dumps(t, ensure_ascii=False), json.dumps(old.get(t, ''), ensure_ascii=False)))
        out.append('  },\n')
    out.append('};\n')

    path = os.path.join(ROOT, 'js', 'i18n-en.js')
    with open(path, 'w', encoding='utf-8') as f:
        f.write(''.join(out))
    print(f'전체 {total}개 · 번역 완료 {filled}개 · 남음 {total - filled}개 → js/i18n-en.js')
    for s, _ in SECTIONS:
        rows = grouped.get(s, [])
        n = sum(1 for t in rows if old.get(t))
        print(f'{n:5d}/{len(rows):5d}  {s}')


def main():
    entries, order = collect()
    old = existing()
    write(entries, order, old, stats_only='--stats' in sys.argv)


if __name__ == '__main__':
    main()
