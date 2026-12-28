# 📖 읽기클릭 (ReadClick)

레벨별·단계별 **무료 읽기 훈련 독립 PWA**. 먼저 귀로 듣고 → 노래방처럼 움직이는 글자를 보며 따라 말하고 → 틀린 단어만 빨간색으로 다시 잡아요.

- 라이브: https://henry88587113-tech.github.io/read-click/
- 비용: **₩0** (유료 TTS·LLM API 호출 0건. 음성 MP3는 무료 `edge-tts`로 미리 생성, 따라 말하기 교정은 브라우저 무료 Web Speech API)

## 구성
- **한국어 읽기 20지문** (Lv.1 입문 ~ Lv.5 고급, 5레벨 × 4지문 / 88문장)
- **영어 읽기 20지문** (Lv.1 Starter ~ Lv.5 Advanced, 5레벨 × 4지문 / 88문장)
- 지문마다 제목·레벨·핵심 단어 3개(뜻 포함)·문장별 반대 언어 뜻
- 문장별 MP3 176개 + 핵심 단어 MP3 120개 (단어별 타임스탬프 포함 → 노래방 하이라이트)
- UI 언어: 한국어 · English · 日本語 · Tiếng Việt · Bahasa Indonesia · العربية (RTL에서도 읽기 본문은 LTR 유지)
- 3단계 안내 카드(❓로 다시 보기), 속도 0.75x/1.0x/1.25x, 반복 재생, 완료 카드(별 1~3개·정확도·오늘 문장·연속 학습), 마이크 미지원 시 "직접 따라 읽었어요 → 다음" 대체 버튼
- PWA: manifest + 홈 화면 설치 버튼 + 서비스 워커(`readclick-v1.0.0`) 오프라인 캐시

## 파일
- `index.html`, `styles.css`, `app.js`, `data.js`(콘텐츠+단어 타이밍)
- `audio/ko/*.mp3`, `audio/en/*.mp3`
- `sw.js`, `manifest.json`, `icons/`, `robots.txt`, `sitemap.xml`

## 함께 쓰면 좋은 무료 학습 앱
- 말문클릭 https://malmoonclick.com/
- 영고 https://younggo.kr/
- 배틀링고 https://battlelingo.com/
