/* 캔버스 렌더러 · 장면 → 프레임 */
import { PALETTES, SOLIDS } from "./presets.js";
import { qrMatrix } from "./qr.js?v=29";

/* ---------------- 사이트 다운로드 QR ---------------- */
/* 마지막 장면 뒤에 붙는 QR 엔딩 카드 길이(초) */
export const END_CARD_DUR = 2.5;

export const QR_SITES = {
  battlelingo: { id: "battlelingo", name: "배틀링고", en: "BattleLingo", url: "https://henry88587113-tech.github.io/battlelingo-app/" },
  younggo: { id: "younggo", name: "영고", en: "YoungGo", url: "https://henry88587113-tech.github.io/speak-young-go/" },
  koreanclick: { id: "koreanclick", name: "말문클릭", en: "KoreanClick", url: "https://henry88587113-tech.github.io/korean-click-flow/" },
  playon: { id: "playon", name: "플레이온", en: "PlayOn", url: "https://henry88587113-tech.github.io/younggo-academy/" },
};

const qrCache = new Map();
function getQrInfo(id) {
  const site = QR_SITES[id];
  if (!site) return null;
  let info = qrCache.get(id);
  if (!info) {
    try {
      const m = qrMatrix(site.url, "M");
      info = { size: m.size, data: m.data, version: m.version, site };
      qrCache.set(id, info);
    } catch (_) { return null; }
  }
  return info;
}

/* ---------------- 긴 동영상 자동 하이라이트 분할 ---------------- */
/* 35초 이상 긴 동영상은 한 장면만 길게 쓰지 않고, 전체 길이에서 균등한 간격으로
   4~5개 구간(초반·중반·후반)을 뽑아 여러 장면에 나눠 배치합니다. */
export const HIGHLIGHT_MIN_DUR = 35;
const HL_MIN_CLIP = 6;      // 구간이 이보다 짧아지면 개수를 줄입니다
export function highlightSegmentCount(dur, requested) {
  const total = Number(dur) || 0;
  if (total < HIGHLIGHT_MIN_DUR) return 1;
  let n = total >= 55 ? 5 : 4;
  if (requested != null && Number.isFinite(Number(requested))) {
    const r = Math.round(Number(requested));
    if (r >= 4 && r <= 5) n = r;
  }
  const maxByDur = Math.max(2, Math.floor(total / HL_MIN_CLIP));
  return Math.max(2, Math.min(n, maxByDur));
}

/* dur(초)의 긴 동영상을 n개 하이라이트 구간으로 나눕니다.
   각 구간은 { index, count, start, len } — start는 원본에서 시작 오프셋(초)이며
   첫 구간은 0초, 마지막 구간은 끝에서 len만큼 앞, 중간 구간은 균등 간격입니다. */
export function buildHighlightSegments(dur, requestedCount) {
  const total = Number(dur) || 0;
  if (total < HIGHLIGHT_MIN_DUR) return null;
  const n = highlightSegmentCount(total, requestedCount);
  const share = total / n;
  const clipLen = Math.min(share, 12);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const segs = [];
  for (let i = 0; i < n; i++) {
    let start;
    if (i === 0) start = 0;
    else if (i === n - 1) start = total - clipLen;
    else start = ((total - clipLen) * i) / (n - 1);
    start = Math.max(0, Math.min(total - 1, start));
    const len = Math.max(1, Math.min(clipLen, total - start));
    segs.push({ index: i, count: n, start: r3(start), len: r3(len) });
  }
  return segs;
}

export const FONT_STACK = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';

export function resolveBg(bg) {
  if (typeof bg === "string" && bg.startsWith("s:")) {
    const i = parseInt(bg.slice(2), 10) || 0;
    return SOLIDS[i % SOLIDS.length];
  }
  const i = Number.isFinite(bg) ? bg : 0;
  return PALETTES[((i % PALETTES.length) + PALETTES.length) % PALETTES.length];
}

/* 동영상 장면에서 실제로 쓰는 구간(초). videoStart~videoLen으로 잘라 씁니다.
   len이 0이면 시작 초부터 끝까지입니다. */
export function videoWindow(scene) {
  const total = Number(scene && scene.videoDur) || 0;
  const start = Math.max(0, Math.min(Number(scene && scene.videoStart) || 0, Math.max(0, total - 0.2)));
  const avail = Math.max(0, total - start);
  const wanted = Number(scene && scene.videoLen) || 0;
  const len = wanted > 0 ? Math.min(wanted, avail || wanted) : avail;
  return { start, len, total };
}

/* 🎙️ 내 목소리 살리기 모드(aiVoiceOff): AI 성우 대본을 끈 것으로 취급합니다.
   → 자막·나레이션 길이를 무시하고 동영상은 원본 클립 끝까지(하이라이트 구간 전체) 재생합니다. */
function aiVoiceOff(scene) {
  return !!(scene && scene.aiVoiceOff);
}

/* 동영상 장면이 클립 끝까지 재생되어야 하는 경우:
   - 대본(나레이션)이 비어 있는 '원본 소리 전용' 동영상 장면 → 원본 클립 길이를 그대로 씁니다.
   - 세부 편집에서 scene.holdFullClip = true 를 준 경우 → 나레이션이 있어도 원본 끝까지 보여 줄 수 있습니다.
   - 🎙️ 내 목소리 살리기 모드(aiVoiceOff) → AI 성우를 끄므로 원본 클립 길이 그대로 재생합니다.
   대본이 있는 동영상 장면은 기본적으로 나레이션 길이에 맞춰 잘라(컷) 다음 장면으로 넘어갑니다.
   (클립이 나레이션보다 짧으면 장면이 끝날 때까지 클립이 반복됩니다.) */
function videoPlaysFullClip(scene) {
  if (!scene || scene.kind !== "video") return false;
  if (scene.holdFullClip || aiVoiceOff(scene)) return true;
  return !String(scene.narration || "").trim();
}

export function sceneDuration(scene) {
  let base;
  if (!aiVoiceOff(scene) && scene.audioDur && scene.audioDur > 0.2) base = Math.max(1.6, scene.audioDur + 0.62);
  else base = Math.max(1.5, Number(scene.holdDur) || 3.0);
  // 대본 없는 원본 소리 전용(또는 holdFullClip) 동영상 장면: 클립(잘라 쓴 구간)이 음성/기본 길이보다 길면 그 구간 끝까지 재생합니다.
  // 대본이 있는 동영상 장면은 나레이션 길이(base)로 컷하여 중간 무음 구간이 생기지 않게 합니다.
  if (videoPlaysFullClip(scene)) {
    const { len } = videoWindow(scene);
    if (len > 0.2) base = Math.max(base, len);
  }
  return base;
}

export const LEAD_IN = 0.35;
export const TAIL = 0.5;

/* 성우 음성이 아직 준비되지 않은 장면의 길이를 대본 글자 수로 어림잡습니다(한국어 기준 약 5.6자/초).
   목소리가 이미 준비된 장면은 실제 audioDur를 그대로 씁니다.
   화면(미리보기·요약·2번·3번 버튼 문구)에 보이는 "영상 길이"는 모두 이 함수 하나만 참조합니다. */
export const NARR_CHARS_PER_SEC = 5.6;

export function estimatedSceneDuration(scene) {
  let base;
  if (!aiVoiceOff(scene) && scene.audioDur && scene.audioDur > 0.2) {
    base = Math.max(1.6, scene.audioDur + 0.62);
  } else {
    const narr = aiVoiceOff(scene) ? "" : String(scene.narration || "").trim();
    base = narr
      ? Math.max(1.6, narr.length / NARR_CHARS_PER_SEC + 0.62)
      : Math.max(1.5, Number(scene.holdDur) || 3.0);
  }
  if (videoPlaysFullClip(scene)) {
    const { len } = videoWindow(scene);
    if (len > 0.2) base = Math.max(base, len);
  }
  return base;
}

/* 화면 표시용 단일 영상 길이 계산 함수 (장면 0개면 0).
   opts.endCard=true 면 마지막에 QR 엔딩 카드(2.5초)가 붙습니다. */
export function totalDuration(scenes, opts = {}) {
  if (!scenes || !scenes.length) return 0;
  let total = LEAD_IN + TAIL;
  for (const s of scenes) total += estimatedSceneDuration(s);
  if (opts.endCard) total += END_CARD_DUR;
  return total;
}

export function computeTimeline(scenes, opts = {}) {
  const durs = scenes.map(sceneDuration);
  const starts = [];
  let acc = LEAD_IN;
  for (let i = 0; i < scenes.length; i++) { starts.push(acc); acc += durs[i]; }
  const endDur = opts.endCard ? END_CARD_DUR : 0;
  const endStart = acc;
  return { durs, starts, total: acc + endDur + TAIL, leadIn: LEAD_IN, endStart, endDur };
}

/* ---------------- 글자 도우미 ---------------- */
function font(weight, size) {
  return `${weight} ${size}px ${FONT_STACK}`;
}

function wrapLines(ctx, text, maxWidth) {
  const src = String(text || "").replace(/\r/g, "");
  const paragraphs = src.split("\n");
  const lines = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(""); continue; }
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width <= maxWidth || !line) {
        line = test;
      } else {
        lines.push(line);
        line = w;
      }
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : [""];
}

function fitBlock(ctx, text, { maxWidth, maxLines, size, minSize, weight = 800, lineHeight = 1.18 }) {
  let s = size;
  while (s > minSize) {
    ctx.font = font(weight, s);
    const lines = wrapLines(ctx, text, maxWidth);
    if (lines.length <= maxLines) {
      return { lines, size: s, lineHeight: s * lineHeight, total: lines.length * s * lineHeight };
    }
    s -= Math.max(1, Math.round(size * 0.045));
  }
  ctx.font = font(weight, s);
  let lines = wrapLines(ctx, text, maxWidth);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(last + "…").width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = last + "…";
  }
  return { lines, size: s, lineHeight: s * lineHeight, total: lines.length * s * lineHeight };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function spacedText(ctx, text, x, y, spacing, align = "left") {
  const chars = String(text).split("");
  let width = 0;
  for (const c of chars) width += ctx.measureText(c).width + spacing;
  width -= spacing;
  let cx = align === "center" ? x - width / 2 : x;
  for (const c of chars) {
    ctx.fillText(c, cx, y);
    cx += ctx.measureText(c).width + spacing;
  }
  return width;
}

/* ---------------- 자막(대본) 청크 ---------------- */
export function chunkNarration(text) {
  const src = String(text || "").replace(/\s+/g, " ").trim();
  if (!src) return [];
  const sentences = src.split(/(?<=[.?!。？！])\s*/).map((s) => s.trim()).filter(Boolean);
  const chunks = [];
  const MAXC = 38;
  for (const s of sentences) {
    if (s.length <= MAXC) { chunks.push(s); continue; }
    // 긴 문장은 쉼표/어절 기준으로 나눔
    const bits = s.split(/(?<=[,、，])\s*/);
    let buf = "";
    for (const b of bits) {
      if ((buf + " " + b).trim().length > MAXC && buf) { chunks.push(buf.trim()); buf = b; }
      else buf = (buf + " " + b).trim();
    }
    if (buf.trim()) chunks.push(buf.trim());
  }
  const totalChars = chunks.reduce((n, c) => n + c.length, 0) || 1;
  let acc = 0;
  return chunks.map((c) => {
    const from = acc / totalChars;
    acc += c.length;
    return { text: c, from, to: acc / totalChars };
  });
}

function activeChunk(chunks, p) {
  if (!chunks.length) return null;
  for (const c of chunks) if (p >= c.from && p <= c.to) return c;
  return p > 0.99 ? chunks[chunks.length - 1] : chunks[0];
}

/* ---------------- 배경 (캐시) ---------------- */
const bgCache = new Map();
const BG_CACHE_MAX = 14;

function bgKey(W, H, scene) {
  return [W, H, scene.id || "", scene.kind, String(scene.bg), scene.imageSrc ? scene.imageSrc.length + ":" + (scene.img ? scene.img.naturalWidth : 0) : ""].join("|");
}

function getStaticBg(W, H, scene, p, light) {
  const key = bgKey(W, H, scene);
  const hit = bgCache.get(key);
  if (hit) return hit;
  // 절반 해상도로 한 번만 그려 두고, 매 프레임은 확대해서 붙입니다 (훨씬 빠름)
  const scale = 0.5;
  const c = document.createElement("canvas");
  c.width = Math.max(2, Math.round(W * scale));
  c.height = Math.max(2, Math.round(H * scale));
  const cx = c.getContext("2d");
  drawCardBg(cx, c.width, c.height, p, 0, light);
  if (bgCache.size > BG_CACHE_MAX) {
    const first = bgCache.keys().next().value;
    bgCache.delete(first);
  }
  bgCache.set(key, c);
  return c;
}

function drawCardBg(ctx, W, H, p, localT, light) {
  const g = ctx.createLinearGradient(0, 0, W * 0.75, H);
  g.addColorStop(0, p.from);
  g.addColorStop(1, p.to);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 움직이는 발광
  const cx1 = W * (0.82 + Math.sin(localT * 0.42) * 0.04);
  const cy1 = H * (0.16 + Math.cos(localT * 0.35) * 0.03);
  const rg1 = ctx.createRadialGradient(cx1, cy1, 0, cx1, cy1, W * 0.75);
  rg1.addColorStop(0, hexA(p.glow, light ? 0.45 : 0.38));
  rg1.addColorStop(1, hexA(p.glow, 0));
  ctx.fillStyle = rg1;
  ctx.fillRect(0, 0, W, H);

  const cx2 = W * (0.12 + Math.cos(localT * 0.3) * 0.05);
  const cy2 = H * (0.88 + Math.sin(localT * 0.4) * 0.03);
  const rg2 = ctx.createRadialGradient(cx2, cy2, 0, cx2, cy2, W * 0.7);
  rg2.addColorStop(0, hexA(p.glow2, light ? 0.32 : 0.26));
  rg2.addColorStop(1, hexA(p.glow2, 0));
  ctx.fillStyle = rg2;
  ctx.fillRect(0, 0, W, H);

  // 얇은 대각선 결
  ctx.save();
  ctx.globalAlpha = light ? 0.06 : 0.05;
  ctx.strokeStyle = light ? "#1a2035" : "#ffffff";
  ctx.lineWidth = Math.max(1, W * 0.0016);
  const gap = W * 0.22;
  const shift = (localT * W * 0.012) % gap;
  for (let x = -H + shift; x < W + H; x += gap) {
    ctx.beginPath();
    ctx.moveTo(x, H);
    ctx.lineTo(x + H, 0);
    ctx.stroke();
  }
  ctx.restore();

  // 비네트
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.78);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, light ? "rgba(20,24,40,0.16)" : "rgba(0,0,0,0.38)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

function drawImageBg(ctx, W, H, img) {
  if (!img || !img.naturalWidth) return false;
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const dx = (W - dw) / 2;
  const dy = (H - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
  return true;
}

/* 부드러운 줌·팬(Ken Burns) — 캔버스 scale/translate 보간만 써서 가볍습니다.
   장면마다 방향을 바꿔(줌인·줌아웃·좌우팬·대각팬) 정적인 느낌을 없앱니다. */
function kenBurnsMotion(idx, sceneProgress) {
  const p = Math.min(1, Math.max(0, sceneProgress));
  const e = p * p * (3 - 2 * p);        // ease-in-out
  const v = ((idx % 4) + 4) % 4;
  if (v === 0) return { scale: 1.03 + 0.08 * e, tx: -0.012 + 0.024 * e, ty: 0 };
  if (v === 1) return { scale: 1.11 - 0.08 * e, tx: 0.012 - 0.024 * e, ty: 0 };
  if (v === 2) return { scale: 1.05 + 0.04 * e, tx: 0, ty: -0.014 + 0.028 * e };
  return { scale: 1.10 - 0.06 * e, tx: 0.010 - 0.020 * e, ty: 0.008 - 0.016 * e };
}

function drawVideoBg(ctx, W, H, video, fit) {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return false;
  const vw = video.videoWidth, vh = video.videoHeight;
  const cover = fit !== "contain";
  const scale = cover ? Math.max(W / vw, H / vh) : Math.min(W / vw, H / vh);
  const dw = vw * scale, dh = vh * scale;
  const dx = (W - dw) / 2;
  const dy = (H - dh) / 2;
  ctx.drawImage(video, dx, dy, dw, dh);
  return true;
}

/* ---------------- 전체 보기(contain) + 블러 배경 ---------------- */
/* 사진·영상을 자르지 않고 박스 안에 전부 보여 주고, 남는 여백은 같은 사진/영상을
   화면 가득(cover) 채우도록 축소해 둔 저해상도 캔버스를 확대해서 자연스러운 블러 배경으로 채웁니다. */
const mediaBlur = new Map();
const MEDIA_BLUR_MAX = 12;

function getBlurCanvas(key, w, h) {
  let c = mediaBlur.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = w; c.height = h;
    if (mediaBlur.size > MEDIA_BLUR_MAX) mediaBlur.delete(mediaBlur.keys().next().value);
    mediaBlur.set(key, c);
  } else if (c.width !== w || c.height !== h) {
    c.width = w; c.height = h;
    c.__painted = false;
  }
  return c;
}

function paintBlurCover(canvas, src, sw, sh) {
  const bw = canvas.width, bh = canvas.height;
  const cx = canvas.getContext("2d");
  cx.clearRect(0, 0, bw, bh);
  const sc = Math.max(bw / sw, bh / sh);
  const dw = sw * sc, dh = sh * sc;
  cx.imageSmoothingEnabled = true;
  cx.imageSmoothingQuality = "high";
  try { cx.filter = "blur(2px)"; } catch (_) { /* filter 미지원 브라우저는 저해상도 확대만으로 블러 효과 */ }
  cx.drawImage(src, (bw - dw) / 2, (bh - dh) / 2, dw, dh);
  try { cx.filter = "none"; } catch (_) {}
}

function drawBlurFill(ctx, W, H, small) {
  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  try { ctx.imageSmoothingQuality = "high"; } catch (_) {}
  ctx.drawImage(small, 0, 0, W, H);
  ctx.imageSmoothingEnabled = prev;
  // 여백이 너무 밝지 않게 어두운 틴트
  ctx.fillStyle = "rgba(4,7,14,0.62)";
  ctx.fillRect(0, 0, W, H);
}

function containRect(box, sw, sh) {
  const s = Math.min(box.w / sw, box.h / sh);
  const dw = sw * s, dh = sh * s;
  return { x: box.x + (box.w - dw) / 2, y: box.y + (box.h - dh) / 2, w: dw, h: dh };
}

/* ---------------- QR 코드 그리기 ---------------- */
function drawQrModules(ctx, qrInfo, x, y, cell, pad, color) {
  const n = qrInfo.size;
  const ox = x + pad * cell, oy = y + pad * cell;
  ctx.fillStyle = color;
  for (let r = 0; r < n; r++) {
    const row = r * n;
    let c = 0;
    while (c < n) {
      if (qrInfo.data[row + c]) {
        let c2 = c;
        while (c2 < n && qrInfo.data[row + c2]) c2++;
        // 가로로 이어진 검은 모듈은 한 번에 그리기(빠르고, 모듈 사이 틈도 없음)
        ctx.fillRect(ox + c * cell, oy + r * cell, (c2 - c) * cell + 0.5, cell + 0.5);
        c = c2;
      } else c++;
    }
  }
}

function qrPixelSize(qrInfo, target) {
  const total = qrInfo.size + 4; // 좌우 2모듈씩 흰 여백(quiet zone)
  const cell = Math.max(2, Math.floor(target / total));
  return { cell, px: cell * total };
}

/* 영상 본편 중 우상단의 작은 반투명 QR 배지 */
function drawQrBadge(ctx, W, H, qrInfo, base, topY) {
  const site = qrInfo.site;
  const margin = base * 0.045;
  const qpad = base * 0.016;
  const gap = base * 0.018;
  const nameSize = Math.round(base * 0.032);
  const scanSize = Math.round(base * 0.020);
  const { cell, px: qrPx } = qrPixelSize(qrInfo, base * 0.175);

  ctx.save();
  ctx.font = font(800, nameSize);
  const nameW = ctx.measureText(site.name).width;
  ctx.font = font(600, scanSize);
  const scanW = ctx.measureText("Scan to Download").width;
  const textW = Math.max(nameW, scanW);
  const badgeH = qrPx + qpad * 2;
  const badgeW = qpad + qrPx + gap + textW + qpad + base * 0.016;
  const x = W - margin - badgeW;
  const y = topY != null ? topY : base * 0.050;

  ctx.fillStyle = "rgba(8,11,22,0.74)";
  roundRect(ctx, x, y, badgeW, badgeH, base * 0.022);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = Math.max(1.5, base * 0.0022);
  roundRect(ctx, x, y, badgeW, badgeH, base * 0.022);
  ctx.stroke();

  // 흰 QR 판
  const qx = x + qpad, qy = y + qpad;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, qx, qy, qrPx, qrPx, base * 0.012);
  ctx.fill();
  ctx.save();
  roundRect(ctx, qx, qy, qrPx, qrPx, base * 0.012);
  ctx.clip();
  drawQrModules(ctx, qrInfo, qx, qy, cell, 2, "#0b0f1a");
  ctx.restore();

  // 사이트명 + Scan to Download
  const tx = qx + qrPx + gap;
  const midY = qy + qrPx / 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = font(800, nameSize);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(site.name, tx, midY - scanSize * 0.25);
  ctx.font = font(700, scanSize);
  ctx.fillStyle = "#ffd166";
  ctx.fillText("Scan to Download", tx, midY + scanSize * 1.2);
  ctx.restore();
}

/* 마지막 엔딩 카드: 큰 QR + "지금 바로 다운로드하세요! / Scan to Download" */
function drawEndCard(ctx, W, H, qrInfo, tl, t) {
  const base = Math.min(W, H);
  const isVertical = H > W;
  const site = qrInfo.site;
  const progress = Math.min(1, Math.max(0, t / Math.max(0.01, tl.total)));

  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.globalAlpha = 1;

  // 배경 그라데이션 + 발광
  const g = ctx.createLinearGradient(0, 0, W * 0.65, H);
  g.addColorStop(0, "#15143f");
  g.addColorStop(0.55, "#1d1657");
  g.addColorStop(1, "#0a0f26");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const rg1 = ctx.createRadialGradient(W * 0.82, H * 0.16, 0, W * 0.82, H * 0.16, W * 0.8);
  rg1.addColorStop(0, "rgba(124,92,255,0.55)");
  rg1.addColorStop(1, "rgba(124,92,255,0)");
  ctx.fillStyle = rg1;
  ctx.fillRect(0, 0, W, H);
  const rg2 = ctx.createRadialGradient(W * 0.14, H * 0.86, 0, W * 0.14, H * 0.86, W * 0.75);
  rg2.addColorStop(0, "rgba(34,211,238,0.32)");
  rg2.addColorStop(1, "rgba(34,211,238,0)");
  ctx.fillStyle = rg2;
  ctx.fillRect(0, 0, W, H);

  const cx = W / 2;
  const qrTarget = base * (isVertical ? 0.44 : 0.33);
  const { cell, px: qrPx } = qrPixelSize(qrInfo, qrTarget);
  const qcardPad = Math.max(6, Math.round(qrPx * 0.036));
  const qcardW = qrPx + qcardPad * 2;
  const nameSize = Math.round(base * (isVertical ? 0.088 : 0.068));
  const ctaSize = Math.round(base * (isVertical ? 0.052 : 0.044));
  const enSize = Math.round(base * (isVertical ? 0.034 : 0.030));
  const urlSize = Math.round(base * 0.019);
  const gap1 = base * (isVertical ? 0.045 : 0.030);
  const gap2 = base * (isVertical ? 0.020 : 0.014);
  const gap3 = base * (isVertical ? 0.014 : 0.010);
  const urlGap = base * 0.035;

  const contentH = qcardW + gap1 + nameSize + gap2 + ctaSize * 1.15 + gap3 + enSize * 1.1 + urlGap + urlSize * 1.2;
  const topY = Math.max(base * 0.085, (H - contentH) / 2);

  // 흰 QR 카드 (그림자)
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = base * 0.05;
  ctx.shadowOffsetY = base * 0.018;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, cx - qcardW / 2, topY, qcardW, qcardW, base * 0.04);
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, cx - qcardW / 2, topY, qcardW, qcardW, base * 0.04);
  ctx.clip();
  drawQrModules(ctx, qrInfo, cx - qrPx / 2, topY + qcardPad, cell, 2, "#0b0f1a");
  ctx.restore();

  let y = topY + qcardW + gap1 + nameSize * 0.86;
  ctx.textAlign = "center";
  ctx.font = font(900, nameSize);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(site.name, cx, y);
  y += gap2 + ctaSize * 0.95;
  ctx.font = font(800, ctaSize);
  ctx.fillStyle = "#ffd166";
  ctx.fillText("지금 바로 다운로드하세요!", cx, y);
  y += gap3 + enSize * 1.0;
  ctx.font = font(700, enSize);
  ctx.fillStyle = "rgba(255,255,255,0.88)";
  ctx.fillText("Scan to Download", cx, y);
  y += urlGap + urlSize * 1.0;
  ctx.font = font(500, urlSize);
  ctx.fillStyle = "rgba(255,255,255,0.58)";
  const urlTxt = site.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  ctx.fillText(urlTxt, cx, y);

  // 상단 진행 프로그레스 바
  const barH = Math.max(6, base * 0.008);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(0, 0, W, barH);
  const bg2 = ctx.createLinearGradient(0, 0, W, 0);
  bg2.addColorStop(0, "#ffd166");
  bg2.addColorStop(1, "#ffffff");
  ctx.fillStyle = bg2;
  const pw = Math.max(barH, W * progress);
  roundRect(ctx, 0, 0, pw, barH, barH / 2);
  ctx.fill();
  ctx.restore();
}

function hexA(hex, a) {
  const h = String(hex || "#000000").replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full.slice(0, 6), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

/* ---------------- 장면 전환용 오프스크린 ---------------- */
const xfBuf = { c: null, ctx: null };
function getXfBuffer(w, h) {
  if (!xfBuf.c) {
    xfBuf.c = document.createElement("canvas");
    xfBuf.ctx = xfBuf.c.getContext("2d", { alpha: false });
  }
  if (xfBuf.c.width !== w || xfBuf.c.height !== h) {
    xfBuf.c.width = w;
    xfBuf.c.height = h;
  }
  return xfBuf;
}

/* ---------------- 방송국형 LIVE 배지 · 사이트 주소 배지 · 챕터 태그 ---------------- */
const BRAND_LIVE_TAGS = {
  배틀링고: "BATTLELINGO", 말문클릭: "MALMUNCLICK", 코리언클릭: "KOREANCLICK",
  영고: "SPEAK YOUNG GO", 플레이온: "PLAYON", "영상 스튜디오": "VIDEO STUDIO",
};
/* 브랜드별로 정식으로 인정하는 태그(띄어쓰기 버전 포함) — AI가 "BATTLE"·"BATLINGGO"처럼
   줄이거나 잘못 쓴 태그는 정식 태그로 되돌리고, 프리셋의 의도된 태그(KOREAN CLICK 등)는 살립니다. */
const BRAND_TAG_ALIASES = {
  배틀링고: ["BATTLELINGO"], 말문클릭: ["MALMUNCLICK", "KOREANCLICK"], 코리언클릭: ["KOREANCLICK"],
  영고: ["SPEAKYOUNGGO"], 플레이온: ["PLAYON"], "영상 스튜디오": ["VIDEOSTUDIO"],
};
const BRAND_SITE_IDS = {
  배틀링고: "battlelingo", 말문클릭: "koreanclick", 코리언클릭: "koreanclick",
  영고: "younggo", 플레이온: "playon",
};
const TAG_SITE_HINTS = [
  [/BATTLE\s*LINGO/i, "battlelingo"], [/MALMUN|KOREAN\s*CLICK/i, "koreanclick"],
  [/YOUNG\s*GO/i, "younggo"], [/PLAY\s*ON/i, "playon"],
];
const DEFAULT_SITE_URL = "henry88587113-tech.github.io/video-studio/";

export function liveBrandLabel(opts) {
  const tag = String(opts.brandTag || "").trim().toUpperCase();
  const bn = String(opts.brandName || "").trim();
  const known = BRAND_LIVE_TAGS[bn];
  // AI가 브랜드 태그를 "BATTLE"처럼 줄이거나 "BATLINGGO"처럼 잘못 쓴 경우 브랜드명에 맞는 정식 태그로 되돌립니다.
  if (known) {
    const norm = tag.replace(/[^A-Z0-9]/g, "");
    const aliases = BRAND_TAG_ALIASES[bn] || [known.replace(/[^A-Z0-9]/g, "")];
    if (norm && aliases.includes(norm)) return tag;
    return known;
  }
  if (tag) return tag;
  if (bn) return bn.toUpperCase();
  const site = QR_SITES[opts.qr];
  if (site) return String(site.en || site.id).toUpperCase();
  return "VIDEO STUDIO";
}

function siteBadgeLabel(opts) {
  const site = QR_SITES[opts.qr];
  if (site) return site.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const bn = String(opts.brandName || "").trim();
  const id = BRAND_SITE_IDS[bn];
  if (id && QR_SITES[id]) return QR_SITES[id].url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const tag = String(opts.brandTag || "");
  for (const [re, key] of TAG_SITE_HINTS) {
    if (re.test(tag) && QR_SITES[key]) return QR_SITES[key].url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  }
  return DEFAULT_SITE_URL.replace(/\/$/, "");
}

/* 렌더 결과물과 미리보기가 같은 레이아웃 숫자를 쓰도록 한 곳으로 모읍니다. */
function broadcastLayout(base) {
  const barH = Math.max(6, base * 0.008);
  const rowY = Math.max(barH + base * 0.020, base * 0.038);
  const pillH = Math.round(base * 0.052);
  const chapY = rowY + pillH + base * 0.014;
  const chapH = Math.round(base * 0.044);
  const top = chapY + chapH + base * 0.022;     // 본문·미디어가 시작할 수 있는 안전선
  const qrY = rowY + pillH + base * 0.016;
  return { barH, rowY, pillH, chapY, chapH, top, qrY };
}

function isLightHex(hex) {
  const h = String(hex || "").replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0").slice(0, 6);
  const n = parseInt(full, 16) || 0;
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
}

function drawGlass(ctx, x, y, w, h, r, fill = "rgba(8,11,22,0.66)") {
  ctx.save();
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.24)";
  ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.03);
  roundRect(ctx, x, y, w, h, r);
  ctx.stroke();
  ctx.restore();
}

/* 상단 좌측 ● LIVE | BRAND  +  우측 사이트 주소 배지  +  장면별 챕터 태그(01, 02…) */
function drawBroadcastChrome(ctx, W, H, base, opts, p, sceneIdx, t) {
  const L = broadcastLayout(base);
  const pad = Math.round(base * 0.072);
  const brand = liveBrandLabel(opts);
  const siteTxt = siteBadgeLabel(opts);
  const pillH = L.pillH;
  const liveFont = Math.round(base * 0.027);
  const siteFont = Math.round(base * 0.021);
  const padX = Math.round(base * 0.020);
  const dotR = Math.max(2.5, base * 0.0095);
  const innerGap = Math.round(base * 0.011);

  // 1) 좌측 LIVE | BRAND 배지
  ctx.save();
  ctx.font = font(900, liveFont);
  const liveTxtW = ctx.measureText("LIVE").width;
  ctx.font = font(800, liveFont);
  const brandW = ctx.measureText(brand).width;
  const dividerW = Math.max(2, base * 0.0022);
  const liveW = padX + dotR * 2 + innerGap + liveTxtW + innerGap * 1.4 + dividerW + innerGap * 1.4 + brandW + padX;
  drawGlass(ctx, pad, L.rowY, liveW, pillH, pillH * 0.30, "rgba(8,11,22,0.72)");

  // 빨간 LIVE 점멸 점 (파형에 맞춰 은은하게 깜빡임)
  const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 5.2));
  const cy = L.rowY + pillH / 2;
  const dx = pad + padX + dotR;
  const rg = ctx.createRadialGradient(dx, cy, 0, dx, cy, dotR * 2.6);
  rg.addColorStop(0, `rgba(255,45,85,${0.55 * pulse})`);
  rg.addColorStop(1, "rgba(255,45,85,0)");
  ctx.fillStyle = rg;
  ctx.beginPath(); ctx.arc(dx, cy, dotR * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.arc(dx, cy, dotR, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255,45,85,${0.72 + 0.28 * pulse})`;
  ctx.fill();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let tx = pad + padX + dotR * 2 + innerGap;
  ctx.font = font(900, liveFont);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("LIVE", tx, cy + liveFont * 0.04);
  tx += liveTxtW + innerGap * 1.4;
  ctx.fillStyle = "rgba(255,255,255,0.34)";
  ctx.fillRect(tx, cy - pillH * 0.24, dividerW, pillH * 0.48);
  tx += dividerW + innerGap * 1.4;
  ctx.font = font(800, liveFont);
  ctx.fillStyle = p.accent && isLightHex(p.accent) ? p.accent : "#ffd166";
  ctx.fillText(brand, tx, cy + liveFont * 0.04);

  // 2) 우측 사이트 주소 배지 — LIVE 배지와 겹치면 글자를 줄이거나 줄임표로 자릅니다.
  let sFont = siteFont;
  let sTxt = siteTxt;
  const maxSiteW = W - pad * 2 - liveW - base * 0.018;
  ctx.font = font(700, sFont);
  let sW = ctx.measureText(sTxt).width;
  const minFont = Math.round(siteFont * 0.74);
  while (sW + padX * 1.5 > maxSiteW && sFont > minFont) {
    sFont -= 1;
    ctx.font = font(700, sFont);
    sW = ctx.measureText(sTxt).width;
  }
  while (sW + padX * 1.5 > maxSiteW && sTxt.length > 8) {
    sTxt = sTxt.slice(0, -2);
    ctx.font = font(700, sFont);
    sW = ctx.measureText(sTxt + "…").width;
  }
  const showSite = maxSiteW > base * 0.12;
  if (showSite) {
    const sitePillH = Math.round(pillH * 0.86);
    const sitePillY = L.rowY + (pillH - sitePillH) / 2;
    const sitePillW = sW + padX * 1.5;
    const sx = W - pad - sitePillW;
    drawGlass(ctx, sx, sitePillY, sitePillW, sitePillH, sitePillH * 0.32, "rgba(8,11,22,0.60)");
    ctx.font = font(700, sFont);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.fillText(sTxt, sx + padX * 0.75, sitePillY + sitePillH / 2 + sFont * 0.04);
  }
  ctx.restore();

  // 3) 장면별 챕터 태그 (01, 02, …)
  ctx.save();
  const chapFont = Math.round(base * 0.026);
  const chapTxt = String((sceneIdx || 0) + 1).padStart(2, "0");
  ctx.font = font(900, chapFont);
  const cw = ctx.measureText(chapTxt).width;
  const cpadX = Math.round(base * 0.016);
  const chipW = cw + cpadX * 2;
  const accent = p.accent || "#FFD166";
  drawGlass(ctx, pad, L.chapY, chipW, L.chapH, L.chapH * 0.30, accent);
  ctx.fillStyle = isLightHex(accent) ? "#10131c" : "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = font(900, chapFont);
  ctx.fillText(chapTxt, pad + chipW / 2, L.chapY + L.chapH / 2 + chapFont * 0.04);
  ctx.restore();
}

/* ---------------- 메인 프레임 ---------------- */
export function drawFrame(ctx, W, H, scenes, t, tl, opts = {}) {
  if (!scenes.length) {
    // 장면이 없을 때는 배경만 깔아 둡니다. 안내 문구는 HTML 오버레이(#stage-empty) 하나만 보여 줍니다.
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0d1019";
    ctx.fillRect(0, 0, W, H);
    return;
  }

  let idx = 0;
  for (let i = 0; i < scenes.length; i++) {
    if (t >= tl.starts[i]) idx = i;
  }
  const scene = scenes[idx];
  const localT = Math.max(0, t - tl.starts[idx]);
  const dur = tl.durs[idx];

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const qrInfo = opts.qr ? getQrInfo(opts.qr) : null;
  const hasEnd = !!(qrInfo && tl.endDur > 0);
  const baseForChrome = Math.min(W, H);
  const bl = opts.liveBadge !== false ? broadcastLayout(baseForChrome) : null;
  const qrTop = bl ? bl.qrY : undefined;

  // 마지막 QR 엔딩 카드 (2.5초) — 이전 장면 마지막 프레임에서 부드럽게 이어집니다.
  if (hasEnd && t >= tl.endStart) {
    const eT = t - tl.endStart;
    const blend = Math.min(1, Math.max(0, eT / 0.28));
    if (blend < 1) {
      const li = scenes.length - 1;
      drawScene(ctx, W, H, scenes[li], tl.durs[li], tl.durs[li], tl, { ...opts, _noXf: true }, li, tl.endStart);
      if (qrInfo) drawQrBadge(ctx, W, H, qrInfo, baseForChrome, qrTop);
      const w2 = Math.max(2, Math.round(W / 2));
      const h2 = Math.max(2, Math.round(H / 2));
      const off = getXfBuffer(w2, h2);
      drawEndCard(off.ctx, w2, h2, qrInfo, tl, t);
      ctx.save();
      ctx.globalAlpha = blend < 0.5 ? 2 * blend * blend : 1 - Math.pow(-2 * blend + 2, 2) / 2;
      ctx.drawImage(off.c, 0, 0, W, H);
      ctx.restore();
    } else {
      drawEndCard(ctx, W, H, qrInfo, tl, t);
    }
    ctx.restore();
    return;
  }

  // 장면 전환: fade(디졸브) · slide(오른쪽에서 미끄러지기) · zoom(살짝 줌인되며 나타나기) · cut(바로 컷)
  const trans = opts.transition || "fade";
  const xf = Math.min(trans === "slide" ? 0.5 : 0.45, dur * 0.3);
  const blending = idx > 0 && !opts._noXf && trans !== "cut" && localT < xf;
  if (blending) {
    const p = Math.min(1, Math.max(0, localT / xf));
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const w2 = Math.max(2, Math.round(W / 2));
    const h2 = Math.max(2, Math.round(H / 2));
    const off = getXfBuffer(w2, h2);
    const prev = scenes[idx - 1];
    const prevDur = tl.durs[idx - 1];
    drawScene(off.ctx, w2, h2, scene, localT, dur, tl, { ...opts, _noXf: true }, idx, t);
    if (trans === "slide") {
      // 이전 장면은 왼쪽으로 살짝 밀리고, 새 장면이 오른쪽에서 미끄러져 들어옵니다.
      ctx.save();
      ctx.translate(-W * 0.16 * eased, 0);
      drawScene(ctx, W, H, prev, prevDur, prevDur, tl, { ...opts, _noXf: true }, idx - 1, tl.starts[idx - 1] + prevDur);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${0.3 * (1 - eased)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = W * 0.03;
      ctx.drawImage(off.c, W * (1 - eased), 0, W, H);
      ctx.restore();
    } else if (trans === "zoom") {
      drawScene(ctx, W, H, prev, prevDur, prevDur, tl, { ...opts, _noXf: true }, idx - 1, tl.starts[idx - 1] + prevDur);
      const s = 1.14 - 0.14 * eased;
      const dw = W * s, dh = H * s;
      ctx.save();
      ctx.globalAlpha = eased;
      ctx.drawImage(off.c, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    } else {
      // fade (디졸브): 이전 장면 위로 새 장면이 서서히 드러납니다.
      drawScene(ctx, W, H, prev, prevDur, prevDur, tl, { ...opts, _noXf: true }, idx - 1, tl.starts[idx - 1] + prevDur);
      ctx.save();
      ctx.globalAlpha = eased;
      ctx.drawImage(off.c, 0, 0, W, H);
      ctx.restore();
    }
  } else {
    drawScene(ctx, W, H, scene, localT, dur, tl, opts, idx, t);
  }

  // 본편 장면 위 우상단 QR 배지
  if (qrInfo) drawQrBadge(ctx, W, H, qrInfo, baseForChrome, qrTop);

  // 끝 검은 페이드 — 시작(0초) 페이드 인은 없앴습니다(0.0초 첫 프레임부터 100% 밝게: 썸네일 밝은 화면).
  // QR 엔딩 카드가 있으면 마지막 프레임까지 QR이 선명하게 보이도록 끝 페이드도 넣지 않습니다.
  if (!hasEnd) {
    const a = t > tl.total - 0.55 ? Math.min(1, (t - (tl.total - 0.55)) / 0.55) : 0;
    if (a > 0) {
      ctx.fillStyle = `rgba(0,0,0,${a})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.restore();
}

function drawScene(ctx, W, H, scene, localT, dur, tl, opts, idx, t) {
  const base = Math.min(W, H);
  const pad = Math.round(base * 0.072);
  const isVertical = H > W;
  const align = isVertical ? "center" : "left";
  const broadcast = opts.liveBadge !== false;
  const bl = broadcast ? broadcastLayout(base) : null;
  const motionOn = opts.kenBurns !== false && !opts._noMotion;
  const kb = kenBurnsMotion(idx, Math.min(1, Math.max(0, localT / Math.max(0.01, dur))));

  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const progress = Math.min(1, Math.max(0, t / tl.total));
  const p = resolveBg(scene.bg);
  const light = !!p.light;
  const fg = light ? "#141a2e" : "#ffffff";
  const fgDim = light ? "rgba(20,26,46,0.74)" : "rgba(255,255,255,0.84)";
  const isMedia = scene.kind === "image" || scene.kind === "video";

  const fitCover = scene.kind === "video" ? scene.videoFit === "cover" : scene.imageFit === "cover";

  /* ---------- 1) 글자 배치 먼저 계산 (사진·영상이 제목/자막에 가리지 않도록) ---------- */
  const textFg = isMedia ? "#ffffff" : fg;
  const textDim = isMedia ? "rgba(255,255,255,0.85)" : fgDim;

  const maxTextW = W - pad * 2;
  const anchorX = align === "center" ? W / 2 : pad;
  const captionChunks = chunkNarration(aiVoiceOff(scene) ? "" : scene.narration);
  const cap = activeChunk(captionChunks, Math.min(1, localT / Math.max(0.6, dur * 0.92)));

  // 자막 상자 크기 계산 (가로 16:9는 화면이 넓어 글씨가 작아 보이지 않도록 크기·패딩을 키웁니다)
  let capBox = null;
  if (cap) {
    const capSize = Math.round(base * (isVertical ? 0.037 : 0.052));
    ctx.font = font(700, capSize);
    const capLines = wrapLines(ctx, cap.text, maxTextW - base * (isVertical ? 0.05 : 0.04));
    const lh = capSize * (isVertical ? 1.35 : 1.3);
    const bx = isVertical ? pad * 0.55 : Math.round(pad * 0.72);
    const bw = W - bx * 2;
    const padY = base * (isVertical ? 0.05 : 0.072);
    const bh = capLines.length * lh + padY;
    capBox = { capSize, capLines, lh, bx, bw, bh, padY, y: H - pad * 0.85 - bh };
  }

  // 제목/부제 크기 준비
  const titleSize = Math.round(base * (isVertical ? 0.092 : 0.080));
  const subSize = Math.round(base * (isVertical ? 0.045 : 0.036));
  const titleBlock = scene.title
    ? fitBlock(ctx, scene.title, { maxWidth: maxTextW, maxLines: 3, size: titleSize, minSize: Math.round(titleSize * 0.55), weight: 900, lineHeight: 1.16 })
    : null;
  const subBlock = scene.subtitle
    ? fitBlock(ctx, scene.subtitle, { maxWidth: maxTextW, maxLines: 2, size: subSize, minSize: Math.round(subSize * 0.7), weight: 600, lineHeight: 1.32 })
    : null;

  const gapT = base * 0.036;
  const accentH = Math.max(4, base * 0.008);
  const accentW = base * 0.085;
  let blockH = accentH + gapT;
  if (titleBlock) blockH += titleBlock.total;
  if (subBlock) blockH += gapT + subBlock.total;

  // 세로 배치는 중앙 정렬, 사진·동영상은 하단 정렬
  let blockTop;
  if (isMedia) {
    const bottom = (capBox ? capBox.y : H - pad) - base * 0.035;
    blockTop = bottom - blockH;
  } else {
    const centerY = H * (isVertical ? 0.46 : 0.48);
    blockTop = centerY - blockH / 2;
  }
  blockTop = Math.max(bl ? bl.top : pad * 1.6, blockTop);

  /* ---------- 2) 배경 · 사진 · 동영상 ---------- */
  // 전체 보기(contain) 박스: 상단 여백 아래 ~ 제목/자막 블록 위
  let mediaBox = null;
  if (isMedia && !fitCover) {
    const boxTop = Math.round(Math.max(pad * 1.25, bl ? bl.top : base * 0.075));
    const boxBottom = Math.max(boxTop + base * 0.3, blockTop - base * 0.03);
    mediaBox = { x: 0, y: boxTop, w: W, h: boxBottom - boxTop };
  }

  let drewMedia = false;
  if (isMedia) {
    ctx.fillStyle = "#05070d";
    ctx.fillRect(0, 0, W, H);
    const v = scene.kind === "video" ? scene.videoEl : null;
    const vReady = !!(v && v.readyState >= 2 && v.videoWidth && v.videoHeight);
    const sw = scene.kind === "video" ? (vReady ? v.videoWidth : 0) : (scene.img && scene.img.naturalWidth ? scene.img.naturalWidth : 0);
    const sh = scene.kind === "video" ? (vReady ? v.videoHeight : 0) : (scene.img && scene.img.naturalHeight ? scene.img.naturalHeight : 0);
    if (sw && sh) {
      if (fitCover) {
        // 꽉 채우기 (cover): 화면을 가득 채우고 남는 부분은 잘림 + 은은한 줌·팬(Ken Burns)
        ctx.save();
        if (motionOn) {
          ctx.translate(W / 2 + kb.tx * W, H / 2 + kb.ty * H);
          ctx.scale(kb.scale, kb.scale);
          ctx.translate(-W / 2, -H / 2);
        }
        drewMedia = scene.kind === "video"
          ? drawVideoBg(ctx, W, H, v, "cover")
          : drawImageBg(ctx, W, H, scene.img);
        ctx.restore();
      } else {
        // 전체 보기 (contain): 자르지 않고 전부 보여 주고, 남는 여백은 같은 사진/영상을
        // 크게 확대·블러한 배경 + 어두운 틴트로 채웁니다. (미디어만 은은하게 줌·팬)
        const bw = Math.max(8, Math.round(W / 12));
        const bh = Math.max(8, Math.round(H / 12));
        const sig = scene.kind === "video" ? (scene.videoSrc || "").length : (scene.imageSrc || "").length;
        const key = `blur|${scene.id || ""}|${scene.kind}|${bw}x${bh}|${sw}x${sh}|${sig}`;
        const small = getBlurCanvas(key, bw, bh);
        const src = scene.kind === "video" ? v : scene.img;
        if (!small.__painted) {
          paintBlurCover(small, src, sw, sh);
          if (scene.kind !== "video") small.__painted = true;
        }
        drawBlurFill(ctx, W, H, small);
        const r = containRect(mediaBox, sw, sh);
        ctx.save();
        ctx.beginPath();
        ctx.rect(mediaBox.x, mediaBox.y, mediaBox.w, mediaBox.h);
        ctx.clip();
        if (motionOn) {
          const mcx = W / 2, mcy = mediaBox.y + mediaBox.h / 2;
          ctx.translate(mcx + kb.tx * W, mcy + kb.ty * H * 0.6);
          ctx.scale(kb.scale, kb.scale);
          ctx.translate(-mcx, -mcy);
        }
        ctx.drawImage(src, r.x, r.y, r.w, r.h);
        ctx.restore();
        drewMedia = true;
      }
    }
    if (!drewMedia) {
      mediaBox = null;
      const bg = getStaticBg(W, H, scene, p, light);
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;   // 반 해상도 배경 확대 (훨씬 빠름)
      ctx.drawImage(bg, 0, 0, W, H);
      ctx.imageSmoothingEnabled = prev;
    }
  } else {
    const bg = getStaticBg(W, H, scene, p, light);
    const prev = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bg, 0, 0, W, H);
    ctx.imageSmoothingEnabled = prev;
  }

  // 사진·동영상 위 스크림
  if (isMedia && drewMedia) {
    if (mediaBox) {
      // 전체 보기: 사진·영상은 가리지 않고 글자 영역(아래쪽)만 어둡게
      const scTop = Math.min(H * 0.86, mediaBox.y + mediaBox.h - base * 0.004);
      const sc = ctx.createLinearGradient(0, scTop, 0, H);
      sc.addColorStop(0, "rgba(0,0,0,0)");
      sc.addColorStop(0.4, "rgba(0,0,0,0.45)");
      sc.addColorStop(1, "rgba(0,0,0,0.82)");
      ctx.fillStyle = sc;
      ctx.fillRect(0, scTop, W, H - scTop);
    } else {
      // 꽉 채우기(cover): 기존 스크림
      const sc = ctx.createLinearGradient(0, H * 0.18, 0, H);
      sc.addColorStop(0, "rgba(0,0,0,0)");
      sc.addColorStop(0.42, "rgba(0,0,0,0.30)");
      sc.addColorStop(0.68, "rgba(0,0,0,0.66)");
      sc.addColorStop(1, "rgba(0,0,0,0.94)");
      ctx.fillStyle = sc;
      ctx.fillRect(0, H * 0.18, W, H * 0.82);

      const top = ctx.createLinearGradient(0, 0, 0, H * 0.22);
      top.addColorStop(0, "rgba(0,0,0,0.45)");
      top.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, W, H * 0.22);
    }
  }

  // 방송국 스타일: 사진·영상이 아닌 카드 장면(어두운 배경)에도 하단 자막 가독성 스크림
  if (broadcast && !(isMedia && drewMedia) && !light) {
    const sTop = H - Math.max(H * 0.26, base * 0.30);
    const sg = ctx.createLinearGradient(0, sTop, 0, H);
    sg.addColorStop(0, "rgba(0,0,0,0)");
    sg.addColorStop(0.55, "rgba(0,0,0,0.30)");
    sg.addColorStop(1, "rgba(0,0,0,0.66)");
    ctx.fillStyle = sg;
    ctx.fillRect(0, sTop, W, H - sTop);
  }

  // 강조 바 (그라데이션 + 둥근 모서리)
  const accentX = align === "center" ? W / 2 - accentW / 2 : pad;
  const ag = ctx.createLinearGradient(accentX, 0, accentX + accentW, 0);
  ag.addColorStop(0, p.accent || "#FFD166");
  ag.addColorStop(1, "rgba(255,255,255,0.92)");
  ctx.fillStyle = ag;
  roundRect(ctx, accentX, blockTop, accentW, accentH, accentH / 2);
  ctx.fill();

  let y = blockTop + accentH + gapT;
  const drawLines = (block, color, weight) => {
    ctx.font = font(weight, block.size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    for (let i = 0; i < block.lines.length; i++) {
      const ly = y + block.size * 0.92 + i * block.lineHeight;
      if (align === "center") {
        ctx.fillText(block.lines[i], W / 2, ly);
      } else {
        ctx.fillText(block.lines[i], pad, ly);
      }
    }
    y += block.total;
  };

  if (titleBlock) {
    // 그림자로 가독성 보강
    ctx.save();
    ctx.shadowColor = isMedia ? "rgba(0,0,0,0.62)" : "rgba(0,0,0,0.35)";
    ctx.shadowBlur = base * (isMedia ? 0.03 : 0.02);
    ctx.shadowOffsetY = base * 0.004;
    drawLines(titleBlock, textFg, 900);
    ctx.restore();
    y += gapT * 1.45;
  }
  if (subBlock) {
    ctx.save();
    if (isMedia) {
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = base * 0.02;
      ctx.shadowOffsetY = base * 0.003;
    }
    drawLines(subBlock, textDim, 700);
    ctx.restore();
  }

  // 자막 — 어두운 반투명 박스 + 그림자로 어떤 배경·영상 위에서도 또렷하게
  if (capBox) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = base * 0.03;
    ctx.shadowOffsetY = base * 0.006;
    ctx.fillStyle = "rgba(5,7,13,0.74)";
    roundRect(ctx, capBox.bx, capBox.y, capBox.bw, capBox.bh, base * 0.028);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const cg = ctx.createLinearGradient(capBox.bx, 0, capBox.bx + capBox.bw, 0);
    cg.addColorStop(0, hexA(p.accent || "#FFD166", 0.85));
    cg.addColorStop(0.35, "rgba(255,255,255,0.22)");
    cg.addColorStop(1, "rgba(255,255,255,0.06)");
    ctx.strokeStyle = cg;
    ctx.lineWidth = Math.max(1.5, base * 0.002);
    roundRect(ctx, capBox.bx, capBox.y, capBox.bw, capBox.bh, base * 0.028);
    ctx.stroke();
    ctx.font = font(700, capBox.capSize);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = base * 0.008;
    const startY = capBox.y + capBox.padY / 2 + capBox.capSize * 0.92;
    capBox.capLines.forEach((line, i) => {
      ctx.fillText(line, W / 2, startY + i * capBox.lh);
    });
    ctx.restore();
  }

  // 브랜드 태그 (방송국 LIVE 배지를 끈 경우에만 기존 스타일 유지)
  if (!broadcast && opts.brandTag) {
    const tagSize = Math.round(base * 0.023);
    ctx.save();
    ctx.textAlign = "left";
    ctx.font = font(800, tagSize);
    ctx.fillStyle = isMedia ? "rgba(255,255,255,0.94)" : (light ? "rgba(20,26,46,0.9)" : "rgba(255,255,255,0.94)");
    const tagY = pad * 0.95;
    const dotR = tagSize * 0.22;
    let tx = pad;
    if (align === "center") {
      const w = measureSpaced(ctx, "●  " + String(opts.brandTag).toUpperCase(), tagSize * 0.16);
      tx = W / 2 - w / 2;
      ctx.globalAlpha = 0.9;
    }
    ctx.beginPath();
    ctx.arc(tx + dotR, tagY - tagSize * 0.32, dotR, 0, Math.PI * 2);
    ctx.fillStyle = p.accent || "#FFD166";
    ctx.fill();
    ctx.fillStyle = isMedia ? "rgba(255,255,255,0.94)" : (light ? "rgba(20,26,46,0.9)" : "rgba(255,255,255,0.94)");
    spacedText(ctx, String(opts.brandTag).toUpperCase(), tx + dotR * 3.2, tagY, tagSize * 0.16);
    ctx.restore();
  }

  // 방송국형 상단 배지: ● LIVE | 브랜드  +  사이트 주소 배지  +  장면 챕터 태그(01, 02…)
  if (broadcast) drawBroadcastChrome(ctx, W, H, base, opts, p, idx, t);

  // 상단 진행 프로그레스 바
  const barH = Math.max(6, base * 0.008);
  ctx.fillStyle = "rgba(0,0,0,0.34)";
  ctx.fillRect(0, 0, W, barH);
  const bg2 = ctx.createLinearGradient(0, 0, W, 0);
  bg2.addColorStop(0, p.accent || "#FFD166");
  bg2.addColorStop(1, "#ffffff");
  ctx.fillStyle = bg2;
  const pw = Math.max(barH, W * progress);
  roundRect(ctx, 0, 0, pw, barH, barH / 2);
  ctx.fill();
  if (progress > 0.005) {
    ctx.beginPath();
    ctx.arc(Math.min(W - barH, pw - barH / 2), barH / 2, barH * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }
}

function measureSpaced(ctx, text, spacing) {
  let w = 0;
  for (const c of String(text)) w += ctx.measureText(c).width + spacing;
  return Math.max(0, w - spacing);
}
