/* 앱 시작 때 AdMob 때문에 종료되지 않는지 확인한다.
   앱 ID 가 있으면 자동 초기화 provider 를 두고, 없으면 최종 manifest 에서 뺀다. 둘이 어긋나면 실패.
   실행: node scripts/test-android-admob-startup.cjs [병합된 AndroidManifest.xml]
   인자를 주면 빌드 결과(텍스트 XML)도 같은 기준으로 본다. */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const APP_ID = 'com.google.android.gms.ads.APPLICATION_ID';
const PROVIDER = 'com.google.android.gms.ads.MobileAdsInitProvider';

const ID_FORM = /^ca-app-pub-\d{16}~\d{10}$/;
const attr = (tag, name) => (tag.match(new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')')) || []).slice(1).find((v) => v !== undefined);
/* 태그를 차례로 읽는다. 중간에 끊기거나 짝이 안 맞거나 <manifest><application> 이 하나가 아니면 null */
function parse(xml) {
  const open = [], list = [];
  let apps = 0, roots = 0;
  const body = xml.replace(/^\uFEFF/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '');
  const rest = body.replace(/<(\/?)([A-Za-z][\w.:-]*)((?:"[^"]*"|'[^']*'|[^<>"'])*)>/g, (t, close, tag, more) => {
    if (close) { list.push({ bad: open.pop() !== tag }); return ''; }
    const at = open.join('/');
    if (!at) roots++;
    if (at === 'manifest' && tag === 'application') apps++;
    list.push({ at, tag, text: t, bad: !at && tag !== 'manifest' });
    if (!/\/\s*$/.test(more)) open.push(tag);
    return '';
  });
  return rest.trim() || open.length || roots !== 1 || apps !== 1 || list.some((x) => x.bad) ? null : list;
}
/* <application> 바로 아래에 있는 태그만 모은다. activity 안의 meta-data 는 SDK 가 읽지 않는다 */
const inApplication = (list, name, androidName) => list.filter((x) => x.at === 'manifest/application' && x.tag === name && attr(x.text, 'android:name') === androidName).map((x) => x.text);

/* 원본 manifest: 문제가 있으면 이유를 돌려준다 */
function checkSource(xml, jsAppId) {
  const list = parse(xml);
  if (!list) return 'manifest 가 온전하지 않다';
  const metas = inApplication(list, 'meta-data', APP_ID), meta = metas[0], prov = inApplication(list, 'provider', PROVIDER)[0];
  const removed = !!prov && attr(prov, 'tools:node') === 'remove';
  const id = meta && attr(meta, 'android:value');
  if (!meta) return !removed ? '앱 ID 가 없는데 자동 초기화 provider 를 빼지 않았다' : jsAppId ? 'js/ads.js 에만 앱 ID 가 있다' : '';
  if (metas.length > 1) return '앱 ID 가 두 번 적혀 있다';
  if (removed) return '앱 ID 를 넣었는데 provider 제거 블록이 남아 있다';
  if (!ID_FORM.test(id || '')) return '앱 ID 형식이 틀렸다';
  return jsAppId && jsAppId !== id ? 'js/ads.js 와 manifest 의 앱 ID 가 다르다' : '';   /* js 가 비어 있으면 광고만 꺼진 상태 */
}
/* 빌드 결과 manifest: provider 가 있으면 앱 ID 가 있어야 하고, 적힌 ID 는 형식이 맞고 원본과 같아야 한다 */
function checkMerged(xml, sourceId) {
  const list = parse(xml);
  if (!list) return '빌드 결과 manifest 가 온전하지 않다';
  const metas = inApplication(list, 'meta-data', APP_ID), prov = inApplication(list, 'provider', PROVIDER)[0];
  if (!metas.length) return prov ? '빌드 결과에 provider 만 있고 앱 ID 가 없다' : '';
  if (metas.length > 1) return '빌드 결과에 앱 ID 가 두 번 적혀 있다';
  const id = attr(metas[0], 'android:value');
  if (!ID_FORM.test(id || '')) return '빌드 결과의 앱 ID 형식이 틀렸다';
  return id !== sourceId ? '빌드 결과의 앱 ID 가 원본과 다르다' : '';
}

const manifest = read('android/app/src/main/AndroidManifest.xml');
const sourceMeta = inApplication(parse(manifest) || [], 'meta-data', APP_ID)[0], sourceId = sourceMeta && attr(sourceMeta, 'android:value');
const usesAdmob = /capacitor-community-admob/.test(read('android/app/capacitor.build.gradle'));

/* 앱에서 도는 것처럼 js/ads.js 를 읽고, 광고 플러그인이 불리는지 센다 */
let calls = 0;
const AdMob = new Proxy({}, { get: () => () => { calls++; return Promise.resolve({}); } });
const win = { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { AdMob } }, addEventListener() {}, console };
win.window = win; win.globalThis = win;
vm.runInNewContext(read('js/ads.js'), win);
const Ads = win.ClawAds, jsAppId = Ads.CONFIG ? Ads.CONFIG.appId : (read('js/ads.js').match(/appId:\s*'([^']*)'/) || [])[1];

(async () => {
  if (usesAdmob) assert.strictEqual(checkSource(manifest, jsAppId), '');
  if (!jsAppId) {
    assert.strictEqual(Ads.status().ready, false, '앱 ID 가 없으면 광고는 준비되지 않은 상태');
    for (const kind of ['coin', 'item', 'ticket']) await Promise.resolve(Ads.show(kind)).catch(() => {});
    assert.strictEqual(calls, 0, '앱 ID 가 없으면 광고 SDK 를 부르지 않는다');
  }
  /* 검사 자체가 어긋난 상태를 잡는지 */
  const ID = 'ca-app-pub-0000000000000000~0000000000';
  const OTHER = ID.replace('~0', '~1');
  const tag = (v) => `<meta-data android:name="${APP_ID}" android:value="${v}" />`, meta = tag(ID);
  const app = (x) => `<manifest><application android:name="a">${x}</application></manifest>`, nested = (x) => app(`<activity android:name="b">${x}</activity>`);
  const prov = `<provider android:name="${PROVIDER}" android:authorities="x" />`, rm = prov.replace(' />', ' tools:node="remove" />');
  const src = (x, js) => checkSource(app(x), js), out = (x, id) => checkMerged(app(x), id === undefined ? ID : id);
  assert.ok(src('', ''), 'vc5 상태를 잡는다');
  assert.ok(src(`<!-- ${rm} -->`, ''), '주석은 제거 블록으로 보지 않는다');
  assert.ok(src(meta + rm, ID)); assert.ok(src(rm, ID)); assert.ok(src(meta, OTHER));
  for (const v of ['', 'bad', ID + ' ', '@string/admob_app_id']) assert.match(src(tag(v), ''), /형식/, '원본 ID: ' + v);
  assert.ok(checkSource(nested(meta), ''), '원본: activity 안의 앱 ID 는 인정하지 않는다');
  assert.strictEqual(src(meta, ID), ''); assert.strictEqual(src(meta, ''), ''); assert.strictEqual(src(rm, ''), '');
  /* 빌드 결과 */
  assert.match(out(prov), /provider 만/); assert.match(out(prov + `<!-- ${meta} -->`), /provider 만/);
  for (const v of ['', 'bad', ID.slice(0, -1), ID.replace('~', '/')]) assert.match(out(prov + tag(v)), /형식/, '빌드 결과 ID: ' + v);
  assert.match(out(prov + `<meta-data android:name="${APP_ID}" />`), /형식/, '값이 없는 앱 ID');
  assert.match(out(prov + tag(OTHER)), /원본과 다르다/); assert.match(out(prov + meta, null), /원본과 다르다/);
  assert.match(out(prov + meta + tag(OTHER)), /두 번/);
  assert.match(checkMerged(nested(meta).replace('<activity', prov + '<activity'), ID), /provider 만/, '빌드 결과: activity 안의 앱 ID 는 인정하지 않는다');
  /* 온전하지 않은 파일은 통과시키지 않는다. 정상 파일을 어느 글자에서 잘라도 실패해야 한다 */
  const good = `<?xml version="1.0"?>\n${app(prov + meta)}`;
  assert.strictEqual(checkMerged(good + '\n', ID), '');
  for (let n = 0; n < good.length; n++) assert.match(checkMerged(good.slice(0, n), ID), /온전하지 않다/, n + '글자에서 잘림');
  for (const x of ['<!-- <application> -->', '<manifest><application>', '<manifest></manifest>', '<application></application>', good + good, good + 'x', `<manifest><application></manifest></application>`,
    `<manifest><application/><application>${prov}</application></manifest>`, good.replace('<application', '<!-- <application')]) assert.match(checkMerged(x, ID), /온전하지 않다/, x.slice(0, 60));
  assert.match(checkSource(manifest.slice(0, -20), ''), /온전하지 않다/);
  assert.strictEqual(out(prov + meta), ''); assert.strictEqual(out(meta + prov), ''); assert.strictEqual(out('', null), '');
  if (process.argv[2]) assert.strictEqual(checkMerged(fs.readFileSync(process.argv[2], 'utf8'), sourceId), '');
  console.log('android-admob-startup OK' + (process.argv[2] ? ' (빌드 결과 포함)' : ''));
})().catch((e) => { console.error(e.message); process.exit(1); });
