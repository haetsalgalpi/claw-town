import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const output = new URL('www/', root);

/* 완성 식물 그림이 들어오면 그 목록을 manifest 로 적어 둔다.
   정원은 이 목록에 있는 파일만 불러오므로, 그림이 아직 없을 때 404 요청이 생기지 않는다. */
const plantsDir = new URL('assets/garden/plants/', root);
async function listImages(dir, prefix = '') {
  const out = [];
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.isDirectory()) out.push(...(await listImages(join(dir, e.name), prefix + e.name + '/')));
    else if (/\.(webp|png|jpe?g)$/i.test(e.name)) out.push(prefix + e.name);
  }
  return out;
}
const plantFiles = await listImages(fileURLToPath(plantsDir));
await mkdir(plantsDir, { recursive: true });
await writeFile(
  new URL('manifest.json', plantsDir),
  JSON.stringify(
    {
      note: '완성 식물 그림 목록. scripts/build-www.mjs 가 assets/garden/plants/*.webp|png|jpg 를 스캔해 다시 씁니다.',
      files: plantFiles,
    },
    null,
    2,
  ) + '\n',
);

/* NPC 더빙 파일 목록 — js/voice.js 는 이 목록에 있는 음성만 재생한다.
   아직 녹음 파일이 없는 음성은 목록에 없으니 404 요청이 생기지 않는다. */
const voicesDir = new URL('assets/voices/', root);
async function listVoices() {
  const out = [];
  for (const npc of ['rina', 'paco', 'ethan']) {
    let entries = [];
    try {
      entries = await readdir(new URL(npc + '/', voicesDir), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const m = /^((?:rina|paco|ethan)_(?:\d{2}|sfx_[a-z0-9]+))\.mp3$/i.exec(e.name);
      if (!e.isDirectory() && m && m[1].split('_')[0].toLowerCase() === npc) out.push(m[1]);
    }
  }
  return out;
}
const voiceIds = await listVoices();
await mkdir(voicesDir, { recursive: true });
await writeFile(
  new URL('manifest.js', voicesDir),
  '/* NPC 음성 파일 목록. scripts/build-www.mjs 가 assets/voices/{rina,paco,ethan}/*.mp3 를 스캔해 다시 씁니다.\n' +
    '   파일이 아직 없는 음성은 여기에 없고, js/voice.js 는 목록에 있는 음성만 재생합니다. */\n' +
    'window.ClawVoiceManifest = ' +
    JSON.stringify({ note: 'assets/voices/{rina,paco,ethan}/{voiceId}.mp3', ids: voiceIds }, null, 2) +
    ';\n',
);

await rm(output, { recursive: true, force: true });
await mkdir(output);
for (const name of ['index.html', 'cloland-shop.html', 'cloland-hall.html', 'css', 'js', 'assets', 'favicon.svg']) {
  await cp(new URL(name, root), new URL(name, output), { recursive: true });
}
console.log('정원 식물 그림', plantFiles.length + '종');
console.log('NPC 음성 파일', voiceIds.length + '개');
