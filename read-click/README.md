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
- PWA: manifest + 홈 화면 설치 버튼 + 서비스 워커(`readclick-v1.1.0`) 오프라인 캐시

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
