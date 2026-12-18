/* 무료 성우 음성 (younggo-voice-api · Edge TTS) 연동
   GET https://younggo-voice-api.vercel.app/api/tts?text=...&voice=...&rate=+0%
   응답: audio/mpeg (CORS 허용) */

export const TTS_ENDPOINT = "https://younggo-voice-api.vercel.app/api/tts";
export const MAX_CHARS = 480;

export const LANGS = [
  {
    id: "ko", flag: "🇰🇷", name: "한국어", label: "한국어",
    voices: [
      { id: "ko-KR-SunHiNeural", name: "선희", gender: "여성", note: "밝고 친근한 기본 목소리" },
      { id: "ko-KR-InJoonNeural", name: "인준", gender: "남성", note: "차분한 안내 방송 톤" },
      { id: "ko-KR-JiMinNeural", name: "지민", gender: "여성", note: "또렷한 낭독체" },
      { id: "ko-KR-HyunsuMultilingualNeural", name: "현수", gender: "남성", note: "한국어+영어 혼용" },
    ],
  },
  {
    id: "en", flag: "🇺🇸", name: "영어", label: "English",
    voices: [
      { id: "en-US-AvaMultilingualNeural", name: "Ava", gender: "여성", note: "다국어 · 기본" },
      { id: "en-US-GuyNeural", name: "Guy", gender: "남성", note: "또렷한 대화체" },
      { id: "en-US-JennyNeural", name: "Jenny", gender: "여성", note: "친근한 대화체" },
    ],
  },
  {
    id: "ja", flag: "🇯🇵", name: "일본어", label: "日本語",
    voices: [
      { id: "ja-JP-NanamiNeural", name: "Nanami", gender: "여성", note: "부드러운 기본 목소리" },
      { id: "ja-JP-KeitaNeural", name: "Keita", gender: "남성", note: "차분한 남성 목소리" },
    ],
  },
  {
    id: "vi", flag: "🇻🇳", name: "베트남어", label: "Tiếng Việt",
    voices: [
      { id: "vi-VN-HoaiMyNeural", name: "Hoai My", gender: "여성", note: "밝은 기본 목소리" },
      { id: "vi-VN-NamMinhNeural", name: "Nam Minh", gender: "남성", note: "차분한 남성 목소리" },
    ],
  },
  {
    id: "id", flag: "🇮🇩", name: "인도네시아어", label: "Bahasa",
    voices: [
      { id: "id-ID-GadisNeural", name: "Gadis", gender: "여성", note: "밝은 기본 목소리" },
      { id: "id-ID-ArdiNeural", name: "Ardi", gender: "남성", note: "차분한 남성 목소리" },
    ],
  },
  {
    id: "zh", flag: "🇨🇳", name: "중국어", label: "中文",
    voices: [
      { id: "zh-CN-XiaoxiaoNeural", name: "Xiaoxiao", gender: "여성", note: "밝은 기본 목소리" },
      { id: "zh-CN-YunxiNeural", name: "Yunxi", gender: "남성", note: "부드러운 남성 목소리" },
    ],
  },
  {
    id: "es", flag: "🇪🇸", name: "스페인어", label: "Español",
    voices: [
      { id: "es-ES-ElviraNeural", name: "Elvira", gender: "여성", note: "밝은 기본 목소리" },
      { id: "es-ES-AlvaroNeural", name: "Alvaro", gender: "남성", note: "차분한 남성 목소리" },
    ],
  },
];

export const LANG_BY_ID = LANGS.reduce((a, l) => { a[l.id] = l; return a; }, {});

export function defaultVoice(langId) {
  const l = LANG_BY_ID[langId] || LANGS[0];
  return l.voices[0].id;
}

export function buildTtsUrl(text, voice, rate) {
  const u = new URL(TTS_ENDPOINT);
  u.searchParams.set("text", text);
  u.searchParams.set("voice", voice);
  u.searchParams.set("rate", rate || "+0%");
  return u.toString();
}

/** 긴 대본을 480자 이하 문장 묶음으로 나눕니다. */
export function splitScript(text, max = MAX_CHARS) {
  const clean = (text || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];

  const parts = clean.split(/(?<=[.?!。？！\n])\s*/).filter(Boolean);
  const out = [];
  let buf = "";
  for (const p of parts) {
    if ((buf + " " + p).trim().length > max) {
      if (buf) out.push(buf.trim());
      if (p.length > max) {
        // 그래도 너무 길면 강제로 자름
        for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max).trim());
        buf = "";
      } else buf = p;
    } else {
      buf = (buf + " " + p).trim();
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.filter(Boolean);
}

async function fetchOnce(url, attempt) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, mode: "cors" });
    if (!res.ok) {
      let msg = `음성 서버 오류 (${res.status})`;
      try {
        const j = await res.json();
        if (j && j.message) msg = j.message;
      } catch (_) { /* 무시 */ }
      throw new Error(msg);
    }
    const buf = await res.arrayBuffer();
    if (!buf || buf.byteLength < 512) throw new Error("음성 데이터가 비어 있습니다");
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

/** 한 덩어리 텍스트 → MP3 ArrayBuffer (실패 시 1회 재시도) */
export async function fetchSpeechBuffer(text, voice, rate) {
  const url = buildTtsUrl(text, voice, rate);
  let lastErr = null;
  for (let i = 0; i < 2; i++) {
    try {
      return await fetchOnce(url, i);
    } catch (e) {
      lastErr = e;
      if (String(e && e.message).includes("글자") || String(e && e.message).includes("최대")) break;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  throw lastErr || new Error("음성 생성 실패");
}

/** 대본 전체 → 이어붙인 AudioBuffer (문장 사이 0.12초) */
export async function synthesize(text, { voice, rate, audioCtx, gap = 0.12 }) {
  const chunks = splitScript(text);
  if (!chunks.length) return null;

  const decoded = [];
  for (const chunk of chunks) {
    const raw = await fetchSpeechBuffer(chunk, voice, rate);
    const audio = await audioCtx.decodeAudioData(raw.slice(0));
    decoded.push(audio);
  }
  if (decoded.length === 1) return decoded[0];

  const sr = audioCtx.sampleRate;
  const gapLen = Math.round(gap * sr);
  const total = decoded.reduce((n, b) => n + b.length + gapLen, 0);
  const out = audioCtx.createBuffer(1, total, sr);
  const ch = out.getChannelData(0);
  let off = 0;
  for (const b of decoded) {
    // 모노로 합칩니다 (TTS는 모노)
    const src = b.numberOfChannels > 1 ? mixToMono(b) : b.getChannelData(0);
    ch.set(src, off);
    off += b.length + gapLen;
  }
  return out;
}

function mixToMono(buffer) {
  const n = buffer.length;
  const out = new Float32Array(n);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < n; i++) out[i] += d[i] / buffer.numberOfChannels;
  }
  return out;
}
