/* ✨ 한 줄 명령어 → 영상 기획(장면·대본·배경·음악·전환)
   무료 LLM: https://younggo-voice-api.vercel.app/api/tutor  (Groq → Gemini 무료 2트랙, CORS 허용)
   실패·시간초과·한도초과 시에도 멈추지 않도록 스마트 로컬 템플릿 생성기로 자동 폴백합니다. */

export const TUTOR_ENDPOINT = "https://younggo-voice-api.vercel.app/api/tutor";

const LANG_NAME = {
  ko: "한국어",
  en: "English",
  ja: "日本語",
  vi: "Tiếng Việt",
  id: "Bahasa Indonesia",
  es: "Español",
  zh: "中文",
};

/* 한글 음절(가~힣)과 자모(ㄱ~ㅎ·ㅏ~ㅣ)를 감지합니다.
   외국어 영상 대본에 한국어가 섞여 성우가 이상하게 읽는 것을 막는 데 씁니다. */
const HANGUL_RE = /[가-힣\u3131-\u318e]/;
export function hasHangul(value) {
  return HANGUL_RE.test(String(value == null ? "" : value));
}

/* 명령어 안의 언어 지시어 → 언어 코드.
   예) "배틀링고 한국어로 나레이션 해줘" → ko, "promo in English" → en
   - 한국어 계열은 "한국어로/한글로" 같은 지시 형태만 잡고, "한국어 수업" 같은 주제어는 건드리지 않습니다.
   - English/Korean 등 영문 지시어는 단어 경계로 잡되, 브랜드명 KoreanClick 은 제외합니다. */
const LANG_DIRECTIVES = [
  { lang: "ko", re: /(?:한국어|한글|한국말)\s*(?:로|말로)|(?:한국어|한글)\s*(?:나레이션|내레이션|대본|음성|성우|자막|버전)|\bkorean\b(?!\s*click)/i },
  { lang: "en", re: /영어\s*(?:로|말로)|영어\s*(?:나레이션|내레이션|대본|음성|성우|자막|버전)|\benglish\b/i },
  { lang: "ja", re: /(?:일본어|일어)\s*(?:로|말로)|(?:일본어|일어)\s*(?:나레이션|내레이션|대본|음성|성우|자막|버전)|\bjapanese\b|日本語/i },
  { lang: "vi", re: /(?:베트남어|베트남말)\s*(?:로|말로)|베트남어\s*(?:나레이션|내레이션|대본|음성|성우|자막|버전)|\bvietnamese\b|tiếng\s*việt|tieng\s*viet/i },
  { lang: "id", re: /(?:인도네시아어|인도네시아말|인니어|인니말)\s*(?:로|말로)|(?:인도네시아어|인니어)\s*(?:나레이션|내레이션|대본|음성|성우|자막|버전)|\bindonesian\b|bahasa\s*indonesia/i },
  { lang: "es", re: /(?:스페인어|스페인말)\s*(?:로|말로)|스페인어\s*(?:나레이션|내레이션|대본|음성|성우|자막|버전)|\bspanish\b|español|espanol/i },
  { lang: "zh", re: /(?:중국어|중국말)\s*(?:로|말로)|중국어\s*(?:나레이션|내레이션|대본|음성|성우|자막|버전)|\bchinese\b|中文/i },
];

/** 명령어에서 마지막으로 나온 언어 지시어를 찾아 언어 코드(ko/en/ja/vi/id/es/zh)를 돌려줍니다. 없으면 null. */
export function detectCommandLang(command) {
  const text = String(command || "");
  if (!text.trim()) return null;
  let best = null;
  for (const { lang, re } of LANG_DIRECTIVES) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    let m;
    while ((m = g.exec(text))) {
      if (!m[0].length) { g.lastIndex++; continue; }
      if (!best || m.index >= best.index) best = { lang, index: m.index };
    }
  }
  return best ? best.lang : null;
}

const BGM_OK = ["upbeat", "bright", "calm", "none"];
const TRANS_OK = ["fade", "slide", "zoom", "cut"];
const PALETTE_COUNT = 9;

const BRANDS = [
  { re: /말문클릭|malmun/i, name: "말문클릭", tag: "MALMUNCLICK", bgm: "calm", bgs: [1, 7, 3, 8, 0] },
  { re: /코리언클릭|korean\s*click|koreanclick/i, name: "코리언클릭", tag: "KOREANCLICK", bgm: "calm", bgs: [1, 7, 3, 0, 2] },
  { re: /배틀링고|battle\s*lingo|방탈출/i, name: "배틀링고", tag: "BATTLELINGO", bgm: "upbeat", bgs: [0, 8, 5, 1, 2] },
  { re: /영고|young\s*go|영어|원어민/i, name: "영고", tag: "SPEAK YOUNG GO", bgm: "bright", bgs: [7, 1, 0, 3, 8] },
  { re: /플레이온|play\s*on|학원/i, name: "플레이온", tag: "PLAYON", bgm: "bright", bgs: [2, 0, 8, 6, 1] },
];

function pickBrand(command) {
  for (const b of BRANDS) if (b.re.test(command)) return b;
  return { name: topicName(command), tag: "", bgm: "upbeat", bgs: [0, 7, 1, 3, 2] };
}

/* "30초", "50초", "1분 30초", "45s", "30 seconds" 같은 목표 시간 표현을 명령어에서 지웁니다.
   (주제·내용 조각을 뽑을 때 시간 숫자가 브랜드명·대본으로 새어 나가지 않게) */
const TIME_MENTION_RE = /(?:\d{1,3}\s*(?:분|min(?:ute)?s?)\s*(?:\d{1,2}\s*)?(?:초|sec(?:ond)?s?|s\b)?|\d{1,3}[\s-]*(?:초|seconds?|secs?|s(?![a-zA-Z])))/gi;
function stripTimeMentions(text) {
  return String(text || "").replace(TIME_MENTION_RE, " ");
}

function topicName(command) {
  let t = String(command || "").replace(/\s+/g, " ").trim();
  t = stripTimeMentions(t);
  t = t.replace(/(?:한국어|한글|한국말|영어|일본어|일어|베트남어|인도네시아어|인니어|스페인어|중국어)\s*(?:로|말로)\s*/g, " ")
    .replace(/\b(?:Korean|English|Japanese|Vietnamese|Indonesian|Spanish|Chinese)\b/gi, " ")
    .replace(/(나레이션|내레이션)\s*/g, " ");
  t = t.replace(/(만들어\s*줘|만들어|영상|쇼츠|릴스|숏폼|홍보|소개|하이라이트|해\s*줘|해줘|부탁해|30초|20초|40초|초)\s*/g, " ").trim();
  if (!t) t = "우리 서비스";
  return t.length > 16 ? t.slice(0, 16).trim() : t;
}

/* 외국어 영상에서 {b} 자리에 넣을 한글 없는 영문 브랜드 이름 */
const BRAND_EN_NAME = {
  "말문클릭": "MalmunClick",
  "코리언클릭": "KoreanClick",
  "배틀링고": "BattleLingo",
  "영고": "YoungGo",
  "플레이온": "PlayOn",
};
const GENERIC_BRAND = {
  en: "our service",
  ja: "このサービス",
  vi: "dịch vụ này",
  es: "este servicio",
  id: "layanan ini",
  zh: "这项服务",
};
const LATIN_STOPWORDS = new Set([
  "make", "create", "please", "video", "videos", "short", "shorts", "reel", "reels",
  "promo", "promotion", "introduce", "introduction", "explain", "description", "download",
  "subscribe", "click", "link", "start", "now", "today", "scene", "scenes", "shot", "shots",
  "second", "seconds", "sec", "the", "a", "an", "for", "with", "and", "or", "of", "to", "on",
  "by", "from", "about", "my", "our", "this", "that", "it", "is", "are", "be", "at", "as",
  "in", "finally", "first", "then", "next", "last", "ending", "style", "tone", "language",
  "korean", "english", "japanese", "vietnamese", "indonesian", "spanish", "chinese",
  "ai", "app", "url", "qr", "cta", "tts", "vs",
]);

/* lang !== "ko"일 때 {b}에 넣을 한글 없는 브랜드 이름을 고릅니다.
   알려진 브랜드 → 영문 브랜드명(태그) → 명령어에 적힌 영문 브랜드 토큰 → 언어별 일반 표현 순서. */
function safeBrandName(brand, command, lang) {
  const known = brand && BRAND_EN_NAME[brand.name];
  if (known) return known;
  if (brand && brand.tag && !hasHangul(brand.tag)) return brand.tag;
  const tokens = String(command || "").match(/[A-Za-z][A-Za-z0-9&'.-]{1,}/g) || [];
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/^[.'-]+|[.'-]+$/g, "");
    if (tok.length < 2) continue;
    if (LATIN_STOPWORDS.has(tok.toLowerCase())) continue;
    return tok;
  }
  return GENERIC_BRAND[lang] || GENERIC_BRAND.en;
}

function cleanText(v, max = 120) {
  let s = String(v == null ? "" : v)
    .replace(/```[a-z]*|```/gi, " ")
    .replace(/[*_#`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  s = s.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();
  if (s.length > max) s = s.slice(0, max).trim();
  return s;
}

/* ---------------- 명령어 구체 지시 해석 ---------------- */
const KO_COUNT = { "한": 1, "두": 2, "세": 3, "네": 4, "다섯": 5, "여섯": 6, "일곱": 7, "여덟": 8 };

/** "4장면", "5컷", "장면 3개", "네 장면" 같은 장면 수 지시를 읽습니다. */
export function detectSceneCount(command) {
  const text = String(command || "");
  let m = text.match(/(\d{1,2})\s*(?:개\s*)?(?:장면|컷|scenes?|shots?)/i);
  if (m) { const n = parseInt(m[1], 10); if (n >= 1 && n <= 8) return n; }
  m = text.match(/(?:장면|컷)\s*(?:수[는은]?|을|를)?\s*(\d{1,2})\s*(?:개|장면|컷)/);
  if (m) { const n = parseInt(m[1], 10); if (n >= 1 && n <= 8) return n; }
  m = text.match(/(한|두|세|네|다섯|여섯|일곱|여덟)\s*(?:개의\s*)?(?:장면|컷)/);
  if (m) return KO_COUNT[m[1]];
  return null;
}

/* ---------------- 목표 영상 길이(초) ---------------- */
/** 명령어에서 "30초", "50초", "1분", "1분 30초", "30 seconds", "45s", "30-second" 같은
    목표 영상 길이를 초로 읽습니다. 15~120초 범위만 목표 시간으로 인정합니다(그 밖의 숫자는 무시). */
export function detectTargetSeconds(command) {
  const text = String(command || "");
  if (!text.trim()) return null;
  let sec = null;
  // 1) "1분", "1분 30초", "2 min", "1 minute 30 seconds"
  let m = text.match(/(\d{1,3})\s*(?:분|min(?:ute)?s?)\s*(\d{1,2})?\s*(?:초|sec(?:ond)?s?|s\b)?/i);
  if (m) {
    const min = parseInt(m[1], 10);
    const extra = m[2] ? parseInt(m[2], 10) : 0;
    if (min >= 1 && min <= 2 && extra < 60) sec = min * 60 + extra;
  }
  // 2) "30초", "30 초", "45s", "45 sec", "30 seconds", "30-second"
  if (sec == null) {
    m = text.match(/(\d{1,3})[\s-]*(?:초|seconds?|secs?|s(?![a-zA-Z]))/i);
    if (m) sec = parseInt(m[1], 10);
  }
  // 3) 영어 단어 "one minute", "half a minute"
  if (sec == null) {
    if (/\b(?:one|a)\s*minute\b/i.test(text)) sec = 60;
    else if (/\bhalf\s*(?:a\s*)?minute\b/i.test(text)) sec = 30;
  }
  if (sec == null || !Number.isFinite(sec) || sec < 15 || sec > 120) return null;
  return Math.round(sec);
}

/** 목표 시간에 맞출 때 장면 수 자동 산출 — 1장면 약 8초 기준, 3~12장면.
    예) 30초 → 4장면, 50초 → 6장면, 60초 → 8장면 */
export function targetSceneCount(targetSec) {
  const s = Number(targetSec) || 0;
  if (s < 15) return null;
  return Math.max(3, Math.min(12, Math.round(s / 8)));
}

/* 언어별 1초에 읽는 글자 수(공백 포함) — 실제 성우 음성 길이를 재서 맞춘 값(한국어는 render.js의 5.6과 동일). */
const NARR_CHARS_PER_SEC_BY_LANG = { ko: 5.6, en: 14.5, ja: 4.1, zh: 4.3, vi: 11.8, id: 8.7, es: 13.5 };
function narrCharsPerSec(lang) {
  return NARR_CHARS_PER_SEC_BY_LANG[lang] || 5.6;
}

/* 목표 시간에 맞는 장면당 대본 글자 수(공백 포함).
   장면 길이 ≈ 대본 글자 수 / 초당 글자 수 + 0.62초, 앞뒤 여백 0.85초(LEAD_IN+TAIL) 기준입니다. */
function targetCharsForScene(targetSec, count, lang = "ko") {
  const perScene = Math.max(2.2, (Number(targetSec) - 0.85) / Math.max(1, count || 1));
  return Math.max(8, Math.round((perScene - 0.62) * narrCharsPerSec(lang)));
}

/* 대본이 너무 길면 문장 경계에서 줄이고, 너무 짧으면 같은 언어의 짧은 마무리 문장을 붙여
   목표 글자 수에 맞춥니다(스마트 템플릿·AI 응답이 목표 시간을 놓치지 않게). */
const FIT_FILLERS = {
  ko: ["지금 바로 확인해 보세요.", "누구나 쉽게 시작할 수 있습니다.", "자세한 내용은 아래 링크에서 확인하세요.", "오늘부터 함께 시작해 보세요.", "부담 없이 먼저 체험해 보세요."],
  en: ["Try it today.", "Anyone can get started right away.", "Check the link below for more details.", "Start today and see the difference.", "It is free to try."],
  ja: ["今すぐチェックしてみてください。", "誰でもかんたんに始められます。", "詳しくは下のリンクから確認できます。", "今日から始めてみましょう。", "まずは無料で試せます。"],
  vi: ["Hãy xem ngay nhé.", "Ai cũng có thể bắt đầu dễ dàng.", "Xem thêm ở liên kết bên dưới.", "Bắt đầu ngay hôm nay.", "Bạn có thể dùng thử miễn phí."],
  es: ["Pruébalo ahora mismo.", "Cualquiera puede empezar fácilmente.", "Entra en el enlace de abajo para saber más.", "Empieza hoy mismo.", "Puedes probarlo gratis."],
  id: ["Coba sekarang juga.", "Siapa pun bisa mulai dengan mudah.", "Cek tautan di bawah untuk info lengkap.", "Mulai hari ini.", "Bisa dicoba gratis."],
  zh: ["现在就来看看吧。", "谁都能轻松开始。", "详细内容请点开下方链接查看。", "今天就开始吧。", "可以先免费试一试。"],
};

function fitNarrationLength(text, targetChars, lang, { allowTrim = true, fillerSeed = 0 } = {}) {
  let s = String(text || "").replace(/\s+/g, " ").trim();
  if (!s || !targetChars) return s;
  // 1) 너무 길면 문장 경계에서만 자릅니다.
  //    (첫 문장 하나가 이미 목표보다 길면 말이 어색해지지 않게 그대로 둡니다 — 문장 중간은 자르지 않음)
  if (allowTrim && s.length > targetChars + 4) {
    const parts = (s.match(/[^.!?。？！]+[.!?。？！]?/g) || [s]).map((p) => p.trim()).filter(Boolean);
    let cut = "";
    for (const piece of parts) {
      if (cut.length + (cut ? 1 : 0) + piece.length <= targetChars + 2) cut = cut ? cut + " " + piece : piece;
      else break;
    }
    if (cut) s = cut;
  }
  // 2) 너무 짧으면 같은 언어의 짧은 마무리 문장을 붙여 목표에 맞춥니다.
  //    (장면마다 시작 위치를 달리해 같은 문장이 연달아 반복되지 않게 합니다.)
  const fillers = FIT_FILLERS[lang] || FIT_FILLERS.en;
  const start = ((Number(fillerSeed) || 0) % fillers.length + fillers.length) % fillers.length;
  for (let k = 0; k < fillers.length + 1 && s.length < targetChars - 4; k++) {
    const add = fillers[(start + k) % fillers.length];
    const next = s + " " + add;
    if (next.length > targetChars + 10) break;
    s = next;
  }
  return s;
}

const TONE_STEM = "(?:차분|잔잔|조용|진지|전문|신뢰|따뜻|감동|친근|다정|밝|화사|귀엽|신나|활기|활발|경쾌|흥겨|열정|재밌|재미|유머|웃기|코믹|힙|세련|고급|모던|간결|짧|길게|길고|극적|드라마틱|급박|빠르게|느긋|초등학생|어린이|아이들|학부모|원장님|학생에게|10대|20대|시니어|존댓말|반말|설명하듯|과장|솔직|담백|현실적|시원|스타일리시|energetic|calm|cheerful|upbeat|excit|fun|serious|professional|friendly|warm|emotional|humor|formal|casual|dramatic|cinematic|playful|cute|for kids|fast|slow|bold|minimal)";
const TONE_RE = new RegExp(TONE_STEM);
const TONE_STRIP_RE = new RegExp(TONE_STEM + "|(?:차게|하게|하듯|처럼|스럽게|되게|게|으로|로|에게|한테|맞게|스타일|느낌|분위기|톤)", "g");

/** "활기차게", "차분하게", "초등학생에게 설명하듯" 같은 분위기·톤 지시를 찾습니다. */
export function extractTone(command) {
  const raw = String(command || "");
  const parts = raw.split(/[\n,，、。!?！？;；]+|\.(?=\s|$)/).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  return parts
    .filter((p) => TONE_RE.test(p))
    .map((p) => p.replace(/\d{1,2}\s*(?:개\s*)?(?:장면|컷|scenes?|shots?)\s*(?:으로|로)?/gi, " ").replace(/(?:장면|컷)\s*\d{1,2}\s*개?\s*(?:으로|로)?/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" / ");
}

function isToneOnlyClause(p) {
  if (!TONE_RE.test(p)) return false;
  const left = p.replace(TONE_STRIP_RE, "").replace(/[\s~!?.,'"“”‘’]/g, "");
  return left.length < 2;
}

/** 명령어를 [, . / 그리고 / 마지막엔 ...] 기준으로 나눠 실제 장면에 넣을 내용 조각으로 만듭니다. */
export function splitCommandClauses(command) {
  let t = String(command || "").replace(/\r?\n+/g, ". ").replace(/\s+/g, " ").trim();
  if (!t) return [];
  t = stripTimeMentions(t);
  t = t
    .replace(/(?:한국어|한글|한국말|영어|일본어|일어|베트남어|인도네시아어|인니어|스페인어|중국어)\s*(?:로|말로)\s*/g, " ")
    .replace(/\b(?:Korean|English|Japanese|Vietnamese|Indonesian|Spanish|Chinese)\b/gi, " ")
    .replace(/\d{1,2}\s*(?:개\s*)?(?:장면|컷|scenes?|shots?)\s*(?:으로|로)?/gi, " ")
    .replace(/(?:장면|컷)\s*(?:수[는은]?|을|를)?\s*\d{1,2}\s*(?:개|장면|컷)\s*(?:으로|로)?/g, " ")
    .replace(/(?:한|두|세|네|다섯|여섯|일곱|여덟)\s*(?:개의\s*)?(?:장면|컷)\s*(?:으로|로)?/g, " ")
    .replace(/(?:만들어\s*줘|만들어|해\s*줘|해줘|해주세요|부탁해요|부탁해)\s*/g, " ")
    .replace(/\b(?:make|create|please)\b/gi, " ");
  const parts = t.split(/[,，、。!?！？;；]+|\.(?=\s|$)|\s+(?:그리고|그런\s*다음|그담|마지막(?:엔|으로는|에는)?|처음(?:엔|으로는)?|먼저|우선|다음(?:엔|으로는)?|끝으로|and then|then|finally|lastly)\s+/i);
  const out = [];
  for (let p of parts) {
    p = p.replace(/^(?:그리고|또는|또|마지막(?:엔|으로)?|처음(?:엔|으로)?|먼저|우선|다음(?:엔|으로)?|끝으로)\s+/i, "")
      .replace(/\s+/g, " ").replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, "").replace(/[.!?。！？]+$/, "").trim();
    if (p.length < 2 || isToneOnlyClause(p)) continue;
    // "배틀링고 홍보", "플레이온 소개"처럼 브랜드명+일반 단어뿐인 조각은 템플릿에 맡깁니다.
    const genericLeft = p.replace(/(배틀링고|말문클릭|코리언클릭|영고|플레이온|홍보|소개|영상|쇼츠|릴스|숏폼|하이라이트|만들기|제작)/g, "").replace(/[\s~!?.,]/g, "");
    if (genericLeft.length < 2) continue;
    out.push(p);
  }
  return out;
}

export function parseCommandDetails(command) {
  const raw = String(command || "").trim();
  return {
    sceneCount: detectSceneCount(raw),
    targetSec: detectTargetSeconds(raw),
    tone: extractTone(raw),
    clauses: splitCommandClauses(raw),
  };
}

function clauseTitle(c) {
  let t = String(c || "").replace(/\s+/g, " ").trim();
  const END_RE = /(?:에\s*대해|에 대해|에 대한|을|를|이|가)?\s*(?:소개하고|소개해\s*줘|소개해|소개|설명하고|설명해\s*줘|설명해|설명|알려\s*줘|알려줘|말해\s*줘|말해줘|다운로드하라고|다운로드해|다운로드|시작하라고|신청하라고|참여하라고|하라고|해\s*줘|해줘|해주세요|하고|입니다|이에요)\s*$/;
  for (let i = 0; i < 3; i++) {
    const n = t.replace(END_RE, "").trim();
    if (n === t) break;
    t = n;
  }
  if (!t) {
    if (/다운로드|설치|구독|신청|클릭|방문|링크/.test(c)) t = c.replace(/하라고\s*(?:해\s*줘|해줘)?\s*$/g, "").trim();
    else t = c;
  }
  return cleanText(t.length > 20 ? t.slice(0, 20).trim() : t, 40);
}

function clauseSubtitle(c, brand) {
  const m = String(c || "").match(/\d{1,2}\s*월\s*\d{1,2}\s*일(?:\s*\([^)]*\)|\s*[월화수목금토일]요일)?|\d{1,2}\s*:\s*\d{1,2}|\d{1,2}\s*(?:시|분|초|명|개|회|원|%)/);
  if (m) return cleanText(m[0].replace(/\s+/g, " "), 60);
  return cleanText(clauseTitle(c), 60) || brand.name;
}

function clauseNarration(c) {
  let s = String(c || "").replace(/^(?:그리고|또는|또|마지막(?:엔|으로)?|처음(?:엔|으로)?|먼저|우선|다음(?:엔|으로)?|끝으로)\s+/i, "")
    .replace(/\s+/g, " ").trim();
  s = s.replace(/하라고\s*(?:해\s*줘|해줘|해주세요)?\s*$/g, "하세요");
  s = s.replace(/(?:해\s*줘|해줘|해주세요)\s*$/g, "");
  s = s.replace(/소개하고\s*$/g, "소개합니다");
  s = s.replace(/소개해\s*$/g, "소개합니다");
  s = s.replace(/설명하고\s*$/g, "설명합니다");
  s = s.replace(/설명해\s*$/g, "설명합니다");
  s = s.replace(/설명\s*$/g, "설명해 드립니다");
  s = s.replace(/알려\s*줘\s*$/g, "알려 드립니다");
  if (!/[.!?。！？]$/.test(s)) s += ".";
  return cleanText(s, 300);
}

function normalizeBg(v, idx) {
  if (typeof v === "string" && /^s:[01]$/.test(v.trim())) return v.trim();
  const n = Number(v);
  if (Number.isFinite(n) && n >= 0 && n < PALETTE_COUNT) return Math.floor(n);
  const seq = [0, 7, 1, 3, 2, 8];
  return seq[idx % seq.length];
}

function extractJson(res) {
  if (!res) return null;
  if (typeof res === "object" && res.data && typeof res.data === "object" && Array.isArray(res.data.scenes)) {
    return res.data;
  }
  let txt = "";
  if (typeof res === "string") txt = res;
  else txt = res.reply || res.text || res.raw || "";
  if (!txt) return null;
  txt = String(txt).replace(/```json|```/gi, "").trim();
  const a = txt.indexOf("{");
  const b = txt.lastIndexOf("}");
  if (a >= 0 && b > a) txt = txt.slice(a, b + 1);
  try { return JSON.parse(txt); } catch (_) { return null; }
}

function normalizePlan(raw, fallback, { sceneCount = null, targetSec = null, lang = "ko" } = {}) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.scenes)) return null;
  const isKo = lang === "ko";
  const fbScenes = fallback && Array.isArray(fallback.scenes) && fallback.scenes.length ? fallback.scenes : [];
  const fbAt = (idx) => fbScenes.length ? fbScenes[Math.min(Math.max(idx, 0), fbScenes.length - 1)] : { title: "", subtitle: "", narration: "" };
  const scenes = raw.scenes.map((s, idx) => {
    if (!s || typeof s !== "object") return null;
    const fb = fbAt(idx);
    let title = cleanText(s.title || s.heading || "", 40);
    let subtitle = cleanText(s.subtitle || s.sub || s.subtext || "", 60);
    let narration = cleanText(s.narration || s.script || s.voice || s.text || "", 300);
    // 외국어 영상인데 AI가 한글을 섞어 보냈으면 그 필드만 순수 외국어 템플릿으로 교체합니다.
    if (!isKo) {
      if (hasHangul(title)) title = fb.title || "";
      if (hasHangul(subtitle)) subtitle = fb.subtitle || "";
      if (hasHangul(narration)) narration = fb.narration || "";
    }
    if (!narration && !title) return null;
    return {
      title: title || subtitle || fb.title || "",
      subtitle,
      narration: narration || title,
      bg: normalizeBg(s.bg != null ? s.bg : (s.background != null ? s.background : s.bgIndex), idx),
    };
  }).filter(Boolean);
  const need = sceneCount ? 1 : 3;
  if (scenes.length < need) return null;
  let out = scenes.slice(0, sceneCount || 6);
  // 사용자가 장면 수를 지정했는데 AI가 모자라게 줬으면 스마트 템플릿으로 빈자리를 채워 약속한 장면 수를 지킵니다.
  if (sceneCount && out.length < sceneCount && fbScenes.length) {
    let k = 0;
    while (out.length < sceneCount) {
      const f = fbScenes[Math.min(k, fbScenes.length - 1)];
      out.push({ ...f });
      k++;
    }
  }
  // 목표 시간이 지정됐으면 AI가 쓴 대본 길이도 목표에 맞춰 보정합니다.
  // (너무 길면 문장 경계에서 자르고, 너무 짧으면 같은 언어의 짧은 마무리 문장을 붙입니다.)
  if (targetSec && out.length) {
    const chars = targetCharsForScene(targetSec, out.length, lang);
    out = out.map((sc, idx) => {
      const fitted = fitNarrationLength(sc.narration, chars, lang, { fillerSeed: idx });
      return fitted ? { ...sc, narration: fitted } : sc;
    });
  }
  // 마무리 안전장치: 외국어 영상이면 모든 장면의 title/subtitle/narration에 한글이 0자가 되도록 한 번 더 교체합니다.
  if (!isKo) {
    out = out.map((sc, idx) => {
      const fb = fbAt(idx);
      return {
        ...sc,
        title: hasHangul(sc.title) ? (fb.title || "") : sc.title,
        subtitle: hasHangul(sc.subtitle) ? (fb.subtitle || "") : sc.subtitle,
        narration: hasHangul(sc.narration) ? (fb.narration || "") : sc.narration,
      };
    });
  }
  let brandName = cleanText(raw.brandName || raw.brand || fallback.brandName, 28) || fallback.brandName;
  let brandTag = cleanText(raw.brandTag || raw.tag || fallback.brandTag, 24).toUpperCase() || fallback.brandTag;
  if (!isKo) {
    if (hasHangul(brandName)) brandName = fallback.brandName || "";
    if (hasHangul(brandTag)) brandTag = cleanText(fallback.brandTag || fallback.brandName || "", 24).toUpperCase();
  }
  // 마지막 장면 대본이 없으면 CTA 문장으로 채웁니다.
  return {
    brandName,
    brandTag,
    bgm: BGM_OK.includes(raw.bgm) ? raw.bgm : fallback.bgm,
    transition: TRANS_OK.includes(raw.transition) ? raw.transition : "fade",
    scenes: out,
    source: "ai",
  };
}

function buildMessages(command, { lang = "ko", ratio = "9:16", sceneCount = null, targetSec = null, tone = "", clauses = [] } = {}) {
  const langName = LANG_NAME[lang] || "한국어";
  const isKo = lang === "ko";
  const zeroHangulLine = isKo
    ? ""
    : `Even if the user command is written in Korean, EVERY title, subtitle, and narration MUST be 100% in ${langName} with ZERO Korean Hangul characters.`;
  const schema = '{"brandName":"...","brandTag":"...","bgm":"upbeat|bright|calm","transition":"fade|slide|zoom","scenes":[{"title":"...","subtitle":"...","narration":"...","bg":0}]}';
  const ratioTxt = ratio === "16:9" ? "16:9 가로형(유튜브·제안서)" : "9:16 세로형(쇼츠·틱톡·릴스)";
  const sys = isKo
    ? "너는 무료 영상 제작 스튜디오 '영상 스튜디오'의 숏폼 영상 기획자다. 사용자 명령에 적힌 구체적인 지시(장면 수, 꼭 넣을 문구·숫자·날짜·대상, 분위기·톤, 순서)를 하나도 생략하지 않고 JSON 기획에 그대로 반영한다. 반드시 유효한 JSON 객체 하나만 출력한다. 설명, 인사, 마크다운 코드블록을 절대 쓰지 않는다."
    : `${zeroHangulLine} You are a short-form video planner for a free video studio. Follow EVERY specific instruction in the user's request (number of scenes, required facts/numbers/dates/phrases, tone/mood, order) without omitting anything. Output ONLY one valid JSON object. No explanations, no markdown code fences.`;
  const countLine = sceneCount
    ? `장면 수: 반드시 정확히 ${sceneCount}개 — scenes 배열은 정확히 ${sceneCount}개 항목이어야 합니다. ${sceneCount}개보다 많거나 적으면 안 됩니다.`
    : "분량: 장면 4~6개, 전체 약 25~35초.";
  const targetCount = sceneCount || targetSceneCount(targetSec) || 5;
  // AI는 글자 수 지시를 조금 길게 쓰는 경향이 있어 지시 글자 수는 목표 계산값보다 10% 짧게 안내합니다.
  const hintChars = Math.max(8, Math.round(targetCharsForScene(targetSec, targetCount, lang) * 0.9));
  const targetLine = targetSec
    ? `목표 영상 총 길이: 약 ${targetSec}초 — 전체 나레이션을 합쳤을 때 약 ${targetSec}초(한 장면에 약 ${(targetSec / targetCount).toFixed(1)}초)가 되도록 각 장면 대본 길이를 조절하세요. ${lang === "ko" ? `[최우선 규칙] 모든 장면의 narration은 공백 포함 ${hintChars}자 내외, 절대로 ${hintChars + 6}자를 넘기지 마세요. 한 문장으로 짧게 쓰세요.` : `[TOP PRIORITY] Each scene narration must be about ${hintChars} characters (including spaces) and MUST NOT exceed ${hintChars + 8} characters. Keep each narration to one short sentence.`}`
    : "";
  const toneLine = tone ? `분위기·톤: "${tone}" — 이 지시를 제목·부제·대본의 문체와 단어 선택에 그대로 반영하세요.` : "";
  const clauseLines = clauses.length
    ? "반드시 포함할 내용 (하나라도 빠뜨리면 안 됩니다. 사용자가 쓴 구체 표현·숫자·날짜·이름·행동 지시를 요약하거나 바꾸지 말고 그대로 넣으세요):\n" + clauses.map((c, i) => `${i + 1}) ${c}`).join("\n")
    : "";
  const user = [
    zeroHangulLine,
    `사용자 명령 원문 (그대로 준수): """${command}"""`,
    `화면 비율: ${ratioTxt}`,
    `출력 언어: ${langName} (${lang}) — brandName, title, subtitle, narration을 모두 ${langName}로 작성. brandTag는 짧은 영문 대문자 브랜드명도 가능.`,
    countLine,
    targetLine,
    toneLine,
    clauseLines,
    "장면 순서와 구성: 사용자가 '처음 / 그다음 / 마지막엔'처럼 순서나 장면별 지시를 주면 그 순서를 그대로 따릅니다. 첫 장면은 시선을 끄는 강한 후킹, 중간은 핵심 내용, 마지막은 사용자가 말한 행동 유도(CTA).",
    "장면마다 성우 대본(narration)은 실제 성우가 읽기 편한 자연스러운 구어체 1~2문장. 명령에 구체 내용이 많으면 생략하지 말고 장면별로 나눠 모두 넣습니다.",
    "사용자가 지정한 문구·숫자·날짜·참가 방법·대상은 반드시 그대로 포함합니다. 명령에 없는 구체적 수치·날짜·전화번호·주소는 지어내지 말 것. 명령에 나온 사실만 사용.",
    "출력 전 스스로 확인: 반드시 포함할 내용 목록의 모든 항목이 실제로 어느 장면의 title·subtitle·narration에 들어갔는지, scenes 개수가 요청한 장면 수와 정확히 같은지 확인하고 빠진 것이 있으면 채워서 출력하세요.",
    "문체: 실제 성우가 읽기 편한 존댓말 구어체. 사용자가 쓴 숫자·날짜·표현(예: 3:3, 12월 19일)은 그대로 유지하고, 영문 약어만 읽기 쉽게 풀어 쓰기(예: AI → 에이아이). 이모지·해시태그·따옴표 금지.",
    "title은 12자 이내 짧고 굵게, subtitle은 20자 이내 강조 문구.",
    `bg는 배경 팔레트 번호(0~${PALETTE_COUNT - 1}) 중 장면마다 어울리게: 0 딥퍼플, 1 오션블루, 2 선셋오렌지, 3 민트그린, 4 미드나잇, 5 핑크팝, 6 골드클래식, 7 스카이, 8 인디고. 밝은 흰 배경이 어울리는 장면 1개는 "s:1" 가능.`,
    'bgm은 "upbeat"(경쾌한 비트) | "bright"(밝은 피아노) | "calm"(차분한 패드) 중 하나. 분위기·톤 지시가 있으면 bgm과 문체에 반영.',
    'transition은 "fade" | "slide" | "zoom" 중 하나.',
    "brandName은 저장 파일 이름에 쓸 짧은 이름(예: 코리언클릭), brandTag는 화면 상단 태그(영문 대문자 권장).",
    `아래 스키마 그대로 JSON만 출력하세요 (scenes는 ${sceneCount ? `정확히 ${sceneCount}개` : "4~6개"} 항목):\n${schema}`,
  ].filter(Boolean).join("\n");
  return {
    systemPrompt: sys,
    messages: [
      { role: "user", content: user },
    ],
  };
}

async function callTutor(command, ctx) {
  const { systemPrompt, messages } = buildMessages(command, ctx);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 11000);
  try {
    const res = await fetch(TUTOR_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        site: "younggo",
        tier: "free",
        lang: ctx.lang === "ko" ? "ko" : "en",
        outputMode: "raw",
        maxTokens: 1600,
        temperature: 0.85,
        systemPrompt,
        messages,
      }),
    });
    if (!res.ok) throw new Error("AI 서버 응답 " + res.status);
    const j = await res.json();
    if (!j || j.ok === false) {
      throw new Error((j && j.error && j.error.message) || "AI 응답을 받지 못했습니다");
    }
    return extractJson(j);
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------- 스마트 로컬 템플릿 (폴백) ---------------- */
const LOCAL_TEMPLATES = {
  ko: [
    ["잠깐, 이거 아세요?", "{b}, 지금 시작하세요", "잠깐! {b}, 아직도 모르고 계셨나요? 오늘 딱 삼십 초면 핵심만 콕 집어 알려 드립니다."],
    ["왜 다들 시작할까", "이유가 있습니다", "이미 많은 분이 {b}로 달라진 경험을 하고 있습니다. 도대체 왜 인기인지 궁금하지 않으세요?"],
    ["핵심은 한 가지", "쉽고 빠르게", "복잡하게 생각할 필요 없습니다. 핵심은 딱 한 가지, 누구나 쉽고 빠르게 시작할 수 있다는 점입니다."],
    ["무료로 시작", "지금 바로", "게다가 지금은 무료로 바로 시작할 수 있습니다. 부담 없이 먼저 체험해 보세요."],
    ["지금 시작하세요", "{b}와 함께", "오늘부터 {b}와 함께 새로운 변화를 시작해 보세요. 자세한 내용은 아래 링크에서 확인하실 수 있습니다."],
  ],
  en: [
    ["Wait, did you know?", "{b} starts today", "Wait! Haven't you heard about {b} yet? Give me thirty seconds and I'll show you the one thing that matters."],
    ["Why everyone's switching", "There's a reason", "Thousands of people are already seeing real results with {b}. Want to know why?"],
    ["One simple idea", "Easy and fast", "It doesn't have to be complicated. One simple idea is all it takes, and anyone can start right away."],
    ["Start for free", "Right now", "And the best part? You can start for free today. Try it first with zero risk."],
    ["Start today", "With {b}", "Start something new with {b} today. Check the link below to learn more and get started."],
  ],
  ja: [
    ["ちょっと待って、知ってますか？", "{b}、今始めよう", "ちょっと待って！{b}のこと、まだ知らないんですか？30秒で大事なポイントだけお伝えします。"],
    ["なぜみんな始めるの？", "理由があります", "もう多くの人が{b}で変化を実感しています。なぜ人気なのか気になりませんか？"],
    ["ポイントは一つだけ", "かんたん・すぐ", "むずかしく考える必要はありません。大事なのはシンプルな一つのこと、誰でもすぐに始められます。"],
    ["無料でスタート", "今すぐ", "しかも今なら無料ですぐ始められます。まずは気軽に試してみてください。"],
    ["今すぐ始めよう", "{b}と一緒に", "今日から{b}で新しい一歩を踏み出しましょう。詳しくは下のリンクから確認できます。"],
  ],
  vi: [
    ["Khoan đã, bạn biết chưa?", "{b} bắt đầu ngay", "Khoan đã! Bạn đã biết về {b} chưa? Chỉ ba mươi giây thôi, tôi sẽ chỉ ra điều quan trọng nhất."],
    ["Vì sao ai cũng dùng?", "Có lý do cả", "Rất nhiều người đã thay đổi nhờ {b}. Bạn có tò mò vì sao không?"],
    ["Chỉ một điều cốt lõi", "Dễ và nhanh", "Không cần phức tạp. Chỉ một điều đơn giản là đủ, ai cũng bắt đầu ngay được."],
    ["Bắt đầu miễn phí", "Ngay bây giờ", "Hơn nữa, hôm nay bạn có thể bắt đầu miễn phí. Cứ thử trước mà không mất gì."],
    ["Bắt đầu hôm nay", "Cùng {b}", "Hãy bắt đầu điều mới cùng {b} từ hôm nay. Xem thêm ở liên kết bên dưới nhé."],
  ],
  es: [
    ["¿Sabías esto?", "{b} empieza hoy", "¡Espera! ¿Todavía no conoces {b}? En solo treinta segundos te cuento lo más importante."],
    ["¿Por qué todos lo usan?", "Hay una razón", "Miles de personas ya están viendo resultados con {b}. ¿Tienes curiosidad por saber por qué?"],
    ["La clave es una sola", "Fácil y rápido", "No hace falta complicarse. La clave es una sola idea simple, y cualquiera puede empezar hoy mismo."],
    ["Empieza gratis", "Ahora mismo", "Y lo mejor: hoy puedes empezar gratis. Pruébalo primero sin ningún riesgo."],
    ["Empieza hoy", "Con {b}", "Hoy mismo empieza algo nuevo con {b}. Entra en el enlace de abajo para saber más y comenzar."],
  ],
  id: [
    ["Tunggu, sudah tahu belum?", "{b} mulai sekarang", "Tunggu! Sudah tahu tentang {b}? Tiga puluh detik saja, saya jelaskan inti terpentingnya."],
    ["Kenapa banyak yang beralih?", "Ada alasannya", "Banyak orang sudah merasakan perubahan dengan {b}. Penasaran kenapa?"],
    ["Intinya cuma satu", "Mudah dan cepat", "Tidak perlu rumit. Intinya cuma satu hal sederhana, siapa pun bisa langsung mulai."],
    ["Mulai gratis", "Sekarang juga", "Apalagi sekarang bisa mulai gratis. Coba dulu tanpa beban sama sekali."],
    ["Mulai hari ini", "Bersama {b}", "Mulai perubahan baru bersama {b} hari ini. Cek tautan di bawah untuk info lengkapnya."],
  ],
  zh: [
    ["等一下，你知道吗？", "{b} 现在开始", "等一下！你还没听说过{b}吗？三十秒就能听懂最重要的重点。"],
    ["为什么大家都在用", "有原因的", "已经有很多人通过{b}看到了变化。你不好奇为什么吗？"],
    ["关键只有一个", "简单又快速", "不用想得太复杂，关键只有一个简单的地方，谁都能马上开始。"],
    ["免费开始", "就是现在", "而且现在可以免费开始，毫无负担地先试一试吧。"],
    ["今天就开始", "{b} 和你一起", "从今天起在{b}开始新的改变吧。详细内容可以点开下面的链接查看。"],
  ],
};

export function buildLocalPlan(command, { lang = "ko", ratio = "9:16", sceneCount = null, targetSec = null } = {}) {
  const isKo = lang === "ko";
  const brand = pickBrand(command);
  // 외국어 선택 시에는 절대 한국어 템플릿으로 떨어지지 않게 합니다.
  const tpl = LOCAL_TEMPLATES[lang] || (isKo ? LOCAL_TEMPLATES.ko : LOCAL_TEMPLATES.en);
  const bgs = brand.bgs || [0, 7, 1, 3, 2];
  const reqCount = sceneCount || detectSceneCount(command);
  const tgtSec = targetSec != null ? targetSec : detectTargetSeconds(command);
  const clauses = splitCommandClauses(command);
  // 외국어 영상이면 한글이 섞인 한국어 원문 조각은 제목·부제·대본에 쓰지 않습니다.
  // (영문 브랜드명 등 한글 없는 조각만 장면 원문으로 쓰고, 나머지는 그 언어 템플릿 문장으로 채웁니다.)
  const clauseTexts = isKo ? clauses : clauses.filter((c) => !hasHangul(c));
  // 사용자가 장면 수를 직접 말하지 않았으면 목표 시간에 맞춰 장면 수를 자동 산출합니다(약 8초에 1장면).
  const count = reqCount || (tgtSec ? targetSceneCount(tgtSec) : null) || Math.max(clauses.length, 5);
  const brandLabel = isKo ? brand.name : safeBrandName(brand, command, lang);
  const brandRef = isKo ? brand : { ...brand, name: brandLabel, tag: brand.tag || "" };
  const makeTplScene = (i) => {
    const row = tpl[i % tpl.length];
    return {
      title: cleanText(row[0].replace(/\{b\}/g, brandLabel), 40),
      subtitle: cleanText(row[1].replace(/\{b\}/g, brandLabel), 60),
      narration: cleanText(row[2].replace(/\{b\}/g, brandLabel), 300),
      bg: bgs[i % bgs.length],
    };
  };
  const rows = [];
  if (clauseTexts.length) {
    // 사용자가 입력한 문장 조각을 실제 장면 제목·자막·나레이션에 그대로 녹입니다.
    const use = clauseTexts.slice(0, count);
    const overflow = clauseTexts.slice(count);
    use.forEach((c, i) => {
      let narration = clauseNarration(c);
      if (i === 0 && brandRef.name && !narration.includes(brandRef.name)) narration = cleanText(`${brandRef.name}! ${narration}`, 300);
      if (i === use.length - 1 && overflow.length) narration = cleanText(`${narration} ${overflow.join(", ")}`, 300);
      rows.push({
        title: clauseTitle(c) || brandRef.name,
        subtitle: clauseSubtitle(c, brandRef) || brandRef.name,
        narration,
        bg: bgs[i % bgs.length],
      });
    });
    // 지정한 장면 수가 모자라면 브랜드 톤 템플릿으로 채우고, 마지막 CTA 조각은 맨 끝에 둡니다.
    if (rows.length < count) {
      const last = rows[rows.length - 1];
      const ctaTail = /다운로드|구독|신청|클릭|방문|시작|링크|download|subscribe|start|click|link/i.test(last.narration) ? rows.pop() : null;
      let ti = rows.length;
      while (rows.length < count - (ctaTail ? 1 : 0)) rows.push(makeTplScene(ti++));
      if (ctaTail) rows.push(ctaTail);
    }
  } else {
    for (let i = 0; i < count; i++) rows.push(makeTplScene(i));
  }
  // 목표 시간이 있으면 각 장면 대본 길이를 목표에 맞춥니다.
  // (사용자가 직접 쓴 내용 조각은 사실을 지우지 않도록 자르지 않고, 모자라면 마무리 문장만 붙입니다.)
  const clauseRowCount = clauseTexts.length ? Math.min(clauseTexts.length, count) : 0;
  if (tgtSec && rows.length) {
    const chars = targetCharsForScene(tgtSec, rows.length, lang);
    rows.forEach((r, i) => {
      r.narration = fitNarrationLength(r.narration, chars, lang, { allowTrim: i >= clauseRowCount, fillerSeed: i });
    });
  }
  const tone = extractTone(command);
  let bgm = brand.bgm || "upbeat";
  if (/차분|잔잔|조용|진지|전문|따뜻|감동|담백|느긋/.test(tone)) bgm = "calm";
  else if (/밝|화사|귀엽|경쾌/.test(tone)) bgm = "bright";
  else if (/신나|활기|활발|흥겨|재밌|재미|열정|힙|빠르게/.test(tone)) bgm = "upbeat";
  if (ratio === "16:9" && rows[0]) rows[0].bg = "s:0";
  return {
    brandName: isKo ? brand.name : brandLabel,
    brandTag: brand.tag || "",
    bgm,
    transition: "fade",
    scenes: rows,
    source: "local",
  };
}

export async function generateVideoPlan(command, { lang = "ko", ratio = "9:16" } = {}) {
  const cmd = String(command || "").trim();
  const details = parseCommandDetails(cmd);
  const targetSec = details.targetSec;
  // 목표 시간("30초", "50초" 등)이 있고 사용자가 장면 수를 직접 쓰지 않았으면 장면 수를 자동으로 정합니다.
  const sceneCount = details.sceneCount || (targetSec ? targetSceneCount(targetSec) : null);
  const fallback = buildLocalPlan(cmd, { lang, ratio, sceneCount, targetSec });
  try {
    const raw = await callTutor(cmd, { lang, ratio, sceneCount, targetSec, tone: details.tone, clauses: details.clauses });
    const plan = normalizePlan(raw, fallback, { sceneCount, targetSec, lang });
    if (plan) return plan;
    console.warn("[aiplan] AI 응답 형식이 맞지 않아 스마트 템플릿으로 대체합니다.");
  } catch (err) {
    console.warn("[aiplan] 무료 AI 실패 → 스마트 템플릿:", (err && err.message) || err);
  }
  return fallback;
}
