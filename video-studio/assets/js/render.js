/* 캔버스 렌더러 · 장면 → 프레임 */
import { PALETTES, SOLIDS } from "./presets.js";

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

export function sceneDuration(scene) {
  let base;
  if (scene.audioDur && scene.audioDur > 0.2) base = Math.max(1.6, scene.audioDur + 0.62);
  else base = Math.max(1.5, Number(scene.holdDur) || 3.0);
  // 동영상 장면: 음성/기본 길이보다 클립(잘라 쓴 구간)이 길면 그 구간 끝까지 재생합니다.
  // 클립이 더 짧으면 장면이 끝날 때까지 영상이 반복(loop)됩니다.
  if (scene.kind === "video") {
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
  if (scene.audioDur && scene.audioDur > 0.2) {
    base = Math.max(1.6, scene.audioDur + 0.62);
  } else {
    const narr = String(scene.narration || "").trim();
    base = narr
      ? Math.max(1.6, narr.length / NARR_CHARS_PER_SEC + 0.62)
      : Math.max(1.5, Number(scene.holdDur) || 3.0);
  }
  if (scene.kind === "video") {
    const { len } = videoWindow(scene);
    if (len > 0.2) base = Math.max(base, len);
  }
  return base;
}

/* 화면 표시용 단일 영상 길이 계산 함수 (장면 0개면 0). */
export function totalDuration(scenes) {
  if (!scenes || !scenes.length) return 0;
  let total = LEAD_IN + TAIL;
  for (const s of scenes) total += estimatedSceneDuration(s);
  return total;
}

export function computeTimeline(scenes) {
  const durs = scenes.map(sceneDuration);
  const starts = [];
  let acc = LEAD_IN;
  for (let i = 0; i < scenes.length; i++) { starts.push(acc); acc += durs[i]; }
  return { durs, starts, total: acc + TAIL, leadIn: LEAD_IN };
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

function drawImageBg(ctx, W, H, img, localT, dur) {
  if (!img || !img.naturalWidth) return false;
  const zoom = 1.04 + 0.06 * (localT / Math.max(0.8, dur));
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const dx = (W - dw) / 2;
  const dy = (H - dh) / 2 - H * 0.01 * (localT / Math.max(0.8, dur));
  ctx.drawImage(img, dx, dy, dw, dh);
  return true;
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

  // 시작·끝 검은 페이드
  let a = 0;
  if (t < 0.45) a = 1 - t / 0.45;
  if (t > tl.total - 0.55) a = Math.max(a, (t - (tl.total - 0.55)) / 0.55);
  if (a > 0) {
    ctx.fillStyle = `rgba(0,0,0,${Math.min(1, a)})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

function drawScene(ctx, W, H, scene, localT, dur, tl, opts, idx, t) {
  const base = Math.min(W, H);
  const pad = Math.round(base * 0.072);
  const isVertical = H > W;
  const align = isVertical ? "center" : "left";

  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const progress = Math.min(1, Math.max(0, t / tl.total));
  const p = resolveBg(scene.bg);
  const light = !!p.light;
  const fg = light ? "#141a2e" : "#ffffff";
  const fgDim = light ? "rgba(20,26,46,0.74)" : "rgba(255,255,255,0.84)";
  const isMedia = scene.kind === "image" || scene.kind === "video";

  // 배경 (미디어 장면은 사진/동영상 프레임, 없으면 카드 배경으로 대체)
  let drewMedia = false;
  if (isMedia) {
    ctx.fillStyle = "#05070d";
    ctx.fillRect(0, 0, W, H);
    if (scene.kind === "video") {
      drewMedia = drawVideoBg(ctx, W, H, scene.videoEl, scene.videoFit);
    } else {
      drewMedia = drawImageBg(ctx, W, H, scene.img, localT, dur);
    }
    if (!drewMedia) {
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

  const textFg = isMedia ? "#ffffff" : fg;
  const textDim = isMedia ? "rgba(255,255,255,0.85)" : fgDim;

  const maxTextW = W - pad * 2;
  const anchorX = align === "center" ? W / 2 : pad;
  const captionChunks = chunkNarration(scene.narration);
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
  blockTop = Math.max(pad * 1.6, blockTop);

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

  // 브랜드 태그
  if (opts.brandTag) {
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
