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

export function sceneDuration(scene) {
  if (scene.audioDur && scene.audioDur > 0.2) return Math.max(1.6, scene.audioDur + 0.62);
  return Math.max(1.5, Number(scene.holdDur) || 3.0);
}

export const LEAD_IN = 0.35;
export const TAIL = 0.5;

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

function hexA(hex, a) {
  const h = String(hex || "#000000").replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full.slice(0, 6), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

/* ---------------- 메인 프레임 ---------------- */
export function drawFrame(ctx, W, H, scenes, t, tl, opts = {}) {
  const base = Math.min(W, H);
  const pad = Math.round(base * 0.072);
  const isVertical = H > W;
  const align = isVertical ? "center" : "left";

  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  if (!scenes.length) {
    ctx.fillStyle = "#0d1019";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.font = font(700, base * 0.045);
    ctx.textAlign = "center";
    ctx.fillText("장면을 추가해 주세요", W / 2, H / 2);
    return;
  }

  // 현재 장면 찾기
  let idx = 0;
  for (let i = 0; i < scenes.length; i++) {
    if (t >= tl.starts[i]) idx = i;
  }
  const scene = scenes[idx];
  const localT = Math.max(0, t - tl.starts[idx]);
  const dur = tl.durs[idx];
  const progress = Math.min(1, Math.max(0, t / tl.total));

  const p = resolveBg(scene.bg);
  const light = !!p.light;
  const fg = light ? "#141a2e" : "#ffffff";
  const fgDim = light ? "rgba(20,26,46,0.74)" : "rgba(255,255,255,0.84)";

  // 배경
  let drewImage = false;
  if (scene.kind === "image") {
    ctx.fillStyle = "#05070d";
    ctx.fillRect(0, 0, W, H);
    drewImage = drawImageBg(ctx, W, H, scene.img, localT, dur);
    if (!drewImage) {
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

  // 사진 위 스크림
  if (scene.kind === "image" && drewImage) {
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

  const textFg = scene.kind === "image" ? "#ffffff" : fg;
  const textDim = scene.kind === "image" ? "rgba(255,255,255,0.85)" : fgDim;

  const maxTextW = W - pad * 2;
  const anchorX = align === "center" ? W / 2 : pad;
  const captionChunks = chunkNarration(scene.narration);
  const cap = activeChunk(captionChunks, Math.min(1, localT / Math.max(0.6, dur * 0.92)));

  // 자막 상자 크기 계산
  let capBox = null;
  if (cap) {
    const capSize = Math.round(base * 0.037);
    ctx.font = font(700, capSize);
    const capLines = wrapLines(ctx, cap.text, maxTextW - base * 0.05);
    const lh = capSize * 1.35;
    const bx = pad * 0.55;
    const bw = W - bx * 2;
    const bh = capLines.length * lh + base * 0.05;
    capBox = { capSize, capLines, lh, bx, bw, bh, y: H - pad * 0.85 - bh };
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

  // 세로 배치는 중앙 정렬, 사진은 하단 정렬
  let blockTop;
  if (scene.kind === "image") {
    const bottom = (capBox ? capBox.y : H - pad) - base * 0.035;
    blockTop = bottom - blockH;
  } else {
    const centerY = H * (isVertical ? 0.46 : 0.48);
    blockTop = centerY - blockH / 2;
  }
  blockTop = Math.max(pad * 1.6, blockTop);

  // 강조 바
  if (align === "center") {
    ctx.fillStyle = p.accent || "#FFD166";
    roundRect(ctx, W / 2 - accentW / 2, blockTop, accentW, accentH, accentH / 2);
    ctx.fill();
  } else {
    ctx.fillStyle = p.accent || "#FFD166";
    roundRect(ctx, pad, blockTop, accentW, accentH, accentH / 2);
    ctx.fill();
  }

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
    ctx.shadowColor = scene.kind === "image" ? "rgba(0,0,0,0.62)" : "rgba(0,0,0,0.35)";
    ctx.shadowBlur = base * (scene.kind === "image" ? 0.03 : 0.02);
    ctx.shadowOffsetY = base * 0.004;
    drawLines(titleBlock, textFg, 900);
    ctx.restore();
    y += gapT * 1.05;
  }
  if (subBlock) {
    drawLines(subBlock, textDim, 600);
  }

  // 자막
  if (capBox) {
    ctx.save();
    ctx.fillStyle = "rgba(6,8,14,0.62)";
    roundRect(ctx, capBox.bx, capBox.y, capBox.bw, capBox.bh, base * 0.028);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = Math.max(1, base * 0.0012);
    ctx.stroke();
    ctx.font = font(700, capBox.capSize);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    const startY = capBox.y + base * 0.025 + capBox.capSize * 0.92;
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
    ctx.fillStyle = scene.kind === "image" ? "rgba(255,255,255,0.94)" : (light ? "rgba(20,26,46,0.9)" : "rgba(255,255,255,0.94)");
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
    ctx.fillStyle = scene.kind === "image" ? "rgba(255,255,255,0.94)" : (light ? "rgba(20,26,46,0.9)" : "rgba(255,255,255,0.94)");
    spacedText(ctx, String(opts.brandTag).toUpperCase(), tx + dotR * 3.2, tagY, tagSize * 0.16);
    ctx.restore();
  }

  // 진행 바
  const barH = Math.max(4, base * 0.006);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(0, H - barH, W, barH);
  const bg2 = ctx.createLinearGradient(0, 0, W, 0);
  bg2.addColorStop(0, p.accent || "#FFD166");
  bg2.addColorStop(1, "#ffffff");
  ctx.fillStyle = bg2;
  ctx.fillRect(0, H - barH, W * progress, barH);

  // 장면 전환 (짧은 페이드)
  const fadeIn = 0.28;
  const fadeOut = 0.28;
  let blackA = 0;
  if (localT < fadeIn) blackA = 1 - localT / fadeIn;
  else if (localT > dur - fadeOut) blackA = (localT - (dur - fadeOut)) / fadeOut;
  const introA = t < 0.45 ? 1 - t / 0.45 : 0;
  const outroA = t > tl.total - 0.55 ? (t - (tl.total - 0.55)) / 0.55 : 0;
  const a = Math.max(blackA, introA, outroA);
  if (a > 0) {
    ctx.fillStyle = `rgba(0,0,0,${Math.min(1, a)})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function measureSpaced(ctx, text, spacing) {
  let w = 0;
  for (const c of String(text)) w += ctx.measureText(c).width + spacing;
  return Math.max(0, w - spacing);
}
