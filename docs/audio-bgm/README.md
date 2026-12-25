# 배경음악 · 오르골과 새싹 광산 (audio-bgm)

마을 전체의 배경음악을 예전 WebAudio 합성 루프(마을 · 뽑기방 · 푸쉬 3곡)에서
**시은 님이 준 녹음 파일 두 곡**으로 바꿨다. 효과음은 그대로 합성음을 쓴다.

| 파일 | 역할 |
| --- | --- |
| `assets/audio/bgm-orgel.mp3` | 마을·마이룸·뽑기방·공방·정원·식당 등 모든 화면(2:34, 44.1kHz 스테레오 128kbps, 2.4MB) |
| `assets/audio/bgm-mine.mp3` | 새싹 광산(`#screen-mine`) 전용(1:03.75, 44.1kHz 스테레오 128kbps, 1.0MB) |
| `js/audio.js` | `window.ClawAudio` — 효과음 합성 + 배경음악 재생·전환·볼륨·덕킹 |
| `js/voice.js` | NPC 대사 재생기 — 대사 동안 `ClawAudio.duck(true/false)` |
| `scripts/verify_orgel_bgm.py` | 오르골 검증(로컬/라이브) |
| `scripts/verify_mine_bgm.py` | 광산 곡·화면 전환 검증(로컬/라이브) |
| `scripts/build_mine_bgm.py` | 광산 원본 → `bgm-mine.mp3` 루프 가공 |

## 1. 음원 규칙

### 오르골 (`bgm-orgel.mp3`)

- 받은 원본은 `attachments/2026-12-17/햇살냥이 님 오르골-*.mp3`(2:37, 128kbps)이고,
  게임에 넣은 파일은 **끝의 3.6초 무음(154.1~157.7초)을 잘라** 2:34로 만든 뒤
  **+6.8dB(통합 -24.8 → -18.6 LUFS, 트루피크 -4.5dBFS)** 로 조금 키운 것이다.
- 다시 만들 때:
  `ffmpeg -i <원본> -t 154.15 -af "volume=6.8dB" -c:a libmp3lame -b:a 128k -ar 44100 -ac 2 assets/audio/bgm-orgel.mp3`

### 새싹 광산 (`bgm-mine.mp3`)

- 원본은 `attachments/2026-12-17/햇살냥이 님 커미션 (상업용)-*.mp3`(64.000초, 320kbps).
  **앞뒤에 무음이 없고**, 끝을 5ms 단위로 재 보면 63.50~63.75초가 -38~-48dB로 자연 감쇠한 뒤
  63.755초에 다음 마디 첫 소리(-28dB)가 다시 시작된다(렌더에 한 바퀴 더 들어간 부분).
- 그래서 **63.75초에서 자르고 남은 40ms를 처음 40ms와 크로스페이드**했다. 한 바퀴가 끝나면
  조용히 다음 마디 첫 어택으로 넘어가고, 마지막 0.25초에 겹쳐 있던 어택은 잘라 낸다
  (그대로 두면 어택이 두 번 들린다). 이음매 샘플 차이는 0.0011로, 곡 안의 최대 변화(0.206)보다 훨씬 작다.
- 음량은 오르골과 맞춰 **+1.43dB → 통합 -18.54 LUFS**(오르골 -18.56) **· 트루피크 -3.1dBFS ·
  RMS -20.96dB**(오르골 -20.92)로 두었다.
- 다시 만들 때(원본 mp3 → 44.1kHz 스테레오 PCM → 자르고 크로스페이드 → 128k):
  ```
  ffmpeg -i <원본>.mp3 -ac 2 -ar 44100 -c:a pcm_s16le mine_src.wav
  python3 scripts/build_mine_bgm.py mine_src.wav bgm-mine.wav      # 63.75초, 40ms 크로스페이드
  ffmpeg -i bgm-mine.wav -af "volume=1.43dB" -c:a libmp3lame -b:a 128k -ar 44100 -ac 2 \
         -metadata title="클로 타운 새싹 광산" -metadata artist="햇살냥이" assets/audio/bgm-mine.mp3
  ```
- 원본 파일은 저장소에 넣지 않는다(용량). 곡을 갈 때는 같은 경로의 파일만 바꾸고,
  캐시 때문에 `index.html` 의 `js/audio.js?v=...` 를 함께 올린다.

## 2. 재생 방식

- **곡마다** `new Audio()` 로 만든 `<audio loop>` 요소 하나와 페이드용 `GainNode` 를 두고,
  둘 다 `bgmBus`(배경음악 전체 볼륨)에 물린다. `AudioContext.createMediaElementSource()`
  로 물리면 볼륨·페이드·덕킹·전체 음소거가 효과음과 **같은 마스터 게인**을 타서
  `element.volume` 을 무시하는 iOS 계열에서도 똑같이 동작한다.
  물리지 못하는 환경에서는 `element.volume` 으로 대신한다.
- **모바일 자동재생 정책**: 첫 `pointerdown`·`touchstart`·`keydown`·`mousedown`
  (`unlock()`) 전에는 요소를 만들지도, 요청을 보내지도 않는다.
- **화면 전환**: `setScene('town'|'room'|'push'|'mine')` 이 화면의 곡을 고르고,
  곡이 바뀌면 0.9초 크로스페이드한다(`switchTrack`). 두 곡의 비중은 **equal-power(cos/sin) 곡선**으로
  맞바꿔 합쳐진 소리 크기가 전환 내내 일정하다(지수 페이드로 하면 중간에 소리가 꺼진 듯 들린다).
  새 곡이 아직 받는 중이면 `play()` 가 실제로 시작될 때까지(최대 2.5초) 예전 곡을 그대로 두었다가
  바꿔, 전환 중에 소리가 비지 않는다.
- **미리 받기**: 마이룸(광산 입구가 있는 화면)에서 1.5초 뒤 광산 곡을 미리 받아 둔다.
- **탭 전환**: `document.hidden` 이면 0.25초 페이드 후 `pause`, 돌아오면 이어서 재생한다.
- 음악이 꺼져 있거나 음소거 상태에서 화면을 옮기면 **어느 곡인지만 기억**해 두고,
  다시 켤 때 그 화면의 곡이 처음부터 켜진다(광산에서 음소거를 풀면 광산 곡).

## 3. 볼륨과 겹침

| 상태 | 레벨 (bgmBus) |
| --- | --- |
| 평소 | `0.52` |
| NPC 대사 재생 중(덕킹) | `0.20` |
| 음악 끔 / 전체 음소거 | `0` (페이드 후 pause) |

- 두 겹 토글: `setBgm(false)` 는 배경음악만, `setMaster(false)` 는 효과음까지 모두 멈춘다.
  저장 설정(`S.bgm`, `S.mute`)은 `SND.apply()` → `ClawAudio.init()` 으로 그대로 전달된다.
- 대사 덕킹은 `bgmBus` 하나를 낮추므로 **두 곡 모두** 같은 비율로 낮아진다.
  `js/voice.js` 는 재생 중인 대사가 있는지만 보고 `duck(true/false)` 를 부른다.
- 화면별 곡 이름은 `js/audio.js` 의 `SCENE_TRACK`, 파일은 `BGM_TRACKS` 한 곳에 모여 있다.
  화면 이름은 `js/game.js` 의 `showScreen()` 이 `SND.scene(...)` 으로 넘긴다.
  화면과 상관없이 곡을 직접 고를 때는 `ClawAudio.setTrack('mine'|'orgel')` 을 쓴다.

## 4. 검증

```
LD_LIBRARY_PATH=$HOME/aptroot/root/usr/lib/x86_64-linux-gnu python3 scripts/verify_orgel_bgm.py
LD_LIBRARY_PATH=$HOME/aptroot/root/usr/lib/x86_64-linux-gnu python3 scripts/verify_mine_bgm.py
python3 scripts/verify_mine_bgm.py --base https://haetsalgalpi.github.io/claw-town/
```

390×844 모바일 뷰포트 · KO 에서 아래를 본다.

- 첫 터치 전 음원 요청 0건 → 터치 뒤 `bgm-orgel.mp3` 200/206 · `loop=true` · `currentTime` 진행
- 광산 입구 → `bgm-mine.mp3` 200/206 · `loop=true` · 광산 곡 재생 · 오르골은 크로스페이드 뒤 정지
- 광산 → 마이룸: 오르골 복귀, 광산 곡 정지 · 마을·뽑기방·도감·공방·정원에서도 오르골 유지
- 광산 곡 반복(끝자락 → 처음으로), NPC 대사 동안 0.52 → 0.20 → 0.52
- 배경음악 토글·전체 음소거에서 `pause` + RMS 0, 다시 켜면 그 화면의 곡으로 복귀
  (음소거 상태로 마이룸 ↔ 광산을 오가도 소리 0)
- 콘솔·페이지 에러 0건, 4xx/5xx 0건

2026-12-17 라이브 검수 결과는 커밋 메시지에 남겼고, 검수 스크린샷은 저장소에 넣지 않고
`scripts/verify_mine_bgm.py` 가 `screenshots/mine_bgm/` 에 남긴다.

## 5. 사운드 3채널 볼륨 (SoundVol1 · 2026-12-25)

게임 메뉴(`settingsSheet`)의 **🔊 사운드 조절** 카드에서 `bgm`(배경음악) · `sfx`(효과음) ·
`voice`(성우 목소리) 세 채널을 각각 **0 ~ 100**(step 5, 기본 50)으로 조절한다.

- 눈금: `0` 끄기 · `50` 지금 기본 볼륨(1.0×) · `100` 더 크게(2.0× 부스트)
- 게인 변환: `vol === 0 ? 0 : vol / 50` (선형). 50 에서는 기존 소리와 100% 같다.
  `BG_ON_LEVEL 0.52` · `BG_DUCK_LEVEL 0.20` · `sfxLevel 0.85` · `masterLevel 0.95` 는 그대로 두고
  그 위에 채널 배율만 곱한다.
- BGM: `slot.routed` WebAudio 경로(`bgmBus`)에서 0 ~ 2.0 증폭. 비라우팅 폴백은
  `element.volume = min(1, mix × bgmOut × 배율)`.
- 클리핑 방지: 기존 컴프레서(-18/3) 뒤에 소프트 리미터(DynamicsCompressorNode,
  threshold -6 · knee 12 · ratio 8 · attack 0.005 · release 0.1)를 두고 `ctx.destination` 앞에 연결.
  성우 `voiceGain` 도 이 리미터로 들어간다.
- 성우: 재사용 `<audio>`(player)를 `ctx.createMediaElementSource → voiceGain → 리미터` 로 1회만
  연결(`crossOrigin='anonymous'`). 연결 성공 시 `player.volume = 1.0` 고정하고 `voiceGain` 으로 0 ~ 2.0.
  실패하면 `routed=false` 폴백(`player.volume = min(1, 배율)`). 볼륨 0 이면 재생·`duck` 모두 건너뛴다.
- 저장: `localStorage['clawSoundVolumes']` = JSON `{ bgm, sfx, voice }`. 손상 JSON·범위 초과·
  NaN 은 안전하게 클램핑(0..100, 실패 시 50). 저장소 차단 시 메모리 값만 사용.
- 공개 API: `ClawAudio.getVolume(ch)` · `setVolume(ch, val)` · `getVolumes()` ·
  `ClawVoice.getVolume()` · `setVolume(v)`. `setVolume` 은 `claw:volume` 커스텀 이벤트를 발행한다.
- `#btnBgm` 이 꺼져 있어도 배경음악 슬라이더를 0보다 올리면 자동으로 켜진다.
  `#btnSound` 전체 음소거는 그대로 전체 0 이고, 해제하면 슬라이더 값으로 돌아온다.
- 검증: `node scripts/test-sound-volume.cjs` · `scripts/test-voice-coverage.cjs`
- 변경 파일 캐시버스터: `SoundVol1` (css/game-shell.css · js/i18n-en.js · js/audio.js · js/voice.js · js/game.js)
