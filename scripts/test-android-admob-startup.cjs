/* 앱 시작 때 AdMob 때문에 종료되지 않는지 확인한다.
   앱 ID 가 있으면 자동 초기화 provider 를 두고, 없으면 최종 manifest 에서 뺀다. 둘이 어긋나면 실패.
   실행: node scripts/test-android-admob-startup.cjs [병합된 AndroidManifest.xml]
   인자를 주면 빌드 결과(텍스트 XML)도 같은 기준으로 본다. */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const APP_ID = 'com.google.android.gms.ads.APPLICATION_ID';
const PROVIDER = 'com.google.android.gms.ads.MobileAdsInitProvider';

function tags(xml, name) {
  return xml.replace(/<!--[\s\S]*?-->/g, '').match(new RegExp('<' + name + '\\b[^>]*>', 'g')) || [];
}
const attr = (tag, name) => (tag.match(new RegExp(name + '\\s*=\\s*"([^"]*)"')) || [])[1];
const find = (xml, tag, name) => tags(xml, tag).find((t) => attr(t, 'android:name') === name);

/* 원본 manifest: 문제가 있으면 이유를 돌려준다 */
function checkSource(xml, jsAppId) {
  const meta = find(xml, 'meta-data', APP_ID), prov = find(xml, 'provider', PROVIDER);
  const removed = !!prov && attr(prov, 'tools:node') === 'remove';
  const id = meta && attr(meta, 'android:value');
  if (!meta) return !removed ? '앱 ID 가 없는데 자동 초기화 provider 를 빼지 않았다' : jsAppId ? 'js/ads.js 에만 앱 ID 가 있다' : '';
  if (removed) return '앱 ID 를 넣었는데 provider 제거 블록이 남아 있다';
  if (!/^ca-app-pub-\d{16}~\d{10}$/.test(id || '')) return '앱 ID 형식이 틀렸다';
  return jsAppId && jsAppId !== id ? 'js/ads.js 와 manifest 의 앱 ID 가 다르다' : '';   /* js 가 비어 있으면 광고만 꺼진 상태 */
}
/* 빌드 결과 manifest */
const checkMerged = (xml) => (find(xml, 'provider', PROVIDER) && !find(xml, 'meta-data', APP_ID)) ? '빌드 결과에 provider 만 있고 앱 ID 가 없다' : '';

const manifest = read('android/app/src/main/AndroidManifest.xml');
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
  const meta = `<meta-data android:name="${APP_ID}" android:value="${ID}" />`;
  const prov = `<provider android:name="${PROVIDER}" android:authorities="x" />`, rm = prov.replace(' />', ' tools:node="remove" />');
  assert.ok(checkSource('', ''), 'vc5 상태를 잡는다');
  assert.ok(checkSource(`<!-- ${rm} -->`, ''), '주석은 제거 블록으로 보지 않는다');
  assert.ok(checkSource(meta + rm, ID)); assert.ok(checkSource(rm, ID)); assert.ok(checkSource(meta, ID.replace('~0', '~1')));
  assert.strictEqual(checkSource(meta, ID), ''); assert.strictEqual(checkSource(meta, ''), ''); assert.strictEqual(checkSource(rm, ''), '');
  assert.ok(checkMerged(prov)); assert.strictEqual(checkMerged(prov + meta), ''); assert.strictEqual(checkMerged(''), '');
  if (process.argv[2]) assert.strictEqual(checkMerged(fs.readFileSync(process.argv[2], 'utf8')), '');
  console.log('android-admob-startup OK' + (process.argv[2] ? ' (빌드 결과 포함)' : ''));
})().catch((e) => { console.error(e.message); process.exit(1); });
