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
- PWA: manifest + 홈 화면 설치 버튼 + 서비스 워커(`readclick-v1.1.3`) 오프라인 캐시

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
- `index.html`, `styles.css`, `app.js`, `cloud.js`(Firebase REST: 로그인·통합 이력·후기·비콘), `data.js`(콘텐츠+단어 타이밍)
- `audio/ko/*.mp3`, `audio/en/*.mp3`
- `sw.js`, `manifest.json`, `icons/`, `robots.txt`, `sitemap.xml`

## 함께 쓰면 좋은 무료 학습 앱
- 말문클릭 https://malmoonclick.com/
- 영고 https://younggo.kr/
- 배틀링고 https://battlelingo.com/
