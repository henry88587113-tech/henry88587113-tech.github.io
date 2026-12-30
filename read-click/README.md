# 📖 읽기클릭 (ReadClick)

레벨별·단계별 **무료 읽기 훈련 독립 PWA**. 먼저 귀로 듣고 → 노래방처럼 움직이는 글자를 보며 따라 말하고 → 틀린 단어만 빨간색으로 다시 잡아요.

- 라이브: https://henry88587113-tech.github.io/read-click/
- 비용: **₩0** (유료 TTS·LLM API 호출 0건. 음성 MP3는 무료 `edge-tts`로 미리 생성, 따라 말하기 교정은 브라우저 무료 Web Speech API, 로그인·이력·후기는 무료 Firebase REST)

## 구성
- **한국어 읽기 20지문** (Lv.1 입문 ~ Lv.5 고급, 5레벨 × 4지문 / 88문장)
- **영어 읽기 20지문** (Lv.1 Starter ~ Lv.5 Advanced, 5레벨 × 4지문 / 88문장)
- 지문마다 제목·레벨·핵심 단어 3개(뜻 포함)·문장별 반대 언어 뜻
- 문장별 MP3 176개 + 핵심 단어 MP3 120개 (단어별 타임스탬프 포함 → 노래방 하이라이트)
- UI 언어: 한국어 · English · 日本語 · Tiếng Việt · Bahasa Indonesia · العربية (RTL에서도 읽기 본문은 LTR 유지)
- 3단계 안내 카드(❓로 다시 보기), 속도 0.75x/1.0x/1.25x, 반복 재생, 완료 카드(별 1~3개·정확도·오늘 문장·연속 학습), 마이크 미지원 시 "직접 따라 읽었어요 → 다음" 대체 버튼
- PWA: manifest + 홈 화면 설치 버튼 + 서비스 워커(`readclick-v1.1.9`) 오프라인 캐시
- 🎤 **15초 듀엣 챌린지(`#/duet`)** — 외국인도 1탭 `[▶ Try in 15 Seconds]`로 시작하는 15초 한국어 따라 말하기 (10문장 · 로마자 강세 힌트 · 무료 TTS 0.8x · 3·2·1 내 차례 · 10개 도장 · `+ 친구에게 도전장 보내기`)

## v1.1.9 (🔁 익명 방문자 ID `vid` · 재방문 D1+ `returning` · `is_internal` — 재방문률 측정 · ₩0 · IP·이메일 0%)
- **익명 방문자 ID(`vid`)** — 배틀링고(`liveActivityTracker.js`)와 같은 규칙. 브라우저 `localStorage.bl_vid` 에 한 번만 무작위로 만드는 `'v'` + 16진수 20자리(예: `v3f9a…`). 하루가 지나도 같은 값이라 재방문(D1·누적 2일+)을 셀 수 있고, 이름·이메일·IP와는 연결되지 않는다. 모든 `live_activity` 문서(`visit`·`start`·`share_click`·`install_click`·`review_submit`·`leave`·`duet_*`)에 붙는다.
- **`returning`(boolean, `visit` 문서에만)** — 이 브라우저가 오늘(KST) 이전 날에 이미 방문했으면 `true`. 방문 날짜는 `localStorage.bl_vdays` 에 최근 30일만 기억하고, `visit` 전송이 성공(HTTP 200)했을 때 오늘 날짜를 기록한다.
- **`is_internal`(boolean, 모든 문서)** — 배틀링고와 같은 규칙. 헤드리스·Playwright(`navigator.webdriver`)·`?internal=1` 검수 세션은 버리지 않고 `is_internal:true` 로 남기니 실사용 집계에서는 이 값을 빼고 센다. `?qa=1`·`?e2e=1`·`?robot=1`·`?me=1`·`?exclude=1`·localhost·`bmn_exclude_visit=1` 은 예전처럼 아예 보내지 않는다(하드 제외). `site_visits`(방문자 수) 카운터는 예전처럼 자동화·검수 세션을 넣지 않는다.
- 기존 기능·후기(`readclick_reviews`)·듀엣(`#/duet`)·통합 이력(`student_history`)·다른 `live_activity` 필드(`site`·`event`·`route`·`device`·`sid`·`day`·`siteDay`·`bucket`·`from`·`tz`·`lang`·`src`)는 그대로. SW 캐시 `readclick-v1.1.9` · `?v=1.1.9`.
- ⚠️ 이 버전 이전 문서(`2026-12-30` 까지)에는 `vid`·`returning` 이 없어 재방문 판정에서 '미상'으로 둔다.

## v1.1.7 (🎤 15초 듀엣 챌린지 `#/duet` · 외국인 1탭 도전 · ₩0 · 녹음 저장 0%)
- **🎤 15초 듀엣 챌린지 전용 모드** — 읽기클릭 안에 `#/duet` 해시로 바로 열리는 전용 화면. 틱톡·QR로 바로 들어온 외국인 눈에는 전용 듀엣 웹앱처럼 보이게 상단바를 숨기고, 첫 진입 안내 배지 **`무료 · 로그인 없음 · 녹음 저장 없음`** (`FREE · No login · No recording saved · No camera`)을 띄운다.
  - 헤드라인 **“Can you say this in Korean? 🎤 15s Duet Challenge”** + 큰 문장 카드 + 1탭 대형 버튼 **`[▶ Try in 15 Seconds]`**.
  - **10개 챌린지**: 1번(기본) `오랜만이에요!` *(o-RAEN-man-i-e-yo · “Long time no see!”)*, `안녕하세요`, `감사합니다`, `잘 먹겠습니다`, `괜찮아요`, `진짜요?`, `잠시만요`, `얼마예요?`, `화장실 어디예요?`, `다음에 또 봐요` — 문장마다 로마자 **강세 대문자 힌트** + 영어 뜻 + 짧은 발음 팁.
  - **15초 3단계(1탭 시작)**: ① `들어보기` — 무료 브라우저 TTS(`ko-KR`, `0.8x`)로 느리게 1번 → ② `🎤 내 차례! (3·2·1)` — 큰 마이크 펄스 + 3초 카운트다운 + 응원 문구 `You got this! Say it out loud!` + 선택형 Web Speech API 따라 말하기(미지원·거부·무음도 부드럽게 `말해 봤어요! 👍`) → ③ `🎉 완료!` — 축하 컨페티 + 정확도(인식 성공 시 `완벽해요! Perfect!` / `좋아요! Nice try!`) + **10개 챌린지 도장 진행(`10개 챌린지 도장 · 1/10`)**.
  - 완료 화면: **`+ 친구에게 도전장 보내기`** — Web Share API(모바일) / 클립보드 복사(데스크톱·미지원)로 `I just tried the 15s Korean Duet Challenge! Can you say '오랜만이에요'? Try FREE 👉 https://henry88587113-tech.github.io/read-click/?from=duet&c=1#/duet` (문장 번호 `c=`가 링크에 그대로 실려 친구가 같은 문장으로 직행) + `▶ 다음 문장 도전! Next challenge →` + **`🇰🇷 말문클릭·에듀스포츠 더 해 보기`** 링크 1개.
  - 홈 히어로에 1탭 입구 버튼 **🎤 15초 듀엣 챌린지**(`#/duet`) 추가. 기존 읽기 훈련·후기(`readclick_reviews`)·Firebase 보안 규칙은 무변경.
  - 개인정보: 카메라 사용 없음 · 녹음 파일 서버 업로드 0%(인식은 브라우저 Web Speech API만, 서버로 보내는 코드 없음) · **유료 API 0원**.
  - 통계: 기존 `live_activity` 로거(`cloud.js track`) 그대로 재사용 — `duet_start` · `duet_complete` · `duet_share` 이벤트를 같은 스키마(`live_activity/{day}_{sid}_readclick_{event}_{hash}`)에 기록(기존 `visit`·`start`·`share_click` 등 무손상). QA 훅 `window.__readclick.duet`.
  - SW 캐시 `readclick-v1.1.7` · `?v=1.1.7`.

## v1.1.6 (🔊 BGM 3배 증폭 · 첫 탭 토글 버그 수리)
- **🔊 배경음악 3배 증폭** — `calm` 0.08 → **0.26** (파이프라인 전체) · 덕킹 0.03 → **0.06** · master 앞에 가벼운 `DynamicsCompressorNode`(threshold −14dB·ratio 4·knee 12·attack 5ms·release 150ms) 리미터 추가로 클리핑 없이 체감 음량 개선 · 칼림바 배음 보강(0.14→0.22)·lowpass 4200→5600Hz.
- **🐛 첫 탭 음소거 버그 수리** — 첫 제스처가 상단 🎵 토글 버튼이면 `pointerdown` 이 켠 직후 같은 탭의 `click` 이 꺼 버리던 문제. 이제 첫 탭은 켜기(잠금 해제)만 하고 두 번째 탭부터 🔇 로 꺼진다. `click`·`touchend` 제스처 추가.
- 검증: 실측 RMS dBFS(calm 피크 ≥ −14 · RMS ≥ −26 · 클리핑 0) + 라이브 Playwright 첫 탭 유지/두 번째 탭 끄기.

## v1.1.5 (🎵 읽기 훈련 배경음악(BGM) · ₩0 · 자동 덕킹)
- **🎵 무료 배경음악** — 외부 MP3·유료 API 0건. `bgmEngine.js` 가 Web Audio API 로 그 자리에서 합성하는 은은한 앰비언트 루프(calm · 72 BPM · 패드 + 드문 벨 · 볼륨 `0.08`). 첫 손가락 제스처에서 `AudioContext.resume()`.
- **자동 덕킹**: 원어민 MP3(전체 듣기·단어 듣기)·브라우저 `speechSynthesis` 재생 중 → `0.03` 으로 부드럽게 낮춤 · 끝나면 복귀. **따라 말하기(마이크·SpeechRecognition) 중 → `0`** (완전 음소거 · 에코/오인식 방지).
- **상단 🎵 / 🔇 토글** — 두 번째 줄 오른쪽(공유·로그인 옆). 누르면 바로 켜짐/꺼짐이 바뀌고 `localStorage.readclick_bgm_v1` 에 저장 → 다음 방문에도 유지.
- QA 훅: `window.__bgm.state()` (enabled · started · mood · gainTarget · mediaActive · micOn · storageKey)

## v1.1.4 (iOS Safari 마이크·다음 지문 수리 + 뜻 토글 + Google/재설정 로그인)
- **🎤 iPhone Safari 마이크 됐다 안 됐다 수리** — 따라 말하기 인식 세션에 **세대 토큰(gen)** 을 달아, 지문 전환·재시작 뒤 늦게 도착하는 예전 세션의 `onresult`/`onerror`/`onend` 가 새 지문을 덮어쓰지 못하게 차단. 지문 전환·목록·언어 전환 시 진행 중 인식을 `abort()` 로 정리하고 핸들러를 끊는다.
  - iOS 는 조용하면 `no-speech`/`aborted` 로 세션을 스스로 끝낸다 → 아직 소리가 없으면 조용히 **1~2회 자동 재시도**(상태: `🎤 다시 듣고 있어요…`) → 그래도 안 되면 친절 안내 + **[🔁 다시 말하기]** 버튼.
  - `rec.start()` 가 `InvalidStateError` 로 튕기면 350ms 뒤 새 세션으로 재시도. 버튼 누를 때 이전 세션이 있으면 300ms 안전 텀을 두고 시작한다.
- **🔊 다음 지문에서도 소리 재생** — `new Audio()` 대신 index.html 의 **단일 `<audio id="rcAudio">`·`<audio id="rcWordAudio">` 엘리먼트를 계속 재사용**하고, 첫 손가락 제스처에서 무음 데이터로 잠금 해제(iOS 자동재생 정책). 지문 전환 시 `stopListen`(gen 증가·타이머·rAF·합성음성 정리) → 재생 전 300ms 텀 + `navigator.audioSession.type='playback'` → `play()` 가 `NotAllowedError` 면 280ms 뒤 1회 재시도 → 그래도 안 되면 무료 `speechSynthesis` 폴백.
  - `speechSynthesis.cancel()` 은 합성 음성을 실제로 쓸 때만 호출(iOS 오디오 세션을 불필요하게 끊지 않음). 핵심 단어 재생의 `currentTime=0` 예외(HAVE_NOTHING)도 제거.
- **🌐 뜻 토글 배지 (헷갈림 해소)** — `🙈 해석 숨김 · 켜기`(회색 OFF) ↔ `📖 해석 보임 · 끄기`(초록 ON) 6개 언어(English `Translation OFF / ON`). 폰에서는 `[← 목록]` 오른쪽 같은 줄, PC 는 제목 오른쪽 끝 — `전체 듣기` 버튼과 겹치지 않도록 `read-head` 그리드 배치.
- **👤 로그인 UX** — `🔑 비밀번호 재설정 메일 받기` 버튼(말문클릭 Firebase Auth 계정용, `accounts:sendOobCode`) + **`Google로 로그인`** 버튼(영고와 같은 `speak-young-go-live` Firebase Auth Google 팝업, 막히면 리디렉트 폴백 — SDK 는 누를 때만 gstatic 에서 로드).
  - 로그인 실패 시 영고(speak-young-go-live `records` User) 가입 방식을 읽기 전용으로 조회해 **Google 가입 계정이면 “이 이메일은 영고에서 Google로 가입한 계정이에요 → [Google로 로그인]”** 으로 정확히 안내, 그 외는 재설정·Google 안내를 함께 표시.
- 검증: Playwright Chromium 390×844·1280×720 로 로컬 90/90 통과 (1번 지문 듣기·따라 말하기 → **2번 지문 이동** → 오디오 HTTP 200·재생 진입·하이라이트 이동·따라 말하기 재시작, iOS 유사 `no-speech` 자동 재시도·`NotAllowedError`/`InvalidStateError` 재시도, 로그인 모달 확인). 상세 `downloads/read-click-v114-fix/verify-summary.md`.

## v1.1.3 (긴급 수리)
- **구 캐시(v1.0 CSS/JS) + 새 HTML 혼용 깨짐 근본 수리** — 실제 폰에서 `reviewTitle`·`reviewSub`·`reviewSubmit`·`loginBtn`·`heroAccountGuest` 키 이름 노출, 기본 회색 input/버튼, 헤더 겹침이 났던 원인은 버전 없는 `styles.css`·`app.js` 가 구 서비스 워커(v1.0.0) 캐시에서 새 `index.html` 과 섞였기 때문.
  - `index.html` 의 모든 CSS/JS/manifest 참조에 `?v=1.1.3` 버전 쿼리 (구 캐시 키와 일치하지 않아 어떤 구 캐시도 옛 파일을 내주지 못함)
  - 서비스 워커 `readclick-v1.1.3`: HTML·CSS·JS 전부 **network-first**(온라인에선 항상 최신본, 오프라인일 때만 캐시) · activate 때 `readclick-*` 구 캐시 전부 삭제 · `skipWaiting()` + `clients.claim()` · `updateViaCache:'none'` + `sw.js?v=1.1.3` 등록
  - 기존 SW 가 제어하던 폰은 새 SW 가 인계(`controllerchange`)받는 순간 **1회 자동 새로고침** → 구/신 캐시 혼용이 다시는 생기지 않음
- **📤 공유 버튼 명확화** — 헤더의 📤 단독 아이콘 → SVG 공유 아이콘 + `공유` 라벨 알약 버튼, 히어로에도 `공유하기` 알약 버튼(로그인 안내 옆 나란히)
- **헤더 2줄 구조 (360px·390px 폰)** — 1줄: 로고 · `한국어/영어` · `?` · 설치 / 2줄: 화면 언어 선택 · `공유` · `로그인` (겹침 0 · 가로 넘침 0)
- **리뷰 카드 폴리시** — 흰 둥근 카드, 52~54px 별점 버튼, 2px 테두리 입력칸, 모바일에서 `후기 남기기` 버튼 전체 너비
- `heroAccountGuest` 한국어 문구를 `👤 로그인하면 기록이 합쳐져요` 로 짧고 자연스럽게
- 검증: Playwright 로 “v1.0.0 구 캐시를 실제로 심은 폰 → v1.1.3 배포 접속” 시나리오 재현(360×800·390×844) + 신규 방문·데스크톱·오프라인 재로드 = 73/73 통과, raw 키 0 · 기본 회색 컨트롤 0 · 헤더 겹침 0 · 콘솔 오류 0

## v1.1.0 신규
- **📤 앱 공유하기** — 헤더 📤 + 완료 카드 "친구에게 공유하기". 모바일은 `navigator.share` 네이티브 공유 시트, 미지원/데스크톱은 원클릭 링크 복사 + 토스트(`✅ 링크가 복사됐어요!`) + 공유 카드(WhatsApp·Telegram·X·Email).
- **⭐ 별점·한 줄 후기** — 홈 하단 섹션 + 완료 카드 "한 줄 후기 남기기" 링크. 별점 1~5 + 닉네임(로그인 시 자동) + 한 줄(최대 200자, 빈글·URL 차단). `playon-academy` Firestore `readclick_reviews`에 저장·공개 읽기, 새로고침 유지.
- **👤 한 아이디 로그인 & 통합 이력 합산** — 헤더 `로그인`/`내 이력` 버튼, 이메일·비밀번호 로그인/회원가입(비로그인도 읽기 100% 무료).
  - 계정: **말문클릭(korean-click-flow Firebase Auth)과 같은 계정**. 말문클릭 계정이 없으면 영고(speak-young-go-live `records` User, PBKDF2) 이메일 계정도 확인해 로그인.
  - 기록: `student_history/{emailKey}`(배틀링고·영고·말문클릭과 같은 통합 이력, 이메일 SHA-256 해시 키) + `unified_rewards/{emailKey}.sites.readclick`(문장·지문·별·XP·연속·일별).
  - `내 이력` 모달: 읽기클릭 + 말문클릭 + 영고 (+기타 앱) 합계 — 읽은 문장·모은 별·총 XP·연속 학습(일별 합집합)·통합 이력 판 수.
  - `localStorage`에 쌓인 읽기클릭 기록은 로그인 직후 계정으로 합쳐짐(같은 id 는 한 번만 → 중복 합산 0).
  - 말문클릭·영고의 `#/rewards`에서도 `unified_rewards`를 읽어 읽기클릭 이력이 합계에 포함됨.
- **활동 비콘** — `live_activity`(`site: 'readclick'`, `visit / start / share_click / install_click / review_submit / leave`) + `site_visits/readclick` (기존 5개 사이트와 같은 스키마, QA·헤드리스·localhost 제외).

## 파일
- `index.html`, `styles.css`, `app.js`, `cloud.js`(Firebase REST: 로그인·통합 이력·후기·비콘), `data.js`(콘텐츠+단어 타이밍), `bgmEngine.js`(무료 Web Audio BGM + 자동 덕킹)
- `audio/ko/*.mp3`, `audio/en/*.mp3`
- `sw.js`, `manifest.json`, `icons/`, `robots.txt`, `sitemap.xml`

## 함께 쓰면 좋은 무료 학습 앱
- 말문클릭 https://malmoonclick.com/
- 영고 https://younggo.kr/
- 배틀링고 https://battlelingo.com/
