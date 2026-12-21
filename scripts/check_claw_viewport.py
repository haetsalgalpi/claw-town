"""Offline layout regression for the claw room. Run from a checkout with Playwright."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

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
  return errors;
}"""

def run():
    failed = False
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        page = browser.new_page(is_mobile=True, has_touch=True)
        page.route('**/*', lambda route: route.continue_() if
                   route.request.url.startswith('file:') and
                   route.request.resource_type in ('document', 'stylesheet', 'font')
                   else route.abort())
        page.goto((ROOT / 'index.html').as_uri())
        page.evaluate("""() => {
          document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id==='screen-room'));
          document.querySelector('#hudCoin').textContent='936621';
          document.querySelector('#ticketCount').textContent='981';
          document.querySelector('#hudPity').textContent='14 / 15';
        }""")
        page.add_style_tag(content='* {animation:none!important;transition:none!important}')
        for w,h in [(390,844),(360,740),(320,568)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.evaluate("() => document.fonts.ready")
            errors = page.evaluate(CHECK, IDS)
            print(w,h,errors or 'PASS')
            failed |= bool(errors)
        browser.close()
    return int(failed)

if __name__ == '__main__':
    raise SystemExit(run())
