"""Offline layout regression for the claw room. Run from a checkout with Playwright."""
from pathlib import Path
import os
import argparse
import re
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1]
IDS = ['hudCoin', 'hudPity', 'hudRefill', 'ticketCount', 'btnTicket',
       'btnLeft', 'btnGrab', 'btnRight']
CHECK = """ids => {
  const errors = [];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) { errors.push(id + ' missing'); continue; }
    const r = el.getBoundingClientRect();
    const x = r.left + r.width/2, y = r.top + r.height/2;
    if (!r.width || !r.height || r.top < -0.5 || r.bottom > innerHeight + .5 ||
        r.left < -.5 || r.right > innerWidth + .5 || !el.checkVisibility({opacityProperty:true,visibilityProperty:true}))
      errors.push(id + ' outside/hidden y=' + Math.round(y));
    else if (id.startsWith('btn') && !el.contains(document.elementFromPoint(x,y)))
      errors.push(id + ' covered');
    else if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth)
      errors.push(id + ' overflow');
  }
  for (const el of [document.documentElement, document.querySelector('#screen-room')])
    if (el.scrollWidth > el.clientWidth + 1) errors.push(el.id + ' horizontal scroll');
  for (const name of ['coin','pity','refill','ticket']) {
    const img = document.querySelector('.room-hud .rh-' + name + ' .rh-ico img');
    if (!img || !img.src.endsWith('/' + name + '.png') || img.naturalWidth !== 128 ||
        !img.checkVisibility() || !img.clientWidth || !img.clientHeight)
      errors.push(name + ' icon missing, swapped or hidden');
  }
  const label = document.querySelector('.rh-pity small');
  const bar = document.querySelector('.rh-pity .pity-meter');
  if (!label || !bar || label.getBoundingClientRect().bottom > bar.getBoundingClientRect().top)
    errors.push('pity label overlaps meter or missing');
  return errors;
}"""

class RoomMarkup(HTMLParser):
    def __init__(self):
        super().__init__()
        self.nodes = {}
        self.icons = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'img' and attrs.get('src','').startswith('assets/hud/claw/'):
            self.icons.append(attrs['src'])
        if 'id' in attrs:
            self.nodes.setdefault(attrs['id'], []).append((tag, attrs))


def check_markup(html, translations):
    parser = RoomMarkup()
    parser.feed(html)
    errors = []
    for name in ('coin', 'pity', 'refill', 'ticket', 'ticket-shop'):
        src = f'assets/hud/claw/{name}.png'
        if name != 'ticket-shop' and parser.icons.count(src) != 1:
            errors.append(f'{src}: missing or duplicate')
        size = 256 if name == 'ticket-shop' else 128
        path = ROOT / src
        header = path.read_bytes()[:26] if path.is_file() else b''
        if (header[:8] != b'\x89PNG\r\n\x1a\n' or header[12:16] != b'IHDR' or
                header[16:24] != size.to_bytes(4, 'big') * 2 or header[25:26] != b'\x06'):
            errors.append(f'{src}: expected {size}px RGBA PNG')
    for key in IDS + ['pityFill', 'buffRow']:
        nodes = parser.nodes.get(key, [])
        if len(nodes) != 1:
            errors.append(f'{key}: expected one element, got {len(nodes)}')
            continue
        tag, attrs = nodes[0]
        if key.startswith('btn') and tag != 'button':
            errors.append(f'{key}: expected button')
        if key == 'btnTicket':
            label = (attrs.get('aria-label') or '').strip()
            if not label:
                errors.append('btnTicket: missing accessible label')
            elif not re.search(r'"' + re.escape(label) + r'"\s*:\s*"[^"\n]*[a-zA-Z]', translations):
                errors.append('btnTicket: missing English label')
    return errors


def run():
    parser = argparse.ArgumentParser()
    parser.add_argument('--markup-only', action='store_true',
                        help='Check HTML and translation source without rendering')
    args = parser.parse_args()
    errors = check_markup((ROOT / 'index.html').read_text(encoding='utf-8'),
                          (ROOT / 'js/i18n-en.js').read_text(encoding='utf-8'))
    print('Markup', errors or 'PASS')
    if errors or args.markup_only:
        return int(bool(errors))
    from playwright.sync_api import sync_playwright
    failed = False
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        page = browser.new_page(is_mobile=True, has_touch=True)
        page.route('**/*', lambda route: route.continue_() if
                   route.request.url.startswith('file:') and
                   route.request.resource_type in ('document', 'stylesheet', 'font', 'image')
                   else route.abort())
        page.goto((ROOT / 'index.html').as_uri())
        page.evaluate("""() => {
          document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id==='screen-room'));
          document.querySelector('#hudCoin').textContent='936621';
          document.querySelector('#ticketCount').textContent='981';
          document.querySelector('#hudPity').textContent='14 / 15';
        }""")
        page.add_style_tag(content='* {animation:none!important;transition:none!important}')
        for w,h in [(412,915),(390,844),(360,740),(320,568)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.evaluate("() => document.fonts.ready")
            errors = page.evaluate(CHECK, IDS)
            print(w,h,errors or 'PASS')
            failed |= bool(errors)
        browser.close()
    return int(failed)

if __name__ == '__main__':
    raise SystemExit(run())
