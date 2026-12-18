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

function topicName(command) {
  let t = String(command || "").replace(/\s+/g, " ").trim();
  t = t.replace(/(?:한국어|한글|한국말|영어|일본어|일어|베트남어|인도네시아어|인니어|스페인어|중국어)\s*(?:로|말로)\s*/g, " ")
    .replace(/\b(?:Korean|English|Japanese|Vietnamese|Indonesian|Spanish|Chinese)\b/gi, " ")
    .replace(/(나레이션|내레이션)\s*/g, " ");
  t = t.replace(/(만들어\s*줘|만들어|영상|쇼츠|릴스|숏폼|홍보|소개|하이라이트|해\s*줘|해줘|부탁해|30초|20초|40초|초)\s*/g, " ").trim();
  if (!t) t = "우리 서비스";
  return t.length > 16 ? t.slice(0, 16).trim() : t;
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

function normalizePlan(raw, fallback) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.scenes)) return null;
  const scenes = raw.scenes.map((s, idx) => {
    if (!s || typeof s !== "object") return null;
    const title = cleanText(s.title || s.heading || "", 40);
    const subtitle = cleanText(s.subtitle || s.sub || s.subtext || "", 60);
    const narration = cleanText(s.narration || s.script || s.voice || s.text || "", 300);
    if (!narration && !title) return null;
    return {
      title: title || subtitle || fallback.scenes[Math.min(idx, fallback.scenes.length - 1)].title,
      subtitle,
      narration: narration || title,
      bg: normalizeBg(s.bg != null ? s.bg : (s.background != null ? s.background : s.bgIndex), idx),
    };
  }).filter(Boolean);
  if (scenes.length < 3) return null;
  const out = scenes.slice(0, 6);
  // 마지막 장면 대본이 없으면 CTA 문장으로 채웁니다.
  return {
    brandName: cleanText(raw.brandName || raw.brand || fallback.brandName, 28) || fallback.brandName,
    brandTag: cleanText(raw.brandTag || raw.tag || fallback.brandTag, 24).toUpperCase() || fallback.brandTag,
    bgm: BGM_OK.includes(raw.bgm) ? raw.bgm : fallback.bgm,
    transition: TRANS_OK.includes(raw.transition) ? raw.transition : "fade",
    scenes: out,
    source: "ai",
  };
}

function buildMessages(command, { lang = "ko", ratio = "9:16" } = {}) {
  const langName = LANG_NAME[lang] || "한국어";
  const isKo = lang === "ko";
  const schema = '{"brandName":"...","brandTag":"...","bgm":"upbeat|bright|calm","transition":"fade|slide|zoom","scenes":[{"title":"...","subtitle":"...","narration":"...","bg":0}]}';
  const ratioTxt = ratio === "16:9" ? "16:9 가로형(유튜브·제안서)" : "9:16 세로형(쇼츠·틱톡·릴스)";
  const sys = isKo
    ? "너는 무료 영상 제작 스튜디오 '영상 스튜디오'의 숏폼 영상 기획자다. 사용자의 한 줄 명령을 고퀄리티 쇼츠·릴스 기획으로 바꾼다. 반드시 유효한 JSON 객체 하나만 출력한다. 설명, 인사, 마크다운 코드블록을 절대 쓰지 않는다."
    : "You are a short-form video planner for a free video studio. Turn the user's one-line request into a high-quality short video plan. Output ONLY one valid JSON object. No explanations, no markdown code fences.";
  const user = [
    `명령(요청): ${command}`,
    `화면 비율: ${ratioTxt}`,
    `출력 언어: ${langName} (${lang}) — brandName, title, subtitle, narration을 모두 ${langName}로 작성. brandTag는 짧은 영문 대문자 브랜드명도 가능.`,
    "분량: 장면 4~6개, 전체 약 25~35초. 장면마다 성우 대본(narration)은 자연스러운 구어체 1~2문장(약 25~60자).",
    "구성: 첫 장면은 시선을 끄는 강한 후킹(질문·놀라운 사실·공감), 중간은 핵심 장점 2~3개, 마지막은 행동 유도(CTA: 지금 무료로 시작·링크 확인·앱 다운로드 등).",
    "문체: 실제 성우가 읽기 편한 존댓말 구어체. 숫자·영문 약어는 읽기 쉽게 풀어 쓰기(예: 3:3 → 삼 대 삼, AI → 에이아이). 이모지·해시태그·따옴표 금지.",
    "사실: 명령에 없는 구체적 수치·날짜·전화번호·주소는 지어내지 말 것. 명령에 나온 사실만 사용.",
    "title은 12자 이내 짧고 굵게, subtitle은 20자 이내 강조 문구.",
    `bg는 배경 팔레트 번호(0~${PALETTE_COUNT - 1}) 중 장면마다 어울리게: 0 딥퍼플, 1 오션블루, 2 선셋오렌지, 3 민트그린, 4 미드나잇, 5 핑크팝, 6 골드클래식, 7 스카이, 8 인디고. 밝은 흰 배경이 어울리는 장면 1개는 "s:1" 가능.`,
    'bgm은 "upbeat"(경쾌한 비트) | "bright"(밝은 피아노) | "calm"(차분한 패드) 중 하나.',
    'transition은 "fade" | "slide" | "zoom" 중 하나.',
    "brandName은 저장 파일 이름에 쓸 짧은 이름(예: 코리언클릭), brandTag는 화면 상단 태그(영문 대문자 권장).",
    `아래 스키마 그대로 JSON만 출력하세요:\n${schema}`,
  ].join("\n");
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
        maxTokens: 800,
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

export function buildLocalPlan(command, { lang = "ko", ratio = "9:16" } = {}) {
  const brand = pickBrand(command);
  const tpl = LOCAL_TEMPLATES[lang] || LOCAL_TEMPLATES.ko;
  const bgs = brand.bgs || [0, 7, 1, 3, 2];
  const scenes = tpl.map((row, i) => ({
    title: cleanText(row[0].replace(/\{b\}/g, brand.name), 40),
    subtitle: cleanText(row[1].replace(/\{b\}/g, brand.name), 60),
    narration: cleanText(row[2].replace(/\{b\}/g, brand.name), 300),
    bg: bgs[i % bgs.length],
  }));
  if (ratio === "16:9" && scenes[0]) scenes[0].bg = "s:0";
  return {
    brandName: brand.name,
    brandTag: brand.tag || "",
    bgm: brand.bgm || "upbeat",
    transition: "fade",
    scenes,
    source: "local",
  };
}

export async function generateVideoPlan(command, { lang = "ko", ratio = "9:16" } = {}) {
  const cmd = String(command || "").trim();
  const fallback = buildLocalPlan(cmd, { lang, ratio });
  try {
    const raw = await callTutor(cmd, { lang, ratio });
    const plan = normalizePlan(raw, fallback);
    if (plan) return plan;
    console.warn("[aiplan] AI 응답 형식이 맞지 않아 스마트 템플릿으로 대체합니다.");
  } catch (err) {
    console.warn("[aiplan] 무료 AI 실패 → 스마트 템플릿:", (err && err.message) || err);
  }
  return fallback;
}
