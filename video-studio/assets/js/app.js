/* 영상 스튜디오 · 앱 로직 */
import { LANGS, LANG_BY_ID, defaultVoice, synthesize } from "./tts.js?v=29";
import { buildBgmBuffer } from "./bgm.js?v=29";
import { PRESETS, PALETTES, SOLIDS } from "./presets.js?v=29";
import { computeTimeline, drawFrame, sceneDuration, estimatedSceneDuration, totalDuration, videoWindow, LEAD_IN, FONT_STACK, QR_SITES, END_CARD_DUR, HIGHLIGHT_MIN_DUR, buildHighlightSegments } from "./render.js?v=29";
import { generateVideoPlan, detectCommandLang, parseCommandDetails } from "./aiplan.js?v=29";
import { Muxer, ArrayBufferTarget } from "./vendor/mp4-muxer.mjs?v=29";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// 모바일 기기 판별 — 모바일에서는 720p·2.5Mbps로 자동 낮춰 하드웨어 인코더 과부하·중단을 막습니다.
const UA = navigator.userAgent || "";
const IS_ANDROID = /Android/i.test(UA);
const IS_MOBILE = IS_ANDROID || /iPhone|iPad|iPod|Mobile/i.test(UA) || window.innerWidth <= 768;

const RATIOS = {
  "9:16": { w: 1080, h: 1920, w720: 720, h720: 1280, label: "세로 9:16", file: "쇼츠" },
  "16:9": { w: 1920, h: 1080, w720: 1280, h720: 720, label: "가로 16:9", file: "가로" },
};

// 화질 설정에 해당하는 실제 캔버스(=녹화 영상) 크기
function canvasSize(ratio = state.ratio, quality = state.quality) {
  const r = RATIOS[ratio] || RATIOS["9:16"];
  if (quality === "720") return { w: r.w720, h: r.h720 };
  return { w: r.w, h: r.h };
}

const state = {
  step: 1,
  ratio: "9:16",
  lang: "ko",
  voice: defaultVoice("ko"),
  rate: "+0%",
  brandTag: "",
  presetId: null,
  brandName: "",
  bgm: { style: "upbeat", volume: 0.14 },
  transition: "fade",
  quality: (IS_MOBILE || window.innerWidth < 820 || (navigator.hardwareConcurrency || 8) <= 4) ? "720" : "1080",
  scenes: [],
  qrSite: "",        // "" | battlelingo | younggo | koreanclick | playon — 다운로드 QR
  autoSplit: true,   // 35초 이상 긴 동영상 → 4~5구간 하이라이트 자동 분할
  myVoice: false,    // 🎙️ 내 목소리 살리기: 동영상 원본 소리 100% · AI 성우 끔 · BGM 12%
  kenBurns: true,    // 사진·동영상 은은한 줌·팬 모션
  liveBadge: true,   // 방송국형 LIVE 배지 · 사이트 주소 · 챕터 태그 · 하단 자막 스크림
  recordPath: null,  // 녹화 경로: { kind: "webcodecs", ... } | { kind: "mediarecorder" }
  resultMime: "",
  resultURL: null,
  resultExt: "mp4",
};

let project = 0;           // 장면 고유 id
function qrTlOpts() { return state.qrSite ? { endCard: true } : {}; }
/* 렌더·미리보기·썸네일이 모두 같은 스타일 옵션을 쓰도록 한 곳으로 모읍니다. */
function styleOpts(extra = {}) {
  return {
    brandTag: state.brandTag,
    brandName: state.brandName,
    transition: state.transition,
    qr: state.qrSite || "",
    liveBadge: state.liveBadge !== false,
    kenBurns: state.kenBurns !== false,
    ...extra,
  };
}
let audioCtx = null;
let bgmCache = new Map();
let activeRun = null;      // {cancel}
let saveTimer = null;
let redrawTimer = null;
const videoAudio = new WeakMap();  // <video> → { source, gain } (원본 소리 볼륨 제어)

/* ================= 초기화 ================= */
function init() {
  buildLangGrid();
  buildVoiceSelect();
  buildPresetGrid();
  bindEvents();
  initPwa();
  const restored = restoreProject();
  if (!restored) setRatio("9:16", { silent: true });
  initMyVoice();
  syncVoiceUI();
  syncBgmUI();
  syncQualityUI();
  syncTransitionUI();
  detectFormat();
  if (!restored) goStep(1);
  renderSceneList();
  updateAll();
  adoptProjectIntoSimple();
  initSimple();
  syncQrUI();
  syncStyleUI();
  setMode("simple", { silent: true });
}

function buildLangGrid() {
  const wrap = $("#lang-grid");
  wrap.innerHTML = LANGS.map((l) => `
    <button type="button" class="lang-btn" data-lang="${l.id}" title="${l.label}">
      <span class="flag">${l.flag}</span>
      <span class="name">${l.name}</span>
    </button>`).join("");
  wrap.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-lang]");
    if (!btn) return;
    setLanguage(btn.dataset.lang);
  });
}

function voiceValidForLang(lang, voice) {
  const l = LANG_BY_ID[lang];
  return !!(l && voice && l.voices.some((v) => v.id === voice));
}

/* 언어 변경 한 곳으로 모읍니다 (세부 편집 언어 버튼 · 초간단 언어 칩 · 명령어 자동 감지).
   언어가 바뀌면 기본 성우로 맞추고, 이미 만들어 둔 (이전 언어) 장면 음성은 버립니다. */
function setLanguage(lang, { silent = false } = {}) {
  if (!LANG_BY_ID[lang]) return false;
  const sameVoice = voiceValidForLang(lang, state.voice) ? state.voice : defaultVoice(lang);
  if (state.lang === lang && state.voice === sameVoice) {
    syncVoiceUI();
    syncSimpleLang();
    return false;
  }
  state.lang = lang;
  state.voice = defaultVoice(lang);
  invalidateAllAudio();
  syncVoiceUI();
  syncSimpleLang();
  saveProject();
  if (!silent) {
    const l = LANG_BY_ID[lang];
    toast(`${l.flag} ${l.name}(으)로 바꿨어요 — 다음 대본·음성부터 적용됩니다`, "ok");
  }
  return true;
}

/* 명령어에 "한국어로" 같은 언어 지시어가 있으면 저장된 언어 설정과 상관없이 자동 전환합니다. */
function applyCommandLanguage(cmd) {
  const lang = detectCommandLang(cmd);
  if (!lang || !LANG_BY_ID[lang]) return null;
  if (state.lang === lang && voiceValidForLang(lang, state.voice)) return null;
  const prev = state.lang;
  state.lang = lang;
  state.voice = defaultVoice(lang);
  invalidateAllAudio();
  syncVoiceUI();
  syncSimpleLang();
  saveProject();
  if (prev !== lang) {
    const l = LANG_BY_ID[lang];
    toast(`🌐 명령어에서 ${l.name}를 감지했어요 — ${l.flag} ${l.name} 성우로 자동 전환합니다`, "ok");
    return lang;
  }
  return null;
}

function syncSimpleLang() {
  $$("#s-lang .slang-btn").forEach((b) => {
    const on = b.dataset.lang === state.lang;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

/* 명령어 입력칸 자동 높이 (2~3줄 이상 구체적으로 적을 수 있게) */
function autoGrowTextarea(el, maxH) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight + 2, maxH) + "px";
}
function autoGrowSimplePrompt() { autoGrowTextarea($("#s-prompt"), 220); }
function autoGrowAiCommand() { autoGrowTextarea($("#ai-command"), 200); }

function buildVoiceSelect() {
  const sel = $("#voice-select");
  const lang = LANG_BY_ID[state.lang] || LANGS[0];
  sel.innerHTML = lang.voices.map((v) =>
    `<option value="${v.id}">${v.name} · ${v.gender} — ${v.note}</option>`).join("");
  sel.value = state.voice;
  sel.onchange = () => {
    state.voice = sel.value;
    saveProject();
  };
}

function syncVoiceUI() {
  $$(".lang-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.lang === state.lang));
  buildVoiceSelect();
}

function buildPresetGrid() {
  const wrap = $("#preset-grid");
  wrap.innerHTML = PRESETS.map((p) => `
    <button type="button" class="preset-btn" data-preset="${p.id}" style="--pg:${p.buttonGrad}">
      <span class="p-tag">${p.tag}</span>
      <span class="p-name">${p.name}</span>
      <span class="p-sub">${p.sub}</span>
    </button>`).join("");
  wrap.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset]");
    if (!btn) return;
    applyPreset(btn.dataset.preset);
  });
}

function applyPreset(id) {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) return;
  if (state.scenes.length && !confirm(`「${p.name}」 프리셋을 불러오면 지금 만든 장면이 바뀝니다.\n계속할까요?`)) return;

  state.presetId = p.id;
  state.brandTag = p.tag;
  state.brandName = p.name;
  if (p.ratio) setRatio(p.ratio, { silent: true });

  state.scenes.forEach(disposeSceneMedia);
  state.scenes = p.scenes.map((s) => makeScene({
    kind: s.kind || "card",
    bg: s.bg,
    title: s.title,
    subtitle: s.subtitle,
    narration: s.narration,
  }));
  $$(".preset-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.preset === id));
  renderSceneList();
  updateAll();
  saveProject();
  toast(`「${p.name}」 장면 ${state.scenes.length}개를 불러왔습니다`, "ok");
  goStep(2);
}

function makeScene(extra = {}) {
  const vStart = Math.max(0, Number(extra.videoStart != null ? extra.videoStart : extra.startSec) || 0);
  return {
    id: ++project,
    kind: extra.kind || "card",
    bg: extra.bg ?? 0,
    title: extra.title || "",
    subtitle: extra.subtitle || "",
    narration: extra.narration || "",
    holdDur: extra.holdDur || 3,
    imageSrc: extra.imageSrc || null,
    img: null,
    // 동영상 클립(MP4·WebM) 정보 — 파일 자체는 메모리(object URL)에만 있고 저장소에는 이름·길이만 보관합니다.
    videoSrc: extra.videoSrc || null,
    videoName: extra.videoName || "",
    videoDur: extra.videoDur || 0,
    videoW: extra.videoW || 0,
    videoH: extra.videoH || 0,
    videoVol: extra.videoVol ?? 0,      // 0 = 무음, 1 = 원래 소리 100%
    videoVolAuto: extra.videoVolAuto ?? false,  // 올릴 때 자동으로 정한 소리인지(대본이 생기면 70%로 낮춤)
    aiVoiceOff: extra.aiVoiceOff ?? !!state.myVoice,  // 🎙️ 내 목소리 모드: AI 성우 대본 끔(자막·나레이션 길이 무시)
    videoStart: vStart,  // 원본에서 쓰기 시작할 초 (startSec 별칭)
    startSec: vStart,    // 원본 시작 오프셋 별칭 — 하이라이트 분할 검사용
    videoLen: extra.videoLen ?? 0,      // 쓸 길이(초), 0 = 시작부터 끝까지
    autoSeg: !!extra.autoSeg,           // 긴 동영상 자동 하이라이트 분할 구간인지
    segIndex: extra.segIndex ?? 0,      // 분할 구간 번호(0부터)
    segTotal: extra.segTotal ?? 1,      // 전체 분할 구간 수
    holdFullClip: !!extra.holdFullClip, // true면 나레이션이 있어도 원본 클립 끝까지 재생(기본: 나레이션 길이에 맞춰 컷)
    mediaId: extra.mediaId ?? null,     // 초간단 모드에서 올린 파일 id
    videoFit: extra.videoFit === "cover" ? "cover" : "contain",   // 기본: 전체 보기(contain) + 블러 배경
    imageFit: extra.imageFit === "cover" ? "cover" : "contain",   // 기본: 전체 보기(contain) + 블러 배경
    videoEl: null,
    audio: null,
    audioDur: null,
    voiceErr: "",
    imgState: "idle",
  };
}

/* ================= 화면 비율 ================= */
function setRatio(ratio, { silent } = {}) {
  if (!RATIOS[ratio]) return;
  state.ratio = ratio;
  $$(".ratio-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.ratio === ratio));
  syncSimpleRatio();
  const size = canvasSize(ratio);
  $("#preview-size").textContent = `${size.w}×${size.h}`;
  const stage = $("#stage");
  stage.classList.toggle("vertical", ratio === "9:16");
  stage.classList.toggle("horizontal", ratio === "16:9");
  setupCanvasCanvasElement();
  // 비율이 바뀌면 새 캔버스 크기로 즉시 비우고(clearRect) 전체 프레임을 다시 그립니다.
  const c = $("#canvas");
  const ctx = canvasCtx();
  ctx.clearRect(0, 0, c.width, c.height);
  if (activeRun && activeRun.redraw) {
    // 미리보기 재생 중이면 재생 위치를 그대로 유지한 채 새 비율의 전체 프레임을 바로 다시 그립니다.
    activeRun.redraw();
    updateMetaUI();
  } else {
    updateAll();
  }
  if (!silent) saveProject();
}

function canvasCtx() {
  const c = $("#canvas");
  if (!c.__ctx) c.__ctx = c.getContext("2d", { alpha: false });
  return c.__ctx;
}

function setupCanvasCanvasElement() {
  const c = $("#canvas");
  const size = canvasSize();
  if (c.width !== size.w || c.height !== size.h) {
    c.width = size.w;
    c.height = size.h;
  }
}

// 화질을 바꾸면 캔버스(=녹화 영상) 크기를 즉시 바꾸고 미리보기를 다시 그립니다.
function applyQuality() {
  const size = canvasSize();
  $("#preview-size").textContent = `${size.w}×${size.h}`;
  setupCanvasCanvasElement();
  const c = $("#canvas");
  const ctx = canvasCtx();
  ctx.clearRect(0, 0, c.width, c.height);
  if (activeRun && activeRun.redraw) activeRun.redraw(); else updateAll();
  saveProject();
}

/* ================= 장면 목록 ================= */
function bgOptions(selected) {
  const opts = PALETTES.map((p, i) =>
    `<option value="${i}" ${String(selected) === String(i) ? "selected" : ""}>${p.name}</option>`);
  SOLIDS.forEach((p, i) => {
    opts.push(`<option value="s:${i}" ${String(selected) === "s:" + i ? "selected" : ""}>${p.name} (단색)</option>`);
  });
  return opts.join("");
}

function fmtClock(sec) {
  const n = Math.max(0, Number(sec) || 0);
  const m = Math.floor(n / 60);
  const secs = Math.floor(n % 60);
  return `${m}:${String(secs).padStart(2, "0")}`;
}

function sceneKindLabel(s) {
  if (s.kind === "video") {
    if (!s.videoSrc) return "동영상 장면 · 다시 올리기";
    const { start, len, total } = videoWindow(s);
    if (s.autoSeg && s.segTotal > 1) {
      return `동영상 장면 · 하이라이트 ${s.segIndex + 1}/${s.segTotal} · ${fmtClock(total)} 중 ${fmtClock(start)}~${fmtClock(start + len)}`;
    }
    const trimmed = start > 0.05 || (len > 0 && len < total - 0.3);
    if (!trimmed) return `동영상 장면 · ${fmtClock(total)}`;
    return `동영상 장면 · ${fmtClock(total)} 중 ${fmtClock(start)}~${fmtClock(start + len)}`;
  }
  if (s.kind === "image") return "사진 장면";
  return "타이틀 카드";
}

function renderSceneList() {
  const wrap = $("#scene-list");
  const wide = state.ratio === "16:9";
  wrap.innerHTML = state.scenes.map((s, i) => {
    const hasMedia = (s.kind === "image" && !!s.imageSrc) || (s.kind === "video" && !!s.videoSrc);
    const uploadLabel = hasMedia ? "사진·영상 바꾸기" : (s.kind === "video" ? "동영상 다시 올리기" : "사진·영상 넣기");
    const isVideo = s.kind === "video";
    const isImage = s.kind === "image";
    const videoControls = isVideo ? `
        <label class="field video-vol"><span>원본 소리 <b data-role="volnum">${(s.videoVol || 0) > 0 ? Math.round((s.videoVol || 0) * 100) + "%" : "끔"}</b></span>
          <input type="range" data-f="videoVol" min="0" max="100" step="5" value="${Math.round((s.videoVol || 0) * 100)}" aria-label="동영상 원본 소리">
        </label>
        <label class="field"><span>영상 맞춤</span>
          <select data-f="videoFit" aria-label="동영상 화면 맞춤">
            <option value="contain" ${s.videoFit !== "cover" ? "selected" : ""}>전체 보기 + 블러 배경</option>
            <option value="cover" ${s.videoFit === "cover" ? "selected" : ""}>꽉 채우기 (cover)</option>
          </select>
        </label>` : (isImage ? `
        <label class="field"><span>사진 맞춤</span>
          <select data-f="imageFit" aria-label="사진 화면 맞춤">
            <option value="contain" ${s.imageFit !== "cover" ? "selected" : ""}>전체 보기 + 블러 배경</option>
            <option value="cover" ${s.imageFit === "cover" ? "selected" : ""}>꽉 채우기 (cover)</option>
          </select>
        </label>` : "");
    return `
    <div class="scene" data-i="${i}">
      <div class="scene-top">
        <span class="scene-idx">${i + 1}</span>
        <span class="scene-kind${isVideo ? " is-video" : ""}" data-role="kind">${sceneKindLabel(s)}</span>
        <span class="scene-len" data-role="len"></span>
        <span class="scene-tools">
          <button type="button" class="icon-btn" data-act="up" title="위로" aria-label="위로">↑</button>
          <button type="button" class="icon-btn" data-act="down" title="아래로" aria-label="아래로">↓</button>
          <button type="button" class="icon-btn" data-act="copy" title="복제" aria-label="복제">⧉</button>
          <button type="button" class="icon-btn del" data-act="del" title="삭제" aria-label="삭제">✕</button>
        </span>
      </div>
      <div class="scene-body">
        <div class="thumb ${wide ? "wide" : ""}${hasMedia ? " has-media" : ""}" data-role="thumb">
          <div class="thumb-view" data-act="show" title="눌러서 이 장면 미리보기" role="button" tabindex="0" aria-label="${i + 1}번 장면 미리보기">
            <canvas class="thumb-canvas" width="${wide ? 320 : 112}" height="${wide ? 180 : 199}"></canvas>
          </div>
          <button type="button" class="thumb-upload" data-act="pickmedia" aria-label="${uploadLabel}" title="${uploadLabel}">${uploadLabel}</button>
          <input type="file" accept="image/*,video/mp4,video/webm" hidden data-act="media">
          ${hasMedia ? `<button type="button" class="thumb-remove" data-act="clearmedia" title="사진·영상 지우기" aria-label="사진·영상 지우기">지우기</button>` : ""}
        </div>
        <div class="scene-fields">
          <label><span>화면 제목 (크게)</span>
            <input type="text" data-f="title" value="${escAttr(s.title)}" placeholder="예) 한국어, 게임처럼" maxlength="60">
          </label>
          <label><span>본문 (작게)</span>
            <input type="text" data-f="subtitle" value="${escAttr(s.subtitle)}" placeholder="예) 외우지 말고 배틀하세요" maxlength="80">
          </label>
          <label><span>대본 — 성우가 읽을 말</span>
            <textarea data-f="narration" rows="2" placeholder="예) 한국어 공부, 아직도 단어만 외우고 있나요?" maxlength="900">${escHtml(s.narration)}</textarea>
          </label>
        </div>
      </div>
      <div class="scene-bottom">
        <label class="field"><span>배경</span>
          <select data-f="bg">${bgOptions(s.bg)}</select>
        </label>
        ${videoControls}
        <span class="voice-state" data-role="vstate"></span>
        <button type="button" class="btn ghost small" data-act="listen">음성 듣기</button>
      </div>
    </div>`;
  }).join("");

  wrap.querySelectorAll(".scene").forEach((el) => {
    const i = Number(el.dataset.i);
    const c = el.querySelector("canvas");
    if (c) drawThumb(c, state.scenes[i]);
    updateSceneCard(i);
  });

  if (!state.scenes.length) {
    wrap.innerHTML = `<div class="card" style="text-align:center;color:var(--txt-mute);font-size:13px">
      아직 장면이 없습니다. 위에서 <b>프리셋</b>을 고르거나 <b>사진</b>을 올려 주세요.
    </div>`;
  }
}

function escAttr(s) { return String(s || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
function escHtml(s) { return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

function sceneEl(i) { return $(`#scene-list .scene[data-i="${i}"]`); }

function updateSceneCard(i) {
  const el = sceneEl(i);
  const s = state.scenes[i];
  if (!el || !s) return;
  const len = el.querySelector('[data-role="len"]');
  const dur = estimatedSceneDuration(s);
  len.textContent = `${dur.toFixed(1)}초${s.audioDur ? "" : " (예상)"}`;
  const kindEl = el.querySelector('[data-role="kind"]');
  if (kindEl) {
    kindEl.textContent = sceneKindLabel(s);
    kindEl.classList.toggle("is-video", s.kind === "video");
  }
  const vs = el.querySelector('[data-role="vstate"]');
  if (s.aiVoiceOff) {
    vs.textContent = s.narration.trim() ? "🤖 AI 성우 끔 · 내 목소리 모드" : "대본 없음";
    vs.className = "voice-state";
  } else if (!s.narration.trim()) {
    vs.textContent = "대본 없음";
    vs.className = "voice-state";
  } else if (s.voiceErr) {
    vs.textContent = "음성 실패";
    vs.className = "voice-state err";
  } else if (s.audio) {
    vs.textContent = `음성 준비됨 · ${s.audioDur.toFixed(1)}초`;
    vs.className = "voice-state ok";
  } else {
    vs.textContent = "음성 대기";
    vs.className = "voice-state wait";
  }
  const thumb = el.querySelector('[data-role="thumb"]');
  const view = thumb.querySelector(".thumb-view") || thumb;
  const canvas = el.querySelector("canvas");
  const oldImg = thumb.querySelector("img.scene-img");
  const oldVid = thumb.querySelector("video.scene-img");
  if (s.kind === "image" && s.img && s.img.naturalWidth) {
    if (canvas) canvas.style.display = "none";
    if (oldVid) oldVid.remove();
    let imgEl = oldImg;
    if (!imgEl) {
      imgEl = document.createElement("img");
      imgEl.className = "scene-img";
      view.prepend(imgEl);
    }
    if (imgEl.getAttribute("src") !== s.imageSrc) imgEl.src = s.imageSrc;
  } else if (s.kind === "video" && s.videoSrc) {
    if (canvas) canvas.style.display = "none";
    if (oldImg) oldImg.remove();
    let vEl = oldVid;
    if (!vEl || vEl.getAttribute("src") !== s.videoSrc) {
      if (vEl) vEl.remove();
      vEl = document.createElement("video");
      vEl.className = "scene-img";
      vEl.muted = true;
      vEl.loop = true;
      vEl.playsInline = true;
      vEl.setAttribute("playsinline", "");
      vEl.preload = "metadata";
      vEl.src = s.videoSrc;
      vEl.addEventListener("loadedmetadata", () => {
        try {
          const st = Math.max(0, Number(s.videoStart) || 0);
          vEl.currentTime = Math.min(st + 0.15, Math.max(0, (vEl.duration || 1) - 0.1));
        } catch (_) {}
      }, { once: true });
      view.prepend(vEl);
    }
  } else {
    if (oldImg) oldImg.remove();
    if (oldVid) oldVid.remove();
    if (canvas) { canvas.style.display = "block"; drawThumb(canvas, s); }
  }
}

function drawThumb(canvas, scene) {
  if (!scene) return;
  const c = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const one = [scene];
  const tl = { starts: [0], durs: [sceneDuration(scene)], total: sceneDuration(scene), leadIn: 0 };
  // 전환 페이드를 피하기 위해 중간 시점을 그립니다
  scene.__thumbImg = scene.img;
  const ctxState = scene.kind;
  const thumbOpts = styleOpts({ _noXf: true, liveBadge: false, qr: "", _noMotion: true });
  if (ctxState === "image" && !scene.img) {
    const tmp = { ...scene, kind: "card" };
    drawFrame(c, W, H, [tmp], Math.min(1.2, tl.total * 0.4), tl, thumbOpts);
  } else {
    drawFrame(c, W, H, one, Math.min(1.2, tl.total * 0.4), tl, thumbOpts);
  }
}

/* ================= 이벤트 ================= */
function bindEvents() {
  $$(".ratio-btn").forEach((b) => b.addEventListener("click", () => { setRatio(b.dataset.ratio); }));
  $$(".stepper [data-step-tab]").forEach((li) => {
    li.addEventListener("click", () => goStep(Number(li.dataset.stepTab)));
  });

  $("#rate-select").addEventListener("change", (e) => {
    state.rate = e.target.value;
    invalidateAllAudio();
    saveProject();
  });
  $("#bgm-select").addEventListener("change", (e) => {
    state.bgm.style = e.target.value;
    saveProject();
  });
  $("#bgm-volume").addEventListener("input", (e) => {
    state.bgm.volume = Number(e.target.value) / 100;
    $("#bgm-vol-label").textContent = `${e.target.value}%`;
    saveProject();
  });

  $("#file-input").addEventListener("change", (e) => {
    addMedia(e.target.files);
    e.target.value = "";
  });

  // 장면 전환 효과
  $("#transition-select").addEventListener("change", (e) => {
    state.transition = ["fade", "slide", "zoom", "cut"].includes(e.target.value) ? e.target.value : "fade";
    scheduleRedraw();
    saveProject();
  });

  // ✨ 한 줄 명령어 자동 제작
  $("#btn-ai-create").addEventListener("click", () => runAiCreate());
  $("#ai-command").addEventListener("input", autoGrowAiCommand);
  $("#ai-command").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runAiCreate(); }
  });
  $("#ai-chips").addEventListener("click", (e) => {
    const chip = e.target.closest(".ai-chip");
    if (!chip) return;
    $("#ai-command").value = chip.dataset.prompt || chip.textContent.trim();
    autoGrowAiCommand();
    runAiCreate();
  });
  $("#btn-add-card").addEventListener("click", () => addScene({ kind: "card" }));
  $("#btn-add-image").addEventListener("click", () => addScene({ kind: "image" }));

  $("#btn-next").addEventListener("click", () => goStep(Math.min(3, state.step + 1)));
  $("#btn-prev").addEventListener("click", () => goStep(Math.max(1, state.step - 1)));

  $("#btn-voice-test").addEventListener("click", testVoice);
  $("#btn-preview").addEventListener("click", () => {
    if (previewRunning) { stopPreview(); return; }
    previewPlayback();
  });
  $("#btn-play-inline").addEventListener("click", () => {
    if (previewRunning) { stopPreview(); return; }
    if (activeRun) return;
    goStep(3, { silent: true });
    previewPlayback();
  });
  $("#btn-render").addEventListener("click", () => startRender());
  $("#btn-stop").addEventListener("click", () => { if (activeRun) activeRun.cancel(); else stopPreview(); });
  $("#btn-again").addEventListener("click", () => {
    $("#result-card").hidden = true;
    goStep(3);
  });

  $$("#quality-seg button").forEach((b) => {
    b.addEventListener("click", () => {
      state.quality = b.dataset.quality;
      $$("#quality-seg button").forEach((x) => x.classList.toggle("is-active", x === b));
      applyQuality();
    });
  });

  $("#btn-help").addEventListener("click", () => { $("#help-modal").hidden = false; });
  $("#btn-help-close").addEventListener("click", () => { $("#help-modal").hidden = true; });
  $("#help-modal").addEventListener("click", (e) => {
    if (e.target.id === "help-modal") $("#help-modal").hidden = true;
  });
  $("#btn-new").addEventListener("click", resetProject);

  // 🎙️ 내 목소리 살리기 원클릭 토글 (상단바 · 1단계 · 2단계 · 세부 편집 모두 같은 동작)
  $$(".myvoice-btn").forEach((b) => b.addEventListener("click", () => {
    if (activeRun || simple.busy) { toast("영상을 만드는 중에는 바꿀 수 없어요. 끝난 뒤 다시 눌러 주세요"); return; }
    setMyVoice(!state.myVoice);
  }));

  // 장면 목록 이벤트 위임
  const list = $("#scene-list");
  list.addEventListener("input", (e) => {
    const card = e.target.closest(".scene");
    if (!card) return;
    const i = Number(card.dataset.i);
    const f = e.target.dataset.f;
    if (!f || !state.scenes[i]) return;
    if (f === "videoVol") {
      const s = state.scenes[i];
      s.videoVol = Math.max(0, Math.min(1, Number(e.target.value) / 100));
      const volnum = card.querySelector('[data-role="volnum"]');
      if (volnum) volnum.textContent = s.videoVol > 0 ? Math.round(s.videoVol * 100) + "%" : "끔";
      const entry = s.videoEl ? videoAudio.get(s.videoEl) : null;
      if (entry) entry.gain.gain.value = s.videoVol;
      debounceSave();
      return;
    }
    state.scenes[i][f] = e.target.value;
    if (f === "narration") {
      const s = state.scenes[i];
      s.audio = null; s.audioDur = null; s.voiceErr = "";
      // 올릴 때 자동으로 정한 원본 소리라면, 대본이 생기면 70%로 낮춥니다.
      if (s.kind === "video" && s.videoVolAuto) {
        s.videoVol = s.narration.trim() ? 0.7 : 1;
        const slider = card.querySelector('input[data-f="videoVol"]');
        if (slider) slider.value = Math.round(s.videoVol * 100);
        const volnum = card.querySelector('[data-role="volnum"]');
        if (volnum) volnum.textContent = Math.round(s.videoVol * 100) + "%";
        const entry = s.videoEl ? videoAudio.get(s.videoEl) : null;
        if (entry) entry.gain.gain.value = s.videoVol;
      }
      updateSceneCard(i);
    }
    if (f === "title" || f === "subtitle") updateSceneCard(i);
    scheduleRedraw();
    debounceSave();
  });
  list.addEventListener("change", (e) => {
    const card = e.target.closest(".scene");
    if (!card) return;
    const i = Number(card.dataset.i);
    if (!state.scenes[i]) return;
    if (e.target.dataset.f === "bg") {
      state.scenes[i].bg = e.target.value.startsWith("s:") ? e.target.value : Number(e.target.value);
      updateSceneCard(i);
      scheduleRedraw();
      saveProject();
    }
    if (e.target.dataset.f === "videoFit") {
      state.scenes[i].videoFit = e.target.value === "cover" ? "cover" : "contain";
      scheduleRedraw();
      saveProject();
    }
    if (e.target.dataset.f === "imageFit") {
      state.scenes[i].imageFit = e.target.value === "cover" ? "cover" : "contain";
      scheduleRedraw();
      saveProject();
    }
    if (e.target.dataset.act === "media") {
      const file = e.target.files && e.target.files[0];
      if (file) setSceneMedia(i, file);
      e.target.value = "";
    }
  });
  list.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const card = e.target.closest(".scene");
    const i = Number(card.dataset.i);
    const act = btn.dataset.act;
    if (act === "del") {
      const [removed] = state.scenes.splice(i, 1);
      disposeSceneMedia(removed);
      renderSceneList(); updateAll(); saveProject();
    } else if (act === "up" && i > 0) {
      [state.scenes[i - 1], state.scenes[i]] = [state.scenes[i], state.scenes[i - 1]];
      renderSceneList(); updateAll(); saveProject();
    } else if (act === "down" && i < state.scenes.length - 1) {
      [state.scenes[i + 1], state.scenes[i]] = [state.scenes[i], state.scenes[i + 1]];
      renderSceneList(); updateAll(); saveProject();
    } else if (act === "copy") {
      const src = state.scenes[i];
      const copy = makeScene({
        kind: src.kind, bg: src.bg, title: src.title, subtitle: src.subtitle, narration: src.narration,
        holdDur: src.holdDur, imageSrc: src.imageSrc,
        videoSrc: src.videoSrc, videoName: src.videoName, videoDur: src.videoDur,
        videoW: src.videoW, videoH: src.videoH, videoVol: src.videoVol, videoFit: src.videoFit,
        videoStart: src.videoStart, startSec: src.startSec, videoLen: src.videoLen,
        holdFullClip: src.holdFullClip, autoSeg: src.autoSeg, segIndex: src.segIndex, segTotal: src.segTotal,
      });
      copy.img = src.img;
      if (copy.kind === "video" && copy.videoSrc) copy.videoEl = attachVideo(copy);
      state.scenes.splice(i + 1, 0, copy);
      renderSceneList(); updateAll(); saveProject();
    } else if (act === "listen") {
      listenScene(i);
    } else if (act === "clearmedia") {
      removeSceneMedia(i);
    } else if (act === "pickmedia") {
      // 숨겨진 파일 선택창을 엽니다(사진·동영상 공용).
      const inp = card.querySelector('input[data-act="media"]');
      if (inp) inp.click();
    } else if (act === "show") {
      if (e.target.closest(".thumb-upload, .thumb-remove, input")) return;
      previewScene = i;
      drawPreview();
      $("#preview-title").textContent = `미리보기 · ${i + 1}번 장면`;
    }
  });
  list.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.dataset && e.target.dataset.act === "pickmedia") {
      e.preventDefault();
      const inp = e.target.closest(".scene")?.querySelector('input[data-act="media"]');
      if (inp) inp.click();
    }
  });
}

function goStep(n, { silent } = {}) {
  state.step = n;
  $$(".step").forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
  $$(".stepper [data-step-tab]").forEach((li) => {
    const k = Number(li.dataset.stepTab);
    li.classList.toggle("is-active", k === n);
    li.classList.toggle("is-done", k < n);
  });
  $("#btn-prev").hidden = n === 1;
  $("#btn-next").hidden = n === 3;
  if (n === 3) { updateAll(); refreshFormatBadge(); }
  if (!silent) window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ================= 장면 추가/사진·동영상 ================= */
function addScene(extra) {
  const s = makeScene({ kind: extra.kind, bg: state.scenes.length % PALETTES.length });
  state.scenes.push(s);
  renderSceneList(); updateAll(); saveProject();
  const el = sceneEl(state.scenes.length - 1);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
}

function isImageFile(f) {
  if (!f) return false;
  const t = String(f.type || "").toLowerCase();
  if (t.startsWith("image/")) return true;
  if (!t && /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name || "")) return true;
  return false;
}

function isVideoFile(f) {
  if (!f) return false;
  const t = String(f.type || "").toLowerCase();
  if (t === "video/mp4" || t === "video/webm") return true;
  if (t.startsWith("video/")) {
    try { return !!document.createElement("video").canPlayType(t); } catch (_) { return false; }
  }
  if (!t && /\.(mp4|webm|m4v)$/i.test(f.name || "")) return true;
  return false;
}

function loadVideoMeta(src) {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.src = src;
    const timer = setTimeout(() => reject(new Error("동영상 정보를 읽지 못했습니다")), 12000);
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      resolve({ dur: v.duration, w: v.videoWidth, h: v.videoHeight });
      try { v.removeAttribute("src"); v.load(); } catch (_) {}
    };
    v.onerror = () => { clearTimeout(timer); reject(new Error("동영상을 열지 못했습니다")); };
  });
}

function attachVideo(s) {
  const v = document.createElement("video");
  v.className = "pool-video";
  v.muted = true;
  v.defaultMuted = true;
  v.loop = true;
  v.playsInline = true;
  v.setAttribute("playsinline", "");
  v.setAttribute("webkit-playsinline", "");
  v.setAttribute("x5-playsinline", "");
  v.setAttribute("muted", "");
  v.preload = "auto";
  v.src = s.videoSrc;
  v.addEventListener("loadeddata", () => {
    const idx = state.scenes.indexOf(s);
    if (idx >= 0) { updateSceneCard(idx); scheduleRedraw(); }
  });
  v.addEventListener("error", () => { /* 재생할 수 없어도 앱은 계속 동작 */ });
  const pool = $("#video-pool");
  if (pool) pool.appendChild(v);
  return v;
}

function detachVideo(s) {
  if (s && s.videoEl) {
    try { s.videoEl.pause(); } catch (_) {}
    try { s.videoEl.removeAttribute("src"); s.videoEl.load(); } catch (_) {}
    if (s.videoEl.parentElement) s.videoEl.parentElement.removeChild(s.videoEl);
    s.videoEl = null;
  }
}

function revokeIfUnused(src) {
  if (!src || !String(src).startsWith("blob:")) return;
  const used = state.scenes.some((s) => s.videoSrc === src || s.imageSrc === src);
  if (!used) { try { URL.revokeObjectURL(src); } catch (_) {} }
}

function disposeSceneMedia(s) {
  if (!s) return;
  const src = s.videoSrc;
  detachVideo(s);
  revokeIfUnused(src);
}

async function addVideoScene(file, { render = true } = {}) {
  const src = URL.createObjectURL(file);
  let meta;
  try { meta = await loadVideoMeta(src); } catch (e) { try { URL.revokeObjectURL(src); } catch (_) {} throw e; }
  const dur = Number.isFinite(meta.dur) && meta.dur > 0 ? meta.dur : 0;
  const baseExtra = {
    kind: "video",
    videoSrc: src,
    videoName: file.name || "동영상",
    videoDur: dur,
    videoW: meta.w, videoH: meta.h,
    // 성우 대본이 없을 때는 원래 소리를 100%로 들려 줍니다(예전처럼 10%로 작아지지 않게).
    videoVol: 1,
    videoVolAuto: !state.myVoice,   // 🎙️ 내 목소리 살리기 모드에서는 대본이 생겨도 100% 유지
  };
  // 35초 이상 긴 동영상 → 전체 길이에서 균등한 간격으로 4~5구간을 뽑아 여러 장면으로 자동 분할
  const segs = state.autoSplit !== false ? buildHighlightSegments(dur) : null;
  const list = [];
  if (segs && segs.length > 1) {
    segs.forEach((sg, k) => {
      const s = makeScene({
        ...baseExtra,
        bg: (state.scenes.length + k) % PALETTES.length,
        videoStart: sg.start, startSec: sg.start, videoLen: sg.len,
        autoSeg: true, segIndex: sg.index, segTotal: sg.count,
      });
      s.videoEl = attachVideo(s);
      list.push(s);
    });
  } else {
    const s = makeScene({
      ...baseExtra,
      bg: state.scenes.length % PALETTES.length,
      videoStart: 0, startSec: 0,
      // 30초가 넘는 긴 동영상은 앞 20초만 씁니다(사용자가 바꿀 수 있음).
      videoLen: dur > 30 ? 20 : 0,
    });
    s.videoEl = attachVideo(s);
    list.push(s);
  }
  state.scenes.push(...list);
  if (render) { renderSceneList(); updateAll(); saveProject(); }
  return list;
}

async function addMedia(files) {
  const arr = Array.from(files || []);
  if (!arr.length) return;
  let nImg = 0, nVid = 0, nVidScenes = 0, fail = 0;
  toast(`사진·동영상을 장면으로 추가하는 중…`);
  for (const file of arr) {
    if (isImageFile(file)) {
      try {
        const dataUrl = await downscaleImage(file);
        state.scenes.push(makeScene({ kind: "image", imageSrc: dataUrl }));
        nImg++;
      } catch (_) { fail++; }
    } else if (isVideoFile(file)) {
      try { const list = await addVideoScene(file, { render: false }); nVid++; nVidScenes += list.length; }
      catch (err) { fail++; console.warn("동영상 추가 실패", err); }
    } else {
      fail++;
    }
  }
  renderSceneList(); updateAll(); saveProject();
  const parts = [];
  if (nImg) parts.push(`사진 ${nImg}장`);
  if (nVid) parts.push(`동영상 ${nVid}개${nVidScenes > nVid ? ` (하이라이트 ${nVidScenes}구간)` : ""}`);
  if (parts.length) toast(`${parts.join(" · ")}를 장면으로 추가했습니다`, "ok");
  if (fail) toast(`${fail}개 파일은 열지 못했습니다 (사진 PNG·JPG, 동영상 MP4·WebM)`, "err");
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error("파일을 읽지 못했습니다"));
    fr.readAsDataURL(file);
  });
}

async function downscaleImage(file, maxSide = 1600) {
  const dataUrl = await readFile(file);
  const img = await loadImage(dataUrl);
  let { width, height } = img;
  const k = Math.min(1, maxSide / Math.max(width, height));
  if (k >= 1 && dataUrl.length < 1800000) return dataUrl;
  const c = document.createElement("canvas");
  c.width = Math.round(width * k);
  c.height = Math.round(height * k);
  const cx = c.getContext("2d");
  cx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.9);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("이미지를 열지 못했습니다"));
    img.src = src;
  });
}

async function setSceneMedia(i, file) {
  const s = state.scenes[i];
  if (!s) return;
  if (isVideoFile(file)) {
    const src = URL.createObjectURL(file);
    let meta;
    try { meta = await loadVideoMeta(src); }
    catch (err) {
      try { URL.revokeObjectURL(src); } catch (_) {}
      toast("동영상을 넣지 못했습니다: " + (err.message || err), "err");
      return;
    }
    const oldSrc = s.videoSrc;
    detachVideo(s);
    const dur = Number.isFinite(meta.dur) && meta.dur > 0 ? meta.dur : 0;
    const segs = state.autoSplit !== false ? buildHighlightSegments(dur) : null;
    if (segs && segs.length > 1) {
      // 35초 이상 긴 동영상: 기존 장면을 첫 구간으로 바꾸고 나머지 구간을 바로 뒤에 장면으로 끼워 넣습니다.
      const list = [];
      segs.forEach((sg, k) => {
        const bg = k === 0 ? s.bg : ((typeof s.bg === "number" ? s.bg + k : state.scenes.length + k) % PALETTES.length);
        const ns = makeScene({
          kind: "video", bg,
          title: k === 0 ? s.title : "",
          subtitle: k === 0 ? s.subtitle : "",
          narration: k === 0 ? s.narration : "",
          videoSrc: src, videoName: file.name || "동영상", videoDur: dur, videoW: meta.w, videoH: meta.h,
          videoVol: 1, videoVolAuto: !state.myVoice, videoFit: "contain",
          videoStart: sg.start, startSec: sg.start, videoLen: sg.len,
          autoSeg: true, segIndex: sg.index, segTotal: sg.count,
        });
        ns.videoEl = attachVideo(ns);
        list.push(ns);
      });
      state.scenes.splice(i, 1, ...list);
      revokeIfUnused(oldSrc);
      renderSceneList(); updateAll(); saveProject();
      toast(`동영상(${fmtClock(dur)})을 하이라이트 ${segs.length}구간으로 자동 분할했습니다`, "ok");
      return;
    }
    s.kind = "video";
    s.imageSrc = null; s.img = null;
    s.videoSrc = src;
    s.videoName = file.name || "동영상";
    s.videoDur = dur;
    s.videoW = meta.w; s.videoH = meta.h;
    s.videoStart = 0; s.startSec = 0;
    s.videoLen = dur > 30 ? 20 : 0;
    s.videoVol = 1;
    s.videoVolAuto = !state.myVoice;
    s.aiVoiceOff = !!state.myVoice;
    s.videoFit = "contain";
    s.autoSeg = false; s.segIndex = 0; s.segTotal = 1;
    s.videoEl = attachVideo(s);
    revokeIfUnused(oldSrc);
    renderSceneList(); updateAll(); saveProject();
    toast(`동영상(${fmtClock(dur)})을 넣었습니다${dur > 30 ? " · 앞 20초만 씁니다" : ""}`, "ok");
    return;
  }
  if (!isImageFile(file)) {
    toast("사진 또는 MP4·WebM 동영상 파일을 골라 주세요", "err");
    return;
  }
  try {
    const oldSrc = s.videoSrc;
    detachVideo(s);
    s.videoSrc = null; s.videoDur = 0; s.videoName = ""; s.videoW = 0; s.videoH = 0;
    s.imageSrc = await downscaleImage(file);
    s.kind = "image";
    s.imageFit = "contain";
    s.img = await loadImage(s.imageSrc);
    revokeIfUnused(oldSrc);
    renderSceneList(); updateAll(); saveProject();
    toast("사진을 넣었습니다", "ok");
  } catch (err) {
    toast("사진을 넣지 못했습니다: " + err.message, "err");
  }
}

function removeSceneMedia(i) {
  const s = state.scenes[i];
  if (!s) return;
  if (!((s.kind === "image" && s.imageSrc) || (s.kind === "video" && s.videoSrc))) return;
  const oldSrc = s.videoSrc;
  detachVideo(s);
  s.kind = "card";
  s.imageSrc = null; s.img = null;
  s.videoSrc = null; s.videoName = ""; s.videoDur = 0; s.videoW = 0; s.videoH = 0;
  s.videoVol = 0; s.videoFit = "contain"; s.imageFit = "contain";
  s.videoStart = 0; s.startSec = 0; s.videoLen = 0; s.autoSeg = false; s.segIndex = 0; s.segTotal = 1;
  revokeIfUnused(oldSrc);
  renderSceneList(); updateAll(); saveProject();
  toast("사진·영상을 지우고 타이틀 카드로 바꿨습니다");
}

/* ================= 음성 ================= */
async function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx({ sampleRate: 48000 });
    audioCtx.onstatechange = () => {};
  }
  if (audioCtx.state === "suspended") {
    // 사용자 조작 없이(auto 생성 직후 등) resume이 걸려 있을 수 있으므로 오래 기다리지 않습니다.
    try {
      await Promise.race([audioCtx.resume(), new Promise((r) => setTimeout(r, 800))]);
    } catch (_) { /* 무시 */ }
  }
  return audioCtx;
}

function invalidateAllAudio() {
  state.scenes.forEach((s) => { s.audio = null; s.audioDur = null; s.voiceErr = ""; });
  renderSceneList(); updateAll();
}

async function synthScene(i) {
  const s = state.scenes[i];
  if (!s || !s.narration.trim()) return null;
  if (state.myVoice) return null;   // 🎙️ 내 목소리 살리기: AI 성우 대본은 만들지 않습니다
  const ac = await ensureAudio();
  s.voiceErr = "";
  updateSceneCard(i);
  try {
    const buf = await synthesize(s.narration, { voice: state.voice, rate: state.rate, audioCtx: ac });
    if (!buf) throw new Error("음성이 비어 있습니다");
    s.audio = buf;
    s.audioDur = buf.duration;
    updateSceneCard(i);
    return buf;
  } catch (err) {
    s.voiceErr = err.message || "실패";
    s.audio = null; s.audioDur = null;
    updateSceneCard(i);
    throw err;
  }
}

async function prepareVoices(onStep, shouldStop) {
  // 🎙️ 내 목소리 살리기 모드에서는 AI 성우를 자동으로 읽지 않습니다(사용자 목소리 보호).
  if (state.myVoice) {
    if (onStep) onStep(0, 0);
    return { count: 0, fail: [] };
  }
  const targets = [];
  state.scenes.forEach((s, i) => { if (s.narration.trim() && !s.audio) targets.push(i); });
  let done = 0;
  const fail = [];
  for (const i of targets) {
    if (shouldStop && shouldStop()) break;
    try {
      await synthScene(i);
    } catch (e) {
      fail.push({ i, msg: e.message });
    }
    done++;
    if (onStep) onStep(done, targets.length);
  }
  if (onStep && !targets.length) onStep(0, 0);
  return { count: targets.length, fail };
}

async function listenScene(i) {
  const s = state.scenes[i];
  if (!s) return;
  if (state.myVoice) { toast("🎙️ 내 목소리 살리기 모드에서는 AI 성우를 재생하지 않아요"); return; }
  if (!s.narration.trim()) { toast("이 장면에는 대본이 없습니다"); return; }
  try {
    toast("음성을 준비하는 중…");
    const buf = s.audio || await synthScene(i);
    if (!buf) return;
    const ac = await ensureAudio();
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(ac.destination);
    src.start();
    toast(`음성 ${buf.duration.toFixed(1)}초 재생`, "ok");
    updateAll();
  } catch (err) {
    toast("음성을 만들지 못했습니다: " + (err.message || err), "err");
  }
}

async function testVoice() {
  const msg = $("#voice-test-msg");
  msg.textContent = "음성을 만드는 중…";
  const samples = {
    ko: "안녕하세요. 지금 이 목소리로 영상이 만들어집니다.",
    en: "Hello, this is the voice that will narrate your video.",
    ja: "こんにちは。この声で動画が作られます。",
    vi: "Xin chào, đây là giọng đọc sẽ được dùng trong video của bạn.",
    id: "Halo, ini suara yang akan digunakan dalam video Anda.",
    zh: "你好，这是将为你的视频配音的声音。",
  };
  try {
    const ac = await ensureAudio();
    const buf = await synthesize(samples[state.lang] || samples.en, { voice: state.voice, rate: state.rate, audioCtx: ac });
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(ac.destination);
    src.start();
    msg.textContent = `좋습니다. ${buf.duration.toFixed(1)}초 음성이 나왔습니다.`;
  } catch (err) {
    msg.textContent = "음성을 만들지 못했습니다: " + (err.message || err);
  }
}

/* ================= ✨ 한 줄 명령어 자동 제작 ================= */
let aiBusy = false;

function setAiStatus(msg) {
  const el = $("#ai-status");
  if (el) el.textContent = msg;
}

function setAiBusy(busy) {
  const btn = $("#btn-ai-create");
  if (btn) {
    btn.disabled = busy;
    btn.textContent = busy ? "AI가 만드는 중…" : "AI로 자동 제작";
  }
  const input = $("#ai-command");
  if (input) input.disabled = busy;
  $$("#ai-chips .ai-chip").forEach((c) => { c.disabled = busy; });
}

function resetAiUi() {
  const input = $("#ai-command");
  if (input) input.value = "";
  autoGrowAiCommand();
  setAiStatus("AI가 장면과 성우 음성을 모두 준비하면 3단계에서 바로 미리보기·영상 저장이 가능합니다.");
}

async function runAiCreate() {
  if (aiBusy || activeRun) return;
  const input = $("#ai-command");
  const cmd = (input.value || "").trim();
  if (!cmd) {
    toast("만들고 싶은 영상을 한 줄로 적어 주세요", "err");
    input.focus();
    return;
  }
  if (state.scenes.length && !confirm("지금 만든 장면을 지우고 AI가 기획한 장면으로 바꿀까요?")) return;
  aiBusy = true;
  setAiBusy(true);
  try {
    // 명령어에 "한국어로" 같은 언어 지시어가 있으면 저장된 언어 설정 대신 그 언어로 전환합니다.
    applyCommandLanguage(cmd);
    setAiStatus("✨ 무료 AI가 장면·제목·대본·배경·음악을 기획하는 중…");
    const plan = await generateVideoPlan(cmd, { lang: state.lang, ratio: state.ratio });

    state.scenes.forEach(disposeSceneMedia);
    state.brandName = plan.brandName || "";
    state.brandTag = plan.brandTag || "";
    state.bgm.style = plan.bgm || "upbeat";
    state.transition = plan.transition || "fade";
    state.presetId = null;
    state.scenes = plan.scenes.map((s) => makeScene({
      kind: "card",
      bg: s.bg,
      title: s.title,
      subtitle: s.subtitle,
      narration: s.narration,
      holdDur: 3,
    }));
    previewScene = 0;
    $$(".preset-btn").forEach((b) => b.classList.remove("is-active"));
    syncBgmUI();
    syncTransitionUI();
    renderSceneList(); updateAll(); saveProject();
    const srcTxt = plan.source === "ai" ? "무료 AI" : "스마트 템플릿";
    toast(`${srcTxt}가 장면 ${state.scenes.length}개를 만들었습니다 — 성우 음성을 준비합니다`, "ok");

    // 전 장면 성우 음성 자동 생성
    goStep(3, { silent: true });
    $("#progress-wrap").hidden = false;
    setBusyUI(true, "성우 음성 준비 중…", "prepare");
    $("#progress-bar").style.width = "0%";
    const { fail } = await prepareVoices((d, n) => {
      $("#progress-text").textContent = `성우 음성 만드는 중… ${d}/${n}`;
      $("#progress-bar").style.width = n ? ((d / n) * 100).toFixed(1) + "%" : "0%";
    });
    const ac = audioCtx;
    if (ac && ac.state === "suspended") {
      // 사용자 조작 없이도 다음 “미리보기/영상 만들기” 클릭 시 바로 소리가 나도록 미리 시도
      try { await Promise.race([ac.resume(), new Promise((r) => setTimeout(r, 400))]); } catch (_) {}
    }
    setBusyUI(false, null, "prepare");
    $("#progress-wrap").hidden = true;
    $("#progress-bar").style.width = "0%";
    updateAll();
    const n = state.scenes.length;
    if (fail.length) {
      toast(`음성 ${fail.length}개를 만들지 못했습니다 — [영상 만들기]를 누르면 다시 시도합니다`, "err");
    } else {
      toast(`✨ ${srcTxt}가 장면 ${n}개와 성우 음성을 준비했습니다! 이제 [영상 만들기]만 누르세요`, "ok");
    }
    setAiStatus(`✅ ${srcTxt} 완료 — 장면 ${n}개 · ${(LANG_BY_ID[state.lang] || LANGS[0]).name} 성우 음성 준비됨. 3단계에서 [미리보기 재생] 또는 [영상 만들기]를 누르세요.`);
  } catch (err) {
    setBusyUI(false, null, "prepare");
    $("#progress-wrap").hidden = true;
    setAiStatus("자동 제작에 실패했습니다: " + ((err && err.message) || err));
    toast("자동 제작 실패: " + ((err && err.message) || err), "err");
    console.error(err);
  } finally {
    aiBusy = false;
    setAiBusy(false);
  }
}

/* ================= 미리보기 ================= */
function scheduleRedraw() {
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(() => drawPreview(), 60);
}

let previewScene = 0;

function drawPreview() {
  const c = $("#canvas");
  const ctx = canvasCtx();
  const tl = computeTimeline(state.scenes, qrTlOpts());
  let t = 0;
  if (state.scenes.length) {
    const i = Math.min(previewScene, state.scenes.length - 1);
    t = Math.min(tl.total - 0.01, tl.starts[i] + Math.min(0.7, tl.durs[i] * 0.3));
  }
  // 동영상 장면을 미리 볼 때는 잠시 멈춰서 대표 프레임을 보여 줍니다.
  if (state.scenes.length && !activeRun) {
    const s = state.scenes[Math.min(previewScene, state.scenes.length - 1)];
    if (s && s.kind === "video" && s.videoEl && s.videoSrc) {
      const v = s.videoEl;
      const win = videoWindow(s);
      const target = win.start + Math.min(0.6, Math.max(0, win.len - 0.06));
      if (v.readyState >= 1 && !v.seeking && !v.__seekingPreview && Math.abs(v.currentTime - target) > 0.2) {
        v.__seekingPreview = true;
        try { v.currentTime = target; } catch (_) { v.__seekingPreview = false; }
        v.addEventListener("seeked", () => { v.__seekingPreview = false; if (!activeRun) drawPreview(); }, { once: true });
      }
    }
  }
  drawFrame(ctx, c.width, c.height, state.scenes, t, tl, styleOpts({ _noXf: true }));
  $("#stage-empty").hidden = state.scenes.length > 0;
}

function updateAll() {
  drawPreview();
  updateMetaUI();
}

/* 화면에 보이는 영상 길이·요약·비율 문구를 모두 같은 계산 함수(totalDuration)로 맞춥니다. */
function updateMetaUI() {
  updateSummary();
  const total = totalDuration(state.scenes, qrTlOpts());
  const n = state.scenes.length;
  $("#preview-meta").textContent = `장면 ${n}개 · ${n ? total.toFixed(1) : "0.0"}초`;
  updateSimpleUI();
}

function updateSummary() {
  const total = totalDuration(state.scenes, qrTlOpts());
  const narrated = state.scenes.filter((s) => s.narration.trim()).length;
  const ready = state.scenes.filter((s) => s.audio).length;
  const size = RATIOS[state.ratio];
  const voiceLabel = state.myVoice ? "🎙️ 내 목소리 (AI 성우 끔)" : (narrated ? `${ready}/${narrated} 준비` : "없음");
  $("#summary").innerHTML = `
    <div class="sum-item"><div class="k">화면</div><div class="v">${size.label}</div></div>
    <div class="sum-item"><div class="k">장면</div><div class="v">${state.scenes.length}개</div></div>
    <div class="sum-item"><div class="k">영상 길이</div><div class="v">${state.scenes.length ? total.toFixed(1) + "초" : "-"}</div></div>
    <div class="sum-item"><div class="k">음성</div><div class="v">${voiceLabel}</div></div>`;
}

/* ================= 렌더링(재생/녹화) ================= */
// 환경별로 먼저 시도할 녹화 형식 순서.
// 안드로이드 크롬은 video/mp4;codecs=avc1 을 지원한다고 답하면서도 captureStream 캔버스
// 비디오 프레임 인코딩에 실패해 오디오만 남기는 경우가 있어 webm(vp8/opus)을 먼저 씁니다.
function mimeCandidates() {
  if (typeof MediaRecorder === "undefined") return [];
  // 안드로이드도 MP4(H.264)를 먼저 시도합니다(실제 0.3초 녹화로 프레임이 저장되는지 확인하고,
  // 실패하면 아래 webm 후보로 자동 폴백). WebCodecs MP4는 startRender에서 이보다 먼저 시도합니다.
  const list = IS_ANDROID
    ? ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp8,opus", "video/webm", "video/webm;codecs=vp9,opus"]
    : ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  const out = [];
  for (const m of list) {
    try { if (MediaRecorder.isTypeSupported(m) && !out.includes(m)) out.push(m); } catch (_) { /* 무시 */ }
  }
  return out;
}

function pickMime() {
  if (typeof MediaRecorder === "undefined") return "";
  // probeFormat()이 실녹화로 확인한 형식이 있으면 그것을 최우선으로 씁니다.
  if (state.recordMime) {
    try { if (MediaRecorder.isTypeSupported(state.recordMime)) return state.recordMime; } catch (_) { /* 무시 */ }
  }
  const list = mimeCandidates();
  return list.length ? list[0] : "";
}

// 실제로 어떤 형식이 나오는지(브라우저가 몰래 다른 코덱을 고르기도 함)
function formatInfo(actualMime) {
  const m = String(actualMime || state.actualMime || pickMime() || "");
  const isMp4 = m.includes("mp4");
  const aac = /mp4a\.40/.test(m);
  const opus = /opus/i.test(m);
  return { mime: m, isMp4, aac, opus, ext: isMp4 ? "mp4" : "webm" };
}

function detectFormat() {
  const badge = $("#fmt-badge");
  if (typeof MediaRecorder === "undefined") {
    badge.textContent = "이 브라우저는 영상 저장 미지원";
    badge.className = "fmt-badge";
    return;
  }
  const info = formatInfo(pickMime());
  state.resultExt = info.ext;
  badge.textContent = info.isMp4 ? "MP4 · 형식 확인 중…" : "WebM 저장";
  badge.className = "fmt-badge" + (info.isMp4 ? " mp4" : "");
}

// 녹화된 blob을 실제로 열어 첫 프레임이 디코딩되는지(검은 화면이 아닌지) 확인합니다.
function blobHasVideoFrame(blob) {
  return new Promise((resolve) => {
    if (!blob || blob.size < 3072) { resolve(false); return; }
    let done = false;
    const url = URL.createObjectURL(blob);
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { v.pause(); v.removeAttribute("src"); v.load(); } catch (_) { /* 무시 */ }
      try { URL.revokeObjectURL(url); } catch (_) { /* 무시 */ }
      resolve(ok);
    };
    const inspect = () => {
      try {
        if (!v.videoWidth || !v.videoHeight) { finish(false); return; }
        const c = document.createElement("canvas");
        c.width = 32; c.height = 32;
        const cx = c.getContext("2d");
        cx.drawImage(v, 0, 0, 32, 32);
        const d = cx.getImageData(0, 0, 32, 32).data;
        let lit = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i] > 40 || d[i + 1] > 40 || d[i + 2] > 40) lit++;
        }
        finish(lit > 10);
      } catch (_) { finish(false); }
    };
    const timer = setTimeout(() => finish(false), 2200);
    v.onloadeddata = () => { if (v.readyState >= 2) inspect(); };
    v.onerror = () => finish(false);
    v.src = url;
    const pr = v.play();
    if (pr && pr.catch) pr.catch(() => {});
  });
}

// 64×64 이상 빨강/파랑 캔버스 프레임을 0.3초 실제로 녹화해 blob 크기와 비디오 디코딩을 실측합니다.
async function testRecorderMime(mime, ac) {
  const size = 96;
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const cx = c.getContext("2d");
  const paint = (el) => {
    cx.fillStyle = (Math.floor(el / 80) % 2) ? "#ff2d2d" : "#2d6bff";
    cx.fillRect(0, 0, size, size);
    cx.fillStyle = "#ffffff";
    cx.fillRect(8, 8, 24, 24);
  };
  paint(0);
  const st = c.captureStream(15);
  const dest = ac.createMediaStreamDestination();
  const osc = ac.createOscillator();
  const g = ac.createGain();
  g.gain.value = 0.0001;
  osc.connect(g); g.connect(dest); osc.start();
  const mixed = new MediaStream([...st.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const chunks = [];
  let rec = null;
  try {
    const opts = { videoBitsPerSecond: 250000 };
    if (mime) opts.mimeType = mime;
    rec = new MediaRecorder(mixed, opts);
    let gotChunk = false;
    rec.ondataavailable = (e) => { if (e.data && e.data.size) { gotChunk = true; chunks.push(e.data); } };
    const done = new Promise((res) => {
      rec.onstop = () => res("stop");
      rec.onerror = (e) => res("error:" + ((e && e.error && e.error.name) || ""));
    });
    rec.start(100);
    const t0 = performance.now();
    await new Promise((resolve) => {
      const iv = setInterval(() => {
        const el = performance.now() - t0;
        paint(el);
        // 0.3초 이상 그리되, 인코더가 차가워 첫 조각이 늦게 올 때는 최대 1초까지 기다립니다.
        if (el >= 320 && (gotChunk || el >= 1000)) { clearInterval(iv); resolve(); }
      }, 40);
    });
    try { if (rec.state !== "inactive") rec.stop(); } catch (_) { /* 무시 */ }
    const how = await Promise.race([done, new Promise((r) => setTimeout(() => r("timeout"), 2500))]);
    if (rec.state !== "inactive") { try { rec.stop(); } catch (_) { /* 무시 */ } }
    const actualMime = rec.mimeType || mime || "";
    const type = actualMime.split(";")[0] || "video/webm";
    const blob = new Blob(chunks, { type });
    if (how !== "stop" || blob.size < 3072) {
      return { ok: false, how, size: blob.size, mime: actualMime, reason: blob.size < 3072 ? "too_small" : how };
    }
    const decodable = await blobHasVideoFrame(blob);
    return { ok: decodable, how, size: blob.size, mime: actualMime, decodable };
  } catch (e) {
    return { ok: false, mime: mime || "", reason: String((e && e.message) || e) };
  } finally {
    st.getTracks().forEach((t) => { try { t.stop(); } catch (_) { /* 무시 */ } });
    try { osc.stop(); } catch (_) { /* 무시 */ }
    try { g.disconnect(); } catch (_) { /* 무시 */ }
  }
}

// 실제로 어떤 코덱이 나오는지 확인합니다. 브라우저가 "지원한다"고 답해도 실제 캔버스 프레임
// 인코딩에 실패하는 경우가 있어, 0.3초 실녹화로 blob 크기(≥3KB)와 비디오 디코딩까지 확인한 뒤
// 안 되면 다음 후보(안드로이드에서는 webm 폴백 포함)로 자동 전환합니다.
let formatProbed = false;
let formatProbePromise = null;
async function probeFormat() {
  if (formatProbed) return state.actualMime || pickMime();
  if (typeof MediaRecorder === "undefined") return "";
  if (formatProbePromise) return formatProbePromise;
  formatProbePromise = (async () => {
    const cands = mimeCandidates();
    const trials = [];
    let workingCandidate = "";
    let workingActual = "";
    try {
      const ac = await ensureAudio();
      for (const m of cands) {
        const r = await testRecorderMime(m, ac);
        trials.push({ tryMime: m, ...r });
        if (r.ok) { workingCandidate = m; workingActual = r.mime || m; break; }
      }
    } catch (_) { /* 아래에서 기본값으로 처리 */ }
    if (!workingCandidate) workingCandidate = cands[0] || "";
    if (!workingActual) workingActual = workingCandidate;
    state.recordMime = workingCandidate;
    state.actualMime = workingActual;
    state.probeTrials = trials;
    formatProbed = true;
    paintFormatBadge(workingActual);
    return workingActual;
  })();
  try { return await formatProbePromise; } finally { formatProbePromise = null; }
}

function paintFormatBadge(mime) {
  const badge = $("#fmt-badge");
  const info = formatInfo(mime);
  state.resultExt = info.ext;
  if (info.isMp4 && info.aac) { badge.textContent = "MP4 · H.264/AAC"; badge.className = "fmt-badge mp4"; }
  else if (info.isMp4) { badge.textContent = "MP4 · H.264"; badge.className = "fmt-badge mp4"; }
  else { badge.textContent = "WebM 저장"; badge.className = "fmt-badge"; }
  const hint = $("#render-hint");
  if (hint) {
    hint.textContent = info.ext === "mp4"
      ? "영상 길이만큼 실제로 재생하며 만듭니다. 20초 영상은 약 20초 걸립니다. 녹화 중에는 화면을 끄거나 다른 앱으로 이동하지 마세요."
      : "이 브라우저는 WebM으로 저장됩니다(유튜브 업로드 가능). 녹화 중에는 화면을 끄거나 다른 앱으로 이동하지 마세요. 틱톡·인스타용 MP4는 크롬 최신 버전이나 엣지에서 저장하세요.";
  }
}

/* ================= WebCodecs(H.264) + mp4-muxer → 진짜 .mp4 =================
   MediaRecorder 의 MP4 인코딩이 불안정한 안드로이드 크롬 등에서도
   캔버스 프레임을 VideoEncoder(avc1)로 직접 H.264 인코딩하고,
   소리를 AudioEncoder(AAC mp4a.40.2 우선, AAC가 없으면 Opus)로 인코딩해
   mp4-muxer 로 카톡·인스타·틱톡·유튜브에서 통하는 .mp4 파일을 만듭니다.
   지원하지 않는 환경은 기존 MediaRecorder 로 안전하게 폴백합니다. */
function wcBitrate() {
  return IS_MOBILE ? 2500000 : (state.quality === "1080" ? 8000000 : 4500000);
}

function wcSupported() {
  return typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined" &&
    typeof AudioEncoder !== "undefined" && typeof AudioData !== "undefined";
}

function avcCodecCandidates(width, height) {
  const big = Math.max(width, height) > 1280 || width * height > 1280 * 720;
  return big
    ? ["avc1.640028", "avc1.4D4028", "avc1.420028", "avc1.64002A", "avc1.4D402A", "avc1.42002A"]
    : ["avc1.42001f", "avc1.4D401f", "avc1.64001f", "avc1.42001E", "avc1.4D401E", "avc1.64001E"];
}

/* 실제로 3프레임을 인코딩해 H.264 키프레임 + avcC 설명이 나오는지 실측 */
function testAvcEncode(config) {
  return new Promise((resolve) => {
    let done = false, gotKey = false, gotDesc = false, enc = null;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { if (enc && enc.state !== "closed") enc.close(); } catch (_) { /* 무시 */ }
      resolve(ok);
    };
    let timer = 0;
    try {
      enc = new VideoEncoder({
        output: (chunk, meta) => {
          if (chunk && chunk.type === "key") gotKey = true;
          if (meta && meta.decoderConfig && meta.decoderConfig.description) gotDesc = true;
        },
        error: () => finish(false),
      });
      enc.configure(config);
    } catch (_) { finish(false); return; }
    timer = setTimeout(() => finish(gotKey && gotDesc), 4000);
    try {
      const c = document.createElement("canvas");
      c.width = config.width; c.height = config.height;
      const cx = c.getContext("2d");
      cx.fillStyle = "#2f6bff"; cx.fillRect(0, 0, c.width, c.height);
      cx.fillStyle = "#ffffff"; cx.fillRect(0, 0, c.width / 2, c.height / 2);
      for (let i = 0; i < 3; i++) {
        const f = new VideoFrame(c, { timestamp: i * 33333, duration: 33333 });
        enc.encode(f, { keyFrame: i === 0 });
        f.close();
      }
      enc.flush().then(() => finish(gotKey && gotDesc)).catch(() => finish(false));
    } catch (_) { finish(false); }
  });
}

/* 실제로 소리를 인코딩해 청크 + decoderConfig 설명이 나오는지 실측 */
function testAudioEncode(config) {
  return new Promise((resolve) => {
    let done = false, gotChunk = false, gotDesc = false, enc = null;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { if (enc && enc.state !== "closed") enc.close(); } catch (_) { /* 무시 */ }
      resolve(ok);
    };
    let timer = 0;
    try {
      enc = new AudioEncoder({
        output: (chunk, meta) => {
          if (chunk && chunk.byteLength) gotChunk = true;
          if (meta && meta.decoderConfig && meta.decoderConfig.description) gotDesc = true;
        },
        error: () => finish(false),
      });
      enc.configure(config);
    } catch (_) { finish(false); return; }
    timer = setTimeout(() => finish(gotChunk && gotDesc), 3000);
    try {
      const n = 24000; // 0.5초
      const data = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { const v = Math.sin(i * 0.06) * 0.15; data[i] = v; data[n + i] = v; }
      const ad = new AudioData({ format: "f32-planar", sampleRate: config.sampleRate, numberOfFrames: n, numberOfChannels: 2, timestamp: 0, data });
      enc.encode(ad);
      ad.close();
      enc.flush().then(() => finish(gotChunk && gotDesc)).catch(() => finish(false));
    } catch (_) { finish(false); }
  });
}

const wcProbe = { key: "", promise: null, video: null, audio: null };

async function probeWebCodecs() {
  if (!wcSupported()) return { video: null, audio: null };
  const size = canvasSize();
  const key = `${size.w}x${size.h}:${state.quality}`;
  if (wcProbe.key === key && wcProbe.promise) return wcProbe.promise;
  wcProbe.key = key; wcProbe.video = null; wcProbe.audio = null;
  wcProbe.promise = (async () => {
    let video = null;
    const bitrate = wcBitrate();
    for (const codec of avcCodecCandidates(size.w, size.h)) {
      const config = { codec, width: size.w, height: size.h, bitrate, framerate: 30, avc: { format: "avc" } };
      let sup = null;
      try { sup = await VideoEncoder.isConfigSupported(config); } catch (_) { sup = null; }
      if (!sup || !sup.supported) continue;
      if (await testAvcEncode(config)) { video = { codec, config }; break; }
    }
    let audio = null;
    if (video) {
      const cands = [
        { codec: "mp4a.40.2", mux: "aac", bitrate: 128000 },
        { codec: "opus", mux: "opus", bitrate: 128000 },
      ];
      for (const cnd of cands) {
        const config = { codec: cnd.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: cnd.bitrate };
        let sup = null;
        try { sup = await AudioEncoder.isConfigSupported(config); } catch (_) { sup = null; }
        if (!sup || !sup.supported) continue;
        if (await testAudioEncode(config)) { audio = { ...cnd, config }; break; }
      }
    }
    wcProbe.video = video;
    wcProbe.audio = audio;
    return { video, audio };
  })();
  try { return await wcProbe.promise; } catch (_) { return { video: null, audio: null }; }
}

/* 배지 표시용 빠른 지원 확인(실제 인코딩 실측은 [영상 만들기] 때) */
async function quickWebCodecsBadge() {
  if (!wcSupported()) return null;
  const size = canvasSize();
  const key = `${size.w}x${size.h}:${state.quality}`;
  if (wcProbe.key === key && wcProbe.promise) {
    const r = await wcProbe.promise;
    return r && r.video && r.audio ? { aac: r.audio.mux === "aac" } : null;
  }
  try {
    for (const codec of avcCodecCandidates(size.w, size.h)) {
      const sup = await VideoEncoder.isConfigSupported({ codec, width: size.w, height: size.h, bitrate: wcBitrate(), framerate: 30, avc: { format: "avc" } });
      if (sup && sup.supported) {
        for (const [c, mux] of [["mp4a.40.2", "aac"], ["opus", "opus"]]) {
          const asup = await AudioEncoder.isConfigSupported({ codec: c, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });
          if (asup && asup.supported) return { aac: mux === "aac" };
        }
        break;
      }
    }
  } catch (_) { /* 무시 */ }
  return null;
}

function paintFormatBadgeForPath(path) {
  const badge = $("#fmt-badge");
  if (!badge) return;
  if (path && path.kind === "webcodecs") {
    const aac = !!(path.audio && path.audio.mux === "aac");
    state.resultExt = "mp4";
    badge.textContent = aac ? "MP4 · H.264/AAC" : "MP4 · H.264+Opus";
    badge.className = "fmt-badge mp4";
    const hint = $("#render-hint");
    if (hint) hint.textContent = "영상 길이만큼 실제로 재생하며 만듭니다. 20초 영상은 약 20초 걸립니다. 녹화 중에는 화면을 끄거나 다른 앱으로 이동하지 마세요.";
    return;
  }
  paintFormatBadge(state.actualMime || pickMime());
}

async function refreshFormatBadge() {
  try { await probeFormat(); } catch (_) { /* 무시 */ }
  try {
    const q = await quickWebCodecsBadge();
    if (q) { paintFormatBadgeForPath({ kind: "webcodecs", audio: { mux: q.aac ? "aac" : "opus" } }); return; }
  } catch (_) { /* 무시 */ }
  paintFormatBadge(state.actualMime || pickMime());
}

/* ---------- WebCodecs 녹화용 PCM 캡처 (AudioWorklet) ---------- */
let pcmWorkletPromise = null;
function ensurePcmWorklet(ac) {
  if (!ac || !ac.audioWorklet) return Promise.resolve(false);
  if (!pcmWorkletPromise) {
    let url;
    try { url = new URL("./pcm-tap-worklet.js?v=29", import.meta.url).href; } catch (_) { return Promise.resolve(false); }
    pcmWorkletPromise = ac.audioWorklet.addModule(url).then(() => true).catch((e) => {
      console.warn("PCM worklet 로드 실패", e);
      pcmWorkletPromise = null;
      return false;
    });
  }
  return pcmWorkletPromise;
}

function attachPcmTap(ac, master, startAt, endAt) {
  try {
    const node = new AudioWorkletNode(ac, "pcm-tap", {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit",
    });
    const mute = ac.createGain();
    mute.gain.value = 0;
    master.connect(node);
    node.connect(mute);
    mute.connect(ac.destination);
    const chunks = [];
    node.port.onmessage = (e) => { if (e.data && e.data.l) chunks.push(e.data); };
    node.port.postMessage({ startAt, endAt });
    return { node, mute, chunks };
  } catch (e) {
    console.warn("PCM tap 연결 실패", e);
    return null;
  }
}

async function getBgmBuffer(sampleRate) {
  const style = state.bgm.style;
  if (style === "none") return null;
  const key = style + "@" + sampleRate;
  if (bgmCache.has(key)) return bgmCache.get(key);
  const buf = await buildBgmBuffer(style, sampleRate);
  bgmCache.set(key, buf);
  return buf;
}

function waitVideoReady(v, ms = 5000) {
  return new Promise((resolve) => {
    if (!v || v.readyState >= 2) { resolve(!!v); return; }
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      v.removeEventListener("loadeddata", onOk);
      v.removeEventListener("error", onErr);
      resolve(ok);
    };
    const onOk = () => finish(true);
    const onErr = () => finish(false);
    const timer = setTimeout(() => finish(false), ms);
    v.addEventListener("loadeddata", onOk);
    v.addEventListener("error", onErr);
  });
}

function bindVideoAudio(s, ac, master) {
  const v = s.videoEl;
  if (!v) return null;
  let entry = videoAudio.get(v);
  if (!entry) {
    try {
      const source = ac.createMediaElementSource(v);
      const gain = ac.createGain();
      gain.gain.value = 0;
      source.connect(gain);
      entry = { source, gain };
      videoAudio.set(v, entry);
    } catch (_) { return null; }
  }
  try { entry.gain.disconnect(); } catch (_) {}
  entry.gain.connect(master);
  entry.gain.gain.value = Math.max(0, Math.min(1, Number(s.videoVol) || 0));
  v.muted = false;
  v.volume = 1;
  return entry;
}

/* ---------- WebCodecs H.264 + mp4-muxer 녹화기 ----------
   매 프레임(최대 30fps) 캔버스를 VideoFrame으로 VideoEncoder(avc1)에 넣고,
   AudioWorklet으로 캡처한 합성 오디오를 AudioEncoder(AAC 또는 Opus)로 인코딩해
   mp4-muxer로 하나의 .mp4 파일로 묶습니다. */
function createWebCodecsRecorder({ ac, canvas, tl, path, bitrate, master, startAt, endAt }) {
  const W = canvas.width, H = canvas.height;
  const sampleRate = ac.sampleRate;
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: "avc", width: W, height: H, frameRate: 30 },
    audio: { codec: path.audio.mux, numberOfChannels: 2, sampleRate },
    fastStart: "in-memory",
    firstTimestampBehavior: "cross-track-offset",
  });
  let error = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      try { muxer.addVideoChunk(chunk, meta); } catch (e) { error = error || (e && e.message) || "muxer_video"; }
    },
    error: (e) => { error = error || (e && e.message) || "video_encoder"; },
  });
  videoEncoder.configure({ ...path.video, codec: path.codec, width: W, height: H, bitrate, framerate: 30, avc: { format: "avc" } });
  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => {
      try { muxer.addAudioChunk(chunk, meta); } catch (e) { error = error || (e && e.message) || "muxer_audio"; }
    },
    error: (e) => { error = error || (e && e.message) || "audio_encoder"; },
  });
  audioEncoder.configure({ codec: path.audio.codec, sampleRate, numberOfChannels: 2, bitrate: path.audio.bitrate || 128000 });

  const tap = attachPcmTap(ac, master, startAt, endAt);
  let frameCount = 0;
  let lastTs = -1;
  let lastEncAt = -1e9;

  const addFrame = (t) => {
    if (videoEncoder.state !== "configured") return;
    const ts = Math.max(0, Math.round(t * 1e6));
    if (frameCount > 0 && ts <= lastTs) return;
    if (frameCount > 0 && ts - lastEncAt < 30000) return;            // 최대 약 30fps
    if (videoEncoder.encodeQueueSize > 8) return;                     // 인코더가 밀리면 프레임을 건너뜀
    try {
      const vf = new VideoFrame(canvas, { timestamp: ts, duration: 33333 });
      videoEncoder.encode(vf, { keyFrame: frameCount === 0 || frameCount % 60 === 0 });
      vf.close();
      frameCount++;
      lastTs = ts;
      lastEncAt = ts;
    } catch (e) { error = error || (e && e.message) || "video_frame"; }
  };

  const finish = async (cancelled) => {
    try { if (tap) tap.node.port.postMessage({ flush: true }); } catch (_) { /* 무시 */ }
    if (tap) await new Promise((r) => setTimeout(r, 220));   // worklet의 마지막 음성 조각 도착 대기
    if (tap) {
      try { master.disconnect(tap.node); } catch (_) { /* 무시 */ }
      try { tap.node.disconnect(); } catch (_) { /* 무시 */ }
      try { tap.mute.disconnect(); } catch (_) { /* 무시 */ }
    }
    if (cancelled) {
      try { videoEncoder.close(); } catch (_) { /* 무시 */ }
      try { audioEncoder.close(); } catch (_) { /* 무시 */ }
      return null;
    }
    try {
      // 캡처한 PCM → planar Float32 → AudioData → AAC/Opus 인코딩
      const want = Math.max(1, Math.round(tl.total * sampleRate));
      const L = new Float32Array(want), R = new Float32Array(want);
      let off = 0;
      if (tap) {
        for (const c of tap.chunks) {
          if (off >= want) break;
          const take = Math.min(c.l.length, want - off);
          if (take <= 0) continue;
          L.set(take === c.l.length ? c.l : c.l.subarray(0, take), off);
          R.set(take === c.r.length ? c.r : c.r.subarray(0, take), off);
          off += take;
        }
      }
      const CH = 48000;
      for (let o = 0; o < want; o += CH) {
        const len = Math.min(CH, want - o);
        const data = new Float32Array(len * 2);
        data.set(L.subarray(o, o + len), 0);
        data.set(R.subarray(o, o + len), len);
        const ad = new AudioData({ format: "f32-planar", sampleRate, numberOfFrames: len, numberOfChannels: 2, timestamp: Math.round(o * 1e6 / sampleRate), data });
        audioEncoder.encode(ad);
        ad.close();
      }
      await audioEncoder.flush();
      await videoEncoder.flush();
      if (error) throw new Error(String(error));
      try { if (videoEncoder.state !== "closed") videoEncoder.close(); } catch (_) { /* 무시 */ }
      try { if (audioEncoder.state !== "closed") audioEncoder.close(); } catch (_) { /* 무시 */ }
      muxer.finalize();
      const buf = target.buffer;
      if (!buf || buf.byteLength < 1024) throw new Error("빈 MP4");
      return new Blob([buf], { type: "video/mp4" });
    } catch (e) {
      try { if (videoEncoder.state !== "closed") videoEncoder.close(); } catch (_) { /* 무시 */ }
      try { if (audioEncoder.state !== "closed") audioEncoder.close(); } catch (_) { /* 무시 */ }
      throw e;
    }
  };

  return { addFrame, finish, get error() { return error; } };
}

async function runTimeline({ mode, onProgress }) {
  const ac = await ensureAudio();
  const scenes = state.scenes;
  const tl = computeTimeline(scenes, qrTlOpts());
  const renderOpts = styleOpts();

  // WebCodecs 녹화면 PCM 캡처 worklet 모듈을 먼저 준비합니다(t0 계산 전).
  if (mode === "record" && state.recordPath && state.recordPath.kind === "webcodecs") {
    try { await ensurePcmWorklet(ac); } catch (_) { /* 무시 */ }
  }

  // 동영상 장면이 첫 프레임부터 바로 재생되도록 미리 준비합니다.
  const videoScenes = scenes.filter((s) => s.kind === "video" && s.videoEl && s.videoSrc);
  if (videoScenes.length) {
    // 모바일 브라우저가 동영상을 전체 화면 플레이어로 가로채지 않고 캔버스에 계속 그릴 수 있게 합니다.
    videoScenes.forEach((s) => {
      try {
        s.videoEl.playsInline = true;
        s.videoEl.setAttribute("playsinline", "");
        s.videoEl.setAttribute("webkit-playsinline", "");
      } catch (_) { /* 무시 */ }
    });
    await Promise.all(videoScenes.map((s) => waitVideoReady(s.videoEl, 5000)));
  }

  setupCanvasCanvasElement();
  const c = $("#canvas");
  const ctx = canvasCtx();

  // 매 프레임 현재 캔버스 크기를 다시 읽고, 전체를 지운 뒤 그립니다.
  // (재생 도중 9:16 ↔ 16:9로 바꿔도 새 크기로 전체 프레임이 즉시 그려져 잔상이 남지 않습니다)
  const drawNow = (t) => {
    const W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    drawFrame(ctx, W, H, scenes, t, tl, renderOpts);
  };
  drawNow(LEAD_IN + 0.02);

  const master = ac.createGain();
  master.gain.value = 1;
  master.connect(ac.destination);
  const dest = ac.createMediaStreamDestination();
  master.connect(dest);
  const voiceGain = ac.createGain();
  voiceGain.gain.value = 1;
  voiceGain.connect(master);
  const bgmGain = ac.createGain();
  bgmGain.gain.value = 0;
  bgmGain.connect(master);

  // 동영상 원본 소리: 장면별 볼륨(기본 0=무음)을 gain으로 제어하고 master로 합칩니다.
  videoScenes.forEach((s) => bindVideoAudio(s, ac, master));

  const t0 = ac.currentTime + 0.35;
  const sources = [];

  // 배경음악
  if (state.bgm.style !== "none" && state.bgm.volume > 0) {
    const buf = await getBgmBuffer(ac.sampleRate);
    if (buf) {
      const src = ac.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const vol = state.bgm.volume;
      const g = bgmGain.gain;
      g.setValueAtTime(0.0001, t0);
      g.linearRampToValueAtTime(vol, t0 + 0.7);
      scenes.forEach((s, i) => {
        if (state.myVoice) return;   // 🎙️ 내 목소리 모드: AI 성우가 없으므로 덕킹하지 않고 12% 그대로 유지
        if (!s.audio || !s.audioDur) return;
        const st = t0 + tl.starts[i] + 0.16;
        g.setValueAtTime(vol, Math.max(t0, st - 0.12));
        g.linearRampToValueAtTime(vol * 0.34, st + 0.1);
        g.setValueAtTime(vol * 0.34, st + s.audioDur);
        g.linearRampToValueAtTime(vol, st + s.audioDur + 0.5);
      });
      g.setValueAtTime(vol, t0 + tl.total - 0.6);
      g.linearRampToValueAtTime(0.0001, t0 + tl.total);
      src.connect(bgmGain);
      src.start(t0);
      src.stop(t0 + tl.total + 0.1);
      sources.push(src);
    }
  }

  // 목소리 (🎙️ 내 목소리 살리기 모드에서는 AI 성우를 재생하지 않습니다)
  if (!state.myVoice) scenes.forEach((s, i) => {
    if (!s.audio) return;
    const src = ac.createBufferSource();
    src.buffer = s.audio;
    src.connect(voiceGain);
    src.start(t0 + tl.starts[i] + 0.16);
    sources.push(src);
  });

  let rec = null;
  const chunks = [];
  let videoTrack = null;
  let wcRec = null;

  if (mode === "record" && state.recordPath && state.recordPath.kind === "webcodecs" && wcSupported()) {
    try {
      wcRec = createWebCodecsRecorder({
        ac, canvas: c, tl, path: state.recordPath,
        bitrate: wcBitrate(), master, startAt: t0, endAt: t0 + tl.total + 0.08,
      });
    } catch (e) {
      console.warn("WebCodecs 준비 실패 → MediaRecorder", e);
      wcRec = null;
    }
  }

  if (mode === "record" && !wcRec) {
    const stream = c.captureStream(30);
    videoTrack = stream.getVideoTracks()[0];
    const mixed = new MediaStream();
    if (videoTrack) mixed.addTrack(videoTrack);
    dest.stream.getAudioTracks().forEach((tr) => mixed.addTrack(tr));
    const mime = pickMime();
    // 모바일은 하드웨어 인코더가 멈추지 않도록 720p·2.5Mbps로 낮춥니다.
    const videoBitrate = wcBitrate();
    const opts = {
      videoBitsPerSecond: videoBitrate,
      audioBitsPerSecond: 128000,
    };
    if (mime) opts.mimeType = mime;
    rec = new MediaRecorder(mixed, opts);
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.start(400);
  }

  let recError = null;
  if (rec) rec.onerror = (e) => { recError = (e && e.error && e.error.name) || "recorder_error"; };

  return new Promise((resolve) => {
    let stopped = false;
    let raf = 0;
    let rafFallback = 0;
    let watchdog = 0;
    let lastWatchdogArm = 0;

    // 비율 전환 직후처럼 외부에서 즉시 다시 그려야 할 때, 재생 위치를 유지한 채 현재 프레임을 다시 그립니다.
    const redrawNow = () => {
      if (stopped) return;
      const now = ac.currentTime - t0;
      const t = Math.max(0, Math.min(tl.total, now));
      drawNow(t);
    };

    const pauseVideos = () => {
      videoScenes.forEach((s) => {
        const v = s.videoEl;
        if (!v) return;
        try { v.pause(); } catch (_) {}
      });
    };
    let curVideo = null;

    const cleanup = () => {
      cancelAnimationFrame(raf);
      clearTimeout(rafFallback);
      clearTimeout(watchdog);
      sources.forEach((s) => { try { s.stop(); } catch (_) {} });
      pauseVideos();
      try { bgmGain.disconnect(); } catch (_) {}
      try { voiceGain.disconnect(); } catch (_) {}
    };

    const finish = async (cancelled) => {
      if (stopped) return;
      stopped = true;
      cleanup();
      let blob = null;
      if (wcRec) {
        try {
          blob = await wcRec.finish(cancelled);
          if (!cancelled && blob) {
            const am = state.recordPath && state.recordPath.audio && state.recordPath.audio.mux === "aac" ? "mp4a.40.2" : "opus";
            state.resultMime = `video/mp4;codecs=avc1,${am}`;
          }
        } catch (e) {
          recError = "wc: " + ((e && e.message) || e);
          blob = null;
        }
      }
      if (rec) {
        const done = new Promise((res) => {
          rec.onstop = () => res("stop");
          rec.onerror = () => res("error");
        });
        try {
          if (rec.state !== "inactive") rec.stop();
        } catch (_) { /* 이미 멈춤 */ }
        const how = await Promise.race([done, new Promise((r) => setTimeout(() => r("timeout"), 8000))]);
        if (how === "timeout") recError = recError || "stop_timeout";
        if (videoTrack) { try { videoTrack.stop(); } catch (_) {} }
        if (!cancelled && chunks.length) {
          const type = (rec.mimeType || "").split(";")[0] || "video/mp4";
          blob = new Blob(chunks, { type });
          state.resultMime = rec.mimeType || state.actualMime || type;
        }
      }
      try { master.disconnect(); } catch (_) {}
      resolve({ blob, cancelled, error: recError });
    };

    // 화면이 백그라운드로 가거나 멈춰서 requestAnimationFrame이 8초 넘게 안 돌 때만 종료합니다.
    // (느린 기기에서 그리기가 잠깐 느려지는 것만으로 영상이 잘리지 않도록 매번 되감습니다)
    const armWatchdog = (force) => {
      const pn = performance.now();
      if (!force && pn - lastWatchdogArm < 1000) return;
      lastWatchdogArm = pn;
      clearTimeout(watchdog);
      watchdog = setTimeout(() => { if (!stopped) finish(false); }, 8000);
    };

    const tick = () => {
      if (stopped) return;
      armWatchdog(false);
      const now = ac.currentTime - t0;
      const t = Math.max(0, Math.min(tl.total, now));

      // 동영상 장면 재생 동기화 (타임라인 시계에 맞춰 재생·반복·드리프트 보정)
      if (videoScenes.length) {
        let actIdx = 0;
        for (let i = 0; i < scenes.length; i++) if (t >= tl.starts[i]) actIdx = i;
        const actScene = scenes[actIdx];
        const wantV = (now >= tl.starts[actIdx] - 0.02 && actScene.kind === "video" && actScene.videoEl && actScene.videoSrc) ? actScene : null;
        if (curVideo !== wantV) {
          if (curVideo && curVideo.videoEl) { try { curVideo.videoEl.pause(); } catch (_) {} }
          curVideo = wantV;
          if (wantV) {
            const v = wantV.videoEl;
            const local = Math.max(0, t - tl.starts[actIdx]);
            const { start, len } = videoWindow(wantV);
            try { v.currentTime = start + (len > 0.05 ? (local % len) : 0); } catch (_) {}
            const pr = v.play();
            if (pr && pr.catch) pr.catch(() => {});
          }
        } else if (curVideo) {
          const v = curVideo.videoEl;
          const local = Math.max(0, t - tl.starts[actIdx]);
          const { start, len } = videoWindow(curVideo);
          if (v.paused && now < tl.total) { const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); }
          if (len > 0.15 && !v.seeking && (v.currentTime >= start + len - 0.03 || v.currentTime < start - 0.08)) {
            // 잘라 쓴 구간 끝에 오면 시작 지점으로 되감아 반복합니다.
            try { v.currentTime = start + (local % len); } catch (_) {}
          } else if (len > 0.5 && !v.paused && !v.seeking) {
            const expect = start + (local % len);
            let diff = Math.abs(v.currentTime - expect);
            if (diff > len / 2) diff = len - diff;
            if (diff > 0.9) { try { v.currentTime = expect; } catch (_) {} }
          }
        }
      }

      drawNow(t);
      if (wcRec) wcRec.addFrame(t);
      if (onProgress) onProgress(Math.max(0, Math.min(1, now / tl.total)), Math.max(0, now), tl.total);
      if (now >= tl.total + 0.05) { finish(false); return; }
      if (recError || (wcRec && wcRec.error)) { finish(false); return; }
      scheduleNext();
    };
    // requestAnimationFrame이 멈추거나 아주 느려지는 모바일 환경에서도 120ms 안에 다음 프레임을 그려
    // (초당 약 8프레임) 녹화가 끊기지 않게 합니다. 평소에는 rAF가 먼저 실행되고 대체 타이머는 취소됩니다.
    const scheduleNext = () => {
      if (stopped) return;
      cancelAnimationFrame(raf);
      clearTimeout(rafFallback);
      let fired = false;
      const run = () => {
        if (fired || stopped) return;
        fired = true;
        cancelAnimationFrame(raf);
        clearTimeout(rafFallback);
        tick();
      };
      raf = requestAnimationFrame(run);
      rafFallback = setTimeout(run, 120);
    };
    scheduleNext();
    armWatchdog(true);

    activeRun = { mode, cancel: () => finish(true), redraw: redrawNow };
  }).finally(() => { activeRun = null; });
}

/* busy UI — mode: "preview"(미리보기) · "record"(MP4 내보내기) · "prepare"(준비)
   미리보기 중에는 미리보기 버튼만 ⏹ 미리보기 멈춤으로 바뀌고,
   3번 [영상 만들기]는 실제 내보내기(record·prepare) 때만 '만드는 중…'이 됩니다. */
function setBusyUI(busy, label, mode = "record") {
  const isPreview = !!busy && mode === "preview";
  const isRecord = !!busy && mode === "record";
  const isPrepare = !!busy && mode === "prepare";
  const anyBusy = isPreview || isRecord || isPrepare;

  // 세부 편집 3단계 버튼
  const bp = $("#btn-preview");
  if (bp) {
    bp.textContent = isPreview ? "⏹ 미리보기 멈춤" : "미리보기 재생";
    bp.classList.toggle("is-playing", isPreview);
    bp.disabled = isRecord || isPrepare;
  }
  const br = $("#btn-render");
  if (br) {
    br.textContent = isRecord ? "⏳ 만드는 중…" : "영상 만들기";
    br.disabled = isRecord || isPrepare;
  }
  const bs = $("#btn-stop");
  if (bs) bs.hidden = !isRecord;
  const dot = $("#live-dot");
  if (dot) dot.classList.toggle("busy", anyBusy);
  const pw = $("#progress-wrap");
  if (pw) pw.hidden = !anyBusy;
  // 녹화 중에는 화면을 끄거나 다른 앱으로 이동하지 말라는 안내를 세 곳(상세·간단·미리보기)에 함께 보여 줍니다.
  ["#rec-notice", "#s-rec-notice", "#pv-rec-notice"].forEach((sel) => {
    const el = $(sel);
    if (el) el.hidden = !isRecord;
  });
  if (label) {
    const pt = $("#progress-text"); if (pt) pt.textContent = label;
  }

  // 미리보기 카드의 ▶ 미리보기 버튼 — 미리보기 중에만 ⏹ 멈춤으로 바뀝니다.
  const inline = $("#btn-play-inline");
  if (inline) {
    inline.textContent = isPreview ? "⏹ 미리보기 멈춤" : "▶ 미리보기";
    inline.classList.toggle("is-playing", isPreview);
    inline.disabled = isRecord || isPrepare;
  }

  // 초간단 모드 3번 [영상 만들기] — 실제 내보내기 때만 '만드는 중…' + 비활성화
  const sm = $("#s-make");
  if (sm) {
    sm.disabled = isRecord || isPrepare;
    sm.textContent = (isRecord || isPrepare) ? "🎬 만드는 중…" : makeLabel();
  }
  const sw = $("#s-progress-wrap");
  if (sw) sw.hidden = !anyBusy;
  if (label) {
    const st = $("#s-progress-text"); if (st) st.textContent = label;
  }
  const pv = $("#pv-progress");
  if (pv) pv.hidden = !anyBusy;
  if (label) {
    const pn = $("#pv-note"); if (pn) pn.textContent = label;
  }
  if (anyBusy) {
    const bar = $("#progress-bar"); if (bar) bar.style.width = "0%";
    const sb = $("#s-progress-bar"); if (sb) sb.style.width = "0%";
    const pf = $("#pv-bar-fill"); if (pf) pf.style.width = "0%";
    const pp = $("#pv-pct"); if (pp) pp.textContent = "0%";
    const pt = $("#progress-time"); if (pt) pt.textContent = "";
    const st2 = $("#s-progress-time"); if (st2) st2.textContent = "";
  }
}

/* 진행률을 상세 화면·초간단 화면·미리보기 세 곳에 함께 표시합니다. */
function paintProgress(p, t, total) {
  const pct = (Math.max(0, Math.min(1, Number(p) || 0)) * 100).toFixed(1);
  const time = `${(Number(t) || 0).toFixed(1)} / ${(Number(total) || 0).toFixed(1)}초`;
  const bar = $("#progress-bar"); if (bar) bar.style.width = pct + "%";
  const pt = $("#progress-time"); if (pt) pt.textContent = time;
  const sb = $("#s-progress-bar"); if (sb) sb.style.width = pct + "%";
  const stime = $("#s-progress-time"); if (stime) stime.textContent = time;
  const pf = $("#pv-bar-fill"); if (pf) pf.style.width = pct + "%";
  const pp = $("#pv-pct"); if (pp) pp.textContent = Math.round((Number(p) || 0) * 100) + "%";
}

/* 미리보기 실행 상태 — 재생 버튼 하나만 문구가 바뀌고, stopPreview()는 진행 중인 미리보기를 멈춥니다. */
let previewRunning = false;
let previewCancelRequested = false;
let previewEndResolvers = [];

function waitPreviewEnd() {
  if (!previewRunning) return Promise.resolve();
  return new Promise((resolve) => previewEndResolvers.push(resolve));
}

function stopPreview() {
  if (!previewRunning) return;
  previewCancelRequested = true;
  if (activeRun && activeRun.mode === "preview") {
    try { activeRun.cancel(); } catch (_) {}
  }
}

async function previewPlayback() {
  if (!state.scenes.length) { toast("먼저 장면을 만들어 주세요"); return; }
  if (previewRunning || (activeRun && activeRun.mode === "record")) return;
  previewRunning = true;
  previewCancelRequested = false;
  let cancelled = false;
  try {
    setBusyUI(true, "음성 준비 중…", "preview");
    const { fail } = await prepareVoices((d, n) => {
      if (!n) return;
      const txt = `음성 준비 중… ${d}/${n}`;
      const pt = $("#progress-text"); if (pt) pt.textContent = txt;
      const st = $("#s-progress-text"); if (st) st.textContent = txt;
      const pn = $("#pv-note"); if (pn) pn.textContent = txt;
    }, () => previewCancelRequested);
    if (previewCancelRequested) {
      cancelled = true;
    } else {
      if (fail.length) toast(`음성 ${fail.length}개를 만들지 못했습니다 (나머지로 재생)`, "err");
      updateAll();
      setBusyUI(true, "미리보기 재생 중…", "preview");
      const res = await runTimeline({
        mode: "preview",
        onProgress: (p, t, total) => { paintProgress(p, t, total); },
      });
      cancelled = !!res.cancelled;
    }
  } catch (err) {
    toast("미리보기 실패: " + (err.message || err), "err");
    console.error(err);
  } finally {
    previewRunning = false;
    previewCancelRequested = false;
    setBusyUI(false, null, "preview");
    const bar = $("#progress-bar"); if (bar) bar.style.width = "0%";
    const pt = $("#progress-text"); if (pt) pt.textContent = cancelled ? "미리보기를 멈췄습니다" : "미리보기 끝";
    const pw = $("#progress-wrap"); if (pw) pw.hidden = false;
    setTimeout(() => { if (!activeRun && !previewRunning) { const w = $("#progress-wrap"); if (w) w.hidden = true; } }, 2500);
    updateAll();
    previewEndResolvers.splice(0).forEach((r) => r());
  }
}

async function startRender() {
  if (!state.scenes.length) { toast("먼저 장면을 만들어 주세요"); return; }
  if (typeof MediaRecorder === "undefined" && !wcSupported()) {
    toast("이 브라우저는 영상 저장을 지원하지 않습니다. 크롬 최신 버전을 써 주세요.", "err");
    return;
  }
  // 미리보기가 재생 중이면 먼저 멈추고, 완전히 끝난 뒤 이어서 내보내기를 시작합니다.
  if (previewRunning) {
    stopPreview();
    await waitPreviewEnd();
  }
  if (activeRun) return;

  $("#result-card").hidden = true;
  state.resultMime = "";
  try {
    setBusyUI(true, "녹화 준비 중…", "record");
    // 1순위: WebCodecs(H.264) + mp4-muxer → 진짜 MP4 (H.264 + AAC, AAC가 없는 기기는 H.264 + Opus)
    //   · 실제 3프레임/0.5초 오디오를 인코딩해 보고 되는 기기에서만 사용합니다.
    let path = { kind: "mediarecorder" };
    try {
      const wc = await probeWebCodecs();
      if (wc && wc.video && wc.audio) {
        path = { kind: "webcodecs", video: wc.video.config, codec: wc.video.codec, audio: wc.audio };
      }
    } catch (e) { console.warn("WebCodecs 확인 실패 → MediaRecorder", e); }
    if (path.kind !== "webcodecs") {
      // 2순위: 기존 MediaRecorder — 이 기기에서 비디오 프레임이 실제로 저장되는 형식(코덱)을 먼저 실측합니다.
      // (안드로이드 크롬에서 MP4가 지원된다고 답해도 실제로는 오디오만 저장되는 경우를 webm으로 자동 폴백)
      try { await probeFormat(); } catch (_) { /* 무시 */ }
    }
    state.recordPath = path;
    paintFormatBadgeForPath(path);
    setBusyUI(true, "음성 준비 중…", "record");
    const { fail } = await prepareVoices((d, n) => {
      if (!n) return;
      const txt = `음성 준비 중… ${d}/${n}`;
      const pt = $("#progress-text"); if (pt) pt.textContent = txt;
      const st = $("#s-progress-text"); if (st) st.textContent = txt;
      const pn = $("#pv-note"); if (pn) pn.textContent = txt;
    });
    if (fail.length) toast(`음성 ${fail.length}개 실패 — 그 장면은 무음으로 만듭니다`, "err");
    updateAll();

    const totalSec = totalDuration(state.scenes, qrTlOpts());
    setBusyUI(true, `영상 만드는 중… ${totalSec.toFixed(0)}초짜리`, "record");
    let result = await runTimeline({
      mode: "record",
      onProgress: (p, t, tot) => {
        paintProgress(p, t, tot);
      },
    });
    // WebCodecs 경로가 도중에 실패하면 기존 MediaRecorder 로 한 번 더 안전하게 시도합니다.
    if (!result.cancelled && !result.blob && result.error && path.kind === "webcodecs") {
      console.warn("WebCodecs 실패 → MediaRecorder 재시도:", result.error);
      try { await probeFormat(); } catch (_) { /* 무시 */ }
      state.recordPath = { kind: "mediarecorder" };
      paintFormatBadgeForPath(state.recordPath);
      setBusyUI(true, `다른 방식으로 다시 만드는 중… ${totalSec.toFixed(0)}초짜리`, "record");
      result = await runTimeline({
        mode: "record",
        onProgress: (p, t, tot) => {
          paintProgress(p, t, tot);
        },
      });
    }
    const { blob, cancelled, error } = result;
    setBusyUI(false, null, "record");

    if (cancelled) {
      toast("영상 만들기를 멈췄습니다");
      drawPreview();
      return;
    }
    if (!blob || !blob.size) {
      toast(error
        ? `영상 파일을 만들지 못했습니다 (${error}). 화질을 '빠르게 720'으로 바꿔 다시 시도해 주세요.`
        : "영상 파일이 만들어지지 않았습니다. 화질을 '빠르게 720'으로 바꿔 다시 시도해 주세요.", "err");
      return;
    }
    showResult(blob);
  } catch (err) {
    setBusyUI(false, null, "record");
    toast("영상 만들기 실패: " + (err.message || err), "err");
    console.error(err);
  } finally {
    drawPreview();
  }
}

function showResult(blob) {
  if (state.resultURL) URL.revokeObjectURL(state.resultURL);
  const url = URL.createObjectURL(blob);
  state.resultURL = url;

  const info = formatInfo(state.resultMime || blob.type);
  const isMp4 = info.isMp4;
  const ext = info.ext;
  const name = (state.brandName || "영상") + "_" + RATIOS[state.ratio].file + "_" + stamp() + "." + ext;

  const v = $("#result-video");
  v.src = url;
  v.onloadedmetadata = () => { try { v.currentTime = Math.min(1.2, Math.max(0.2, (v.duration || 2) * 0.05)); } catch (_) {} };
  const a = $("#btn-download");
  a.href = url;
  a.download = name;

  // 초간단 모드: 큰 저장 버튼과 미리보기 영상도 같은 파일로 연결합니다.
  const sv = $("#s-result-video");
  if (sv) {
    sv.src = url;
    const seekPoster = () => {
      try { sv.currentTime = Math.min(1.2, Math.max(0.2, (sv.duration || 2) * 0.05)); } catch (_) {}
    };
    sv.onloadedmetadata = seekPoster;
    sv.onloadeddata = seekPoster;
  }
  const sa = $("#s-download");
  if (sa) { sa.href = url; sa.download = name; }
  simple.done = true;

  const mb = blob.size / (1024 * 1024);
  const codecTxt = isMp4
    ? (info.aac ? "H.264 + AAC" : (info.opus ? "H.264 + Opus" : "H.264"))
    : (info.opus ? "VP9/VP8 + Opus" : "WebM");
  $("#result-desc").textContent =
    `${isMp4 ? "MP4" : "WebM"} (${codecTxt}) · ${mb.toFixed(1)}MB · ${RATIOS[state.ratio].label} · ${state.quality}p 설정`;
  $("#result-note").textContent = !isMp4
    ? "WebM 파일입니다. 유튜브에는 바로 올릴 수 있습니다. 틱톡·인스타그램·카카오톡은 MP4를 요구하니, PC 크롬·엣지나 MP4를 지원하는 휴대폰 브라우저에서 다시 만들어 주세요."
    : (info.aac
      ? "유튜브·틱톡·인스타그램·카카오톡에 그대로 올릴 수 있는 형식입니다."
      : "MP4(H.264) 파일입니다. 유튜브에는 그대로 올릴 수 있고, 카카오톡·틱톡·인스타그램에서 소리까지 완벽하게 재생되려면 AAC 오디오가 필요합니다. 이 기기는 Opus로 저장됐으니, 엣지나 안드로이드 크롬에서 다시 만들면 H.264+AAC MP4로 저장됩니다.");
  // WebM으로 저장된 경우: 저장 버튼 아래에 카톡/인스타 전송 주의 안내를 명확히 표시
  const webmWarnTxt = "⚠️ WebM 파일이라 카톡/인스타 전송이 막힐 수 있어요 (유튜브 전용 · 카톡/인스타용 MP4는 PC 크롬/엣지 사용)";
  ["#s-webm-warn", "#result-webm-warn"].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.hidden = isMp4;
    if (!isMp4) el.textContent = webmWarnTxt;
  });
  $("#result-card").hidden = false;
  $("#result-card").scrollIntoView({ behavior: "smooth", block: "start" });
  const sres = $("#s-result");
  if (sres) {
    sres.hidden = false;
    const srn = $("#s-result-note");
    if (srn) srn.textContent = !isMp4
      ? `완성! ${mb.toFixed(1)}MB · WebM 파일이에요. 유튜브에는 바로 올릴 수 있어요.`
      : (info.aac
        ? `완성! ${mb.toFixed(1)}MB · MP4(H.264+AAC) 파일이에요. 유튜브·틱톡·인스타그램·카카오톡에 올릴 수 있어요.`
        : `완성! ${mb.toFixed(1)}MB · MP4(H.264) 파일이에요. 유튜브에는 바로 올릴 수 있고, 카톡·틱톡·인스타에서 소리까지 안전하게 쓰려면 AAC가 필요해요(엣지·안드로이드 크롬에서 다시 만들면 AAC로 저장).`);
    updateSimpleUI();
    // 초간단 모드에서는 저장 버튼이 바로 보이게 그 자리로 이동합니다.
    if (document.body.classList.contains("mode-simple")) {
      const bringSave = () => {
        const target = $("#s-download") || sres;
        try { target.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (_) {}
      };
      setTimeout(bringSave, 150);
      // 영상이 로드되면 화면 높이가 바뀌므로 한 번 더 맞춰 줍니다.
      if (sv) sv.addEventListener("loadedmetadata", () => setTimeout(bringSave, 250), { once: true });
    }
  }
  toast("영상이 완성됐습니다! 아래에서 저장하세요", "ok");
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/* ================= 저장/복원 ================= */
function debounceSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveProject, 700);
}

function saveProject() {
  try {
    const data = {
      v: 2,
      ratio: state.ratio,
      lang: state.lang,
      voice: state.voice,
      rate: state.rate,
      brandTag: state.brandTag,
      brandName: state.brandName,
      presetId: state.presetId,
      qrSite: state.qrSite || "",
      autoSplit: state.autoSplit !== false,
      kenBurns: state.kenBurns !== false,
      liveBadge: state.liveBadge !== false,
      bgm: state.bgm,
      transition: state.transition,
      quality: state.quality,
      scenes: state.scenes.map((s) => ({
        id: s.id, kind: s.kind, bg: s.bg, title: s.title, subtitle: s.subtitle,
        narration: s.narration, holdDur: s.holdDur, imageSrc: s.kind === "image" ? s.imageSrc : null,
        // 동영상 파일 내용은 용량 때문에 저장하지 않고 이름·길이·설정만 남깁니다.
        videoName: s.kind === "video" ? (s.videoName || "동영상") : "",
        videoDur: s.kind === "video" ? (s.videoDur || 0) : 0,
        videoStart: s.videoStart || 0,
        startSec: s.startSec != null ? s.startSec : (s.videoStart || 0),
        videoLen: s.videoLen || 0,
        autoSeg: !!s.autoSeg, segIndex: s.segIndex || 0, segTotal: s.segTotal || 1,
        holdFullClip: !!s.holdFullClip,
        videoVol: s.videoVol || 0,
        videoFit: s.videoFit === "cover" ? "cover" : "contain",
        imageFit: s.imageFit === "cover" ? "cover" : "contain",
      })),
    };
    const json = JSON.stringify(data);
    if (json.length > 4_500_000) {
      // 이미지가 너무 크면 이미지 없이 저장
      data.scenes = data.scenes.map((s) => ({ ...s, imageSrc: null, kind: s.kind === "image" ? "card" : s.kind }));
      localStorage.setItem("avs.project", JSON.stringify(data));
      return;
    }
    localStorage.setItem("avs.project", json);
  } catch (_) { /* 저장 실패는 치명적이지 않음 */ }
}

function restoreProject() {
  let raw = null;
  try { raw = localStorage.getItem("avs.project"); } catch (_) { return false; }
  if (!raw) return false;
  try {
    const d = JSON.parse(raw);
    if (!d || !Array.isArray(d.scenes)) return false;
    state.ratio = RATIOS[d.ratio] ? d.ratio : "9:16";
    state.lang = LANG_BY_ID[d.lang] ? d.lang : "ko";
    state.voice = voiceValidForLang(state.lang, d.voice) ? d.voice : defaultVoice(state.lang);
    state.rate = d.rate || "+0%";
    state.brandTag = d.brandTag || "";
    state.brandName = d.brandName || "";
    state.presetId = d.presetId || null;
    state.qrSite = QR_SITES[d.qrSite] ? d.qrSite : "";
    // 새 스타일 옵션(없던 저장분은 기본 켜짐)
    state.autoSplit = d.autoSplit !== false;
    state.kenBurns = d.kenBurns !== false;
    state.liveBadge = d.liveBadge !== false;
    // v1(예전 버전)에 "cover"로 저장된 기본값은 새 기본값인 전체 보기(contain + 블러 배경)로 옮깁니다.
    const legacyFit = !(Number(d.v) >= 2);
    state.bgm = d.bgm || { style: "upbeat", volume: 0.14 };
    state.transition = ["fade", "slide", "zoom", "cut"].includes(d.transition) ? d.transition : "fade";
    // 모바일에서는 예전에 1080으로 저장된 작업도 720p로 자동 하향합니다.
    state.quality = (d.quality === "720" || IS_MOBILE) ? "720" : "1080";
    state.scenes = d.scenes.map((s) => makeScene({
      kind: s.kind, bg: s.bg, title: s.title, subtitle: s.subtitle,
      narration: s.narration, holdDur: s.holdDur, imageSrc: s.imageSrc,
      videoName: s.videoName || "", videoDur: s.videoDur || 0,
      videoStart: s.videoStart != null ? s.videoStart : (s.startSec || 0),
      videoLen: s.videoLen || 0,
      autoSeg: !!s.autoSeg, segIndex: s.segIndex || 0, segTotal: s.segTotal || 1,
      holdFullClip: !!s.holdFullClip,
      videoVol: Number(s.videoVol) || 0,
      videoFit: legacyFit ? "contain" : (s.videoFit === "cover" ? "cover" : "contain"),
      imageFit: legacyFit ? "contain" : (s.imageFit === "cover" ? "cover" : "contain"),
    }));
    $("#transition-select").value = state.transition;
    state.scenes.forEach((s) => {
      if (s.imageSrc) loadImage(s.imageSrc).then((img) => {
        s.img = img;
        renderSceneList(); updateAll();
      }).catch(() => {});
    });
    setRatio(state.ratio, { silent: true });
    $("#rate-select").value = state.rate;
    $("#quality-seg").querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b.dataset.quality === state.quality));
    $$(".preset-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.preset === state.presetId));
    if (state.scenes.length) goStep(2, { silent: true });
    return true;
  } catch (_) {
    return false;
  }
}

function resetProject() {
  if (state.scenes.length && !confirm("지금 만든 장면을 모두 지우고 처음부터 시작할까요?")) return;
  try { localStorage.removeItem("avs.project"); } catch (_) {}
  state.scenes.forEach(disposeSceneMedia);
  state.scenes = [];
  state.brandTag = "";
  state.brandName = "";
  state.presetId = null;
  state.lang = "ko";
  state.voice = defaultVoice("ko");
  state.rate = "+0%";
  state.bgm = { style: "upbeat", volume: 0.14 };
  state.transition = "fade";
  state.qrSite = "";
  state.autoSplit = true;
  state.kenBurns = true;
  state.liveBadge = true;
  state.recordPath = null;
  state.resultMime = "";
  resetAiUi();
  syncQrUI();
  syncStyleUI();
  syncSimpleLang();
  $("#rate-select").value = state.rate;
  $("#bgm-select").value = "upbeat";
  $("#bgm-volume").value = 14;
  $("#bgm-vol-label").textContent = "14%";
  if (state.myVoice) { state.bgm.volume = MYV_BGM_VOL; syncBgmUI(); }
  syncTransitionUI();
  $$(".preset-btn").forEach((b) => b.classList.remove("is-active"));
  syncVoiceUI();
  setRatio("9:16", { silent: true });
  // 초간단 모드 상태도 같이 비웁니다.
  simple.media.forEach((m) => { if (m.videoSrc) { try { URL.revokeObjectURL(m.videoSrc); } catch (_) {} } });
  simple.media = [];
  simple.plan = null;
  simple.planPrompt = null;
  simple.planLang = null;
  simple.done = false;
  const sp = $("#s-prompt");
  if (sp) sp.value = "";
  autoGrowSimplePrompt();
  const sres = $("#s-result");
  if (sres) sres.hidden = true;
  renderSimpleMedia();
  setSimpleStatus("한 줄만 적고 아래 <b>🎬 바로 영상 만들기</b>를 누르면 대본·자막·목소리가 자동으로 들어가고 영상까지 한 번에 완성됩니다.");
  renderSceneList(); updateAll();
  goStep(1);
  toast("새로 시작합니다");
}

/* ================= 초간단 모드 (기본 화면) ================= */
/* 화면은 딱 3단계: ① 사진·동영상 올리기(선택) ② 한 줄로 무슨 영상인지 ③ 영상 만들기
   올린 파일은 프리셋 뒤에 붙이지 않고 "내 파일 중심"으로 장면을 새로 구성합니다. */
const simple = {
  media: [],   // { id, kind, name, imageSrc, img, videoSrc, videoDur, videoW, videoH, start, len, volAuto, vol }
  plan: null,  // { brandName, brandTag, bgm, transition, scenes:[{title,subtitle,narration,bg}] }
  planPrompt: null, // 이미 대본을 만든 명령어 (같은 명령어면 다시 AI를 부르지 않고 바로 녹화)
  planLang: null,   // 그 대본을 만든 언어 (언어 칩·지시어가 바뀌면 대본을 다시 만듭니다)
  busy: false,
  done: false,
  statusMode: null,     // "filled"이면 영상 길이가 바뀔 때마다 2번 안내 문구도 함께 갱신합니다.
  statusSource: "AI",
};
const AUTO_LINK_LABEL = "✨ 대본만 먼저 보기 (녹화 없이)";
let simpleSeq = 0;

function planFromScenes(scenes) {
  if (!scenes || !scenes.length) return null;
  return {
    brandName: state.brandName || "",
    brandTag: state.brandTag || "",
    bgm: state.bgm.style,
    transition: state.transition,
    source: "project",
    scenes: scenes.map((s) => ({
      title: s.title || "", subtitle: s.subtitle || "", narration: s.narration || "", bg: s.bg,
    })),
  };
}

/* 새로 고침으로 되살린 작업 내용을 초간단 화면에서도 이어 쓸 수 있게 맞춰 줍니다. */
function adoptProjectIntoSimple() {
  if (!state.scenes.length) return;
  simple.plan = planFromScenes(state.scenes);
  simple.planPrompt = null;
  simple.planLang = state.lang;
  simple.media = [];
  state.scenes.forEach((s) => {
    if (s.kind === "image" && s.imageSrc) {
      const m = { id: ++simpleSeq, kind: "image", name: "사진", imageSrc: s.imageSrc, img: s.img || null };
      if (!m.img) {
        loadImage(s.imageSrc).then((img) => { m.img = img; s.img = img; }).catch(() => {});
      }
      simple.media.push(m);
      s.mediaId = m.id;
    }
  });
}

function setMode(mode, { silent } = {}) {
  const isSimple = mode !== "detail";
  document.body.classList.toggle("mode-simple", isSimple);
  document.body.classList.toggle("mode-detail", !isSimple);
  const btn = $("#btn-detail");
  if (btn) btn.textContent = isSimple ? "⚙️ 세부 편집" : "✨ 초간단 모드";
  if (!isSimple) goStep(state.scenes.length ? 2 : 1, { silent: true });
  updateAll();
  if (!silent) window.scrollTo({ top: 0, behavior: "smooth" });
}

function setSimpleStatus(html, mode) {
  const el = $("#s-status");
  if (el) el.innerHTML = html;
  simple.statusMode = mode || null;
}

function syncSimpleRatio() {
  $$(".sratio-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.ratio === state.ratio));
}

/* 다운로드 QR 선택 UI (없음 | 배틀링고 | 영고 | 말문클릭 | 플레이온) */
function syncQrUI() {
  $$(".sqr-btn").forEach((b) => b.classList.toggle("is-active", (b.dataset.qr || "") === (state.qrSite || "")));
  const hint = $("#s-qr-hint");
  if (hint) {
    const site = QR_SITES[state.qrSite];
    if (site) {
      hint.hidden = false;
      hint.innerHTML = `📲 <b>${site.name}</b> QR이 본편 우상단 배지 + 마지막 <b>${END_CARD_DUR}초</b> 엔딩 카드에 자동으로 들어가요. (영상 길이 +${END_CARD_DUR}초 · 실제로 스캔되는 QR)`;
    } else {
      hint.hidden = true;
      hint.textContent = "";
    }
  }
}

/* 영상 스타일 토글 (긴 영상 하이라이트 자동 분할 · 줌·팬 모션 · LIVE 배지) */
function syncStyleUI() {
  $$("[data-style]").forEach((b) => {
    const k = b.dataset.style;
    const on = state[k] !== false;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

function setStyleToggle(k, on) {
  if (!["autoSplit", "kenBurns", "liveBadge"].includes(k)) return;
  state[k] = !!on;
  syncStyleUI();
  if (k === "autoSplit" && simple.media.length) composeFromSimple();
  updateAll();
  saveProject();
}

/* 화면에 보이는 영상 길이는 모두 render.js의 totalDuration 하나만 씁니다(미리보기·요약·2번·3번). */
function estimateTotal() {
  return totalDuration(state.scenes, qrTlOpts());
}

function filledStatusHtml() {
  const srcTxt = simple.statusSource || "AI";
  const sec = Math.round(estimateTotal());
  const lang = LANG_BY_ID[state.lang] || LANGS[0];
  if (state.myVoice) {
    return `🎙️ 내 목소리 살리기 켜짐 — 장면 <b>${state.scenes.length}개</b> · 약 ${sec}초 · AI 성우는 끄고 올린 영상의 원본 소리를 100%로 유지해요<br>이제 아래 <b>🎬 바로 영상 만들기</b>만 누르면 한 번에 완성됩니다.`;
  }
  return `✅ ${srcTxt}가 장면 <b>${state.scenes.length}개</b>의 대본·자막·목소리를 채웠어요 · ${lang.flag} ${lang.name} · 약 ${sec}초<br>이제 아래 <b>🎬 바로 영상 만들기</b>만 누르면 한 번에 완성됩니다.`;
}

function makeLabel() {
  if (!state.scenes.length) return "🎬 바로 영상 만들기";
  const sec = Math.max(1, Math.round(estimateTotal()));
  return `${simple.done ? "🎬 다시 만들기" : "🎬 바로 영상 만들기"} (약 ${sec}초)`;
}

function updateSimpleUI() {
  document.body.classList.toggle("has-scenes", state.scenes.length > 0);
  syncSimpleRatio();
  const btn = $("#s-make");
  if (btn && !btn.disabled) btn.textContent = makeLabel();
  const note = $("#s-make-note");
  if (note) {
    if (!state.scenes.length) {
      note.textContent = "영상은 이 기기 안에서 만들어져요. 버튼 한 번만 누르면 대본·자막·목소리 준비부터 녹화까지 한 번에 끝납니다.";
    } else {
      const sec = Math.round(estimateTotal());
      const myvTag = state.myVoice ? " · 🎙️ 내 목소리 모드" : "";
      note.textContent = `장면 ${state.scenes.length}개 · 약 ${sec}초 · ${RATIOS[state.ratio].label} · 만드는 데 약 ${sec}초 걸려요${myvTag}`;
    }
  }
  // 자동 채우기 직후의 2번 안내 문구도 영상 길이가 바뀌면(음성 준비 후 등) 함께 맞춥니다.
  if (simple.statusMode === "filled" && state.scenes.length) {
    const el = $("#s-status");
    const html = filledStatusHtml();
    if (el && el.innerHTML !== html) el.innerHTML = html;
  }
  updateSimpleMediaStatus();
}

function updateSimpleMediaStatus() {
  const el = $("#s-media-status");
  if (!el) return;
  if (!simple.media.length) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  const nImg = simple.media.filter((m) => m.kind === "image").length;
  const autoSplitLong = state.autoSplit !== false && simple.media.some((m) => m.kind === "video" && (m.videoDur || 0) >= HIGHLIGHT_MIN_DUR && m.autoSplit !== false);
  const nVid = simple.media.length - nImg;
  const trimOn = simple.media.filter((m) => m.kind === "video" && !(state.autoSplit !== false && m.autoSplit !== false && (m.videoDur || 0) >= HIGHLIGHT_MIN_DUR) && m.len > 0).length;
  const parts = [];
  if (nImg) parts.push(`사진 ${nImg}장`);
  if (nVid) parts.push(`동영상 ${nVid}개`);
  el.hidden = false;
  el.innerHTML = `${parts.join(" · ")}를 내 영상으로 씁니다${autoSplitLong ? " · 긴 동영상은 하이라이트 4~5구간 자동 분할" : (trimOn ? ` · 긴 동영상 ${trimOn}개는 앞 20초만` : "")}`;
}

/* ---------- 1단계: 파일 올리기 ---------- */
async function simpleAddMedia(files) {
  const arr = Array.from(files || []);
  if (!arr.length || simple.busy || activeRun) return;
  simple.busy = true;
  simple.done = false;
  const res = $("#s-result");
  if (res) res.hidden = true;
  toast("사진·동영상을 넣는 중…");
  let added = 0, fail = 0;
  for (const file of arr) {
    try {
      if (isImageFile(file)) {
        const dataUrl = await downscaleImage(file);
        const img = await loadImage(dataUrl);
        simple.media.push({ id: ++simpleSeq, kind: "image", name: file.name || "사진", imageSrc: dataUrl, img });
        added++;
      } else if (isVideoFile(file)) {
        const src = URL.createObjectURL(file);
        let meta;
        try {
          meta = await loadVideoMeta(src);
        } catch (err) {
          try { URL.revokeObjectURL(src); } catch (_) {}
          throw err;
        }
        const dur = Number.isFinite(meta.dur) && meta.dur > 0 ? meta.dur : 0;
        simple.media.push({
          id: ++simpleSeq, kind: "video", name: file.name || "동영상",
          videoSrc: src, videoDur: dur, videoW: meta.w, videoH: meta.h,
          start: 0,
          len: dur > 30 ? 20 : 0,   // 자동 분할을 끄면 30초 초과 영상은 앞 20초만
          autoSplit: true,          // 35초 이상이면 전체에서 4~5구간 하이라이트로 자동 분할
          volAuto: !state.myVoice,  // 대본이 없으면 100%, 생기면 70% (🎙️ 내 목소리 모드에서는 항상 100%)
          vol: state.myVoice ? 1 : undefined,
        });
        added++;
      } else {
        fail++;
      }
    } catch (err) {
      fail++;
      console.warn("파일 넣기 실패", err);
    }
  }
  simple.busy = false;
  composeFromSimple();
  renderSimpleMedia();
  updateSimpleUI();
  if (added) {
    const longSplit = state.autoSplit !== false && simple.media.some((m) => m.kind === "video" && (m.videoDur || 0) >= HIGHLIGHT_MIN_DUR && m.autoSplit !== false);
    const longTrim = !longSplit && simple.media.some((m) => m.kind === "video" && m.len > 0);
    toast(`${added}개를 넣었습니다${longSplit ? " · 긴 동영상은 4~5구간 하이라이트로 자동 분할합니다" : (longTrim ? " · 긴 동영상은 앞 20초만 씁니다" : "")}`, "ok");
    setSimpleStatus(longSplit
      ? "넣었습니다. 긴 동영상은 전체 길이에서 <b>4~5구간 하이라이트</b>로 자동 분할해 차례로 배치했어요. 이제 2번으로 가서 무슨 영상인지 적어 주세요."
      : (longTrim
        ? "넣었습니다. 긴 동영상은 <b>앞 20초만</b> 쓰도록 맞춰 뒀어요. 아래에서 시작·길이를 바꿀 수 있습니다. 이제 2번으로 가서 무슨 영상인지 적어 주세요."
        : "넣었습니다. 이제 2번으로 가서 무슨 영상인지 적어 주세요."));
  }
  if (fail) toast(`${fail}개 파일은 열지 못했습니다 (사진 PNG·JPG, 동영상 MP4·WebM)`, "err");
}

function renderSimpleMedia() {
  const wrap = $("#s-media");
  if (!wrap) return;
  const media = simple.media;
  if (!media.length) {
    wrap.hidden = true;
    wrap.innerHTML = "";
    updateSimpleMediaStatus();
    return;
  }
  wrap.hidden = false;
  const planCount = simplePlanCount();
  wrap.innerHTML = media.map((m, i) => {
    const isVid = m.kind === "video";
    const longVid = isVid && (m.videoDur || 0) >= HIGHLIGHT_MIN_DUR;
    const splitOn = longVid && state.autoSplit !== false && m.autoSplit !== false;
    const segs = splitOn ? (buildHighlightSegments(m.videoDur, planCount) || []) : [];
    const thumb = isVid
      ? `<video src="${escAttr(m.videoSrc || "")}" muted playsinline preload="metadata"></video>`
      : `<img src="${escAttr(m.imageSrc || "")}" alt="">`;
    const trim = isVid ? (splitOn
      ? `
        <label class="strim-toggle"><input type="checkbox" data-sm="split" checked><span>✂️ 하이라이트 자동 분할 (${segs.length}구간)</span></label>
        <div class="strim-nums">${segs.map((sg, k) => `<span>${k + 1}구간 ${fmtClock(sg.start)}~${fmtClock(sg.start + sg.len)}</span>`).join(" · ")}</div>`
      : `
        ${longVid ? `<label class="strim-toggle"><input type="checkbox" data-sm="split"><span>✂️ 하이라이트 자동 분할</span></label>` : ""}
        <label class="strim-toggle"><input type="checkbox" data-sm="trim" ${m.len > 0 ? "checked" : ""}><span>앞 20초만 쓰기</span></label>
        <div class="strim-nums">
          <label>시작 <input type="number" data-sm="start" min="0" max="${Math.max(0, Math.floor(m.videoDur || 0))}" step="1" value="${Math.round(m.start || 0)}">초</label>
          <label>길이 <input type="number" data-sm="len" min="1" max="${Math.max(1, Math.ceil(m.videoDur || 20))}" step="1" value="${Math.round(m.len || m.videoDur || 20)}">초</label>
        </div>`) : "";
    return `
      <div class="smedia-item" data-mid="${m.id}">
        <div class="smedia-thumb">${thumb}<span class="smeta">${isVid ? "🎬" : "🖼️"} ${i + 1}</span></div>
        <div class="smedia-info">
          <div class="smedia-name">${escHtml(m.name)}${isVid ? ` · ${fmtClock(m.videoDur || 0)}` : ""}</div>
          ${trim}
        </div>
        <button type="button" class="smedia-del" data-sm="del" aria-label="이 파일 빼기" title="이 파일 빼기">✕</button>
      </div>`;
  }).join("");
  updateSimpleMediaStatus();
}

/* 하이라이트 분할 개수 — AI 대본 장면 수(4~5)에 맞춰 구간 수를 정합니다. */
function simplePlanCount() {
  const ps = simple.plan && Array.isArray(simple.plan.scenes) ? simple.plan.scenes.length : 0;
  return ps >= 4 ? Math.min(5, ps) : null;
}

function onSimpleMediaClick(e) {
  const btn = e.target.closest("[data-sm='del']");
  if (!btn) return;
  const item = btn.closest("[data-mid]");
  if (!item) return;
  const id = Number(item.dataset.mid);
  const idx = simple.media.findIndex((m) => m.id === id);
  if (idx < 0) return;
  const [m] = simple.media.splice(idx, 1);
  simple.done = false;
  const res = $("#s-result");
  if (res) res.hidden = true;
  composeFromSimple();
  renderSimpleMedia();
  updateSimpleUI();
  if (m && m.videoSrc) {
    const used = state.scenes.some((s) => s.videoSrc === m.videoSrc) || simple.media.some((x) => x.videoSrc === m.videoSrc);
    if (!used) { try { URL.revokeObjectURL(m.videoSrc); } catch (_) {} }
  }
  if (!simple.media.length) setSimpleStatus("파일을 모두 뺐습니다. 사진 없이 대본만으로도 영상을 만들 수 있어요.");
}

function onSimpleMediaChange(e) {
  const item = e.target.closest("[data-mid]");
  if (!item) return;
  const m = simple.media.find((x) => x.id === Number(item.dataset.mid));
  if (!m || m.kind !== "video") return;
  const dur = Math.max(0, m.videoDur || 0);
  const kind = e.target.dataset.sm;
  if (kind === "split") {
    m.autoSplit = !!e.target.checked;
    if (m.autoSplit) { m.start = 0; m.len = 0; }
    else { m.start = 0; m.len = dur > 30 ? 20 : 0; }
    composeFromSimple();
    renderSimpleMedia();
    updateSimpleUI();
    saveProject();
    return;
  }
  if (kind === "trim") {
    m.autoSplit = false;
    m.len = e.target.checked ? Math.max(1, Math.min(20, Math.round(dur || 20))) : 0;
  } else if (kind === "start") {
    m.autoSplit = false;
    let st = Math.round(Number(e.target.value) || 0);
    st = Math.max(0, Math.min(st, Math.max(0, Math.floor(dur) - 1)));
    m.start = st;
    if (m.len > 0) m.len = Math.max(1, Math.min(m.len, Math.round(dur - st)));
  } else if (kind === "len") {
    m.autoSplit = false;
    let len = Math.round(Number(e.target.value) || 0);
    len = Math.max(1, Math.min(len, Math.max(1, Math.round(dur - (m.start || 0)))));
    m.len = len;
  } else {
    return;
  }
  applyMediaTrim(m);
  renderSimpleMedia();
  updateSimpleUI();
}

function applyMediaTrim(m) {
  state.scenes.forEach((s, i) => {
    if (s.mediaId !== m.id) return;
    if (s.autoSeg) return;
    s.videoStart = Math.max(0, Number(m.start) || 0);
    s.startSec = s.videoStart;
    s.videoLen = Math.max(0, Number(m.len) || 0);
    updateSceneCard(i);
  });
  scheduleRedraw();
  updateAll();
  saveProject();
}

/* ---------- 장면 새로 구성 ---------- */
/* 내 파일을 중심으로 장면을 다시 만듭니다. (프리셋 뒤에 붙이지 않음)
   이미 쓴 대본은 같은 자리에서 유지하고, 자동 채우기를 눌렀을 때만(freshText) 새 대본으로 바꿉니다. */
/* 내 파일을 장면 목록으로 펼칩니다. 35초 이상 긴 동영상은 전체 길이에서 균등한 간격으로
   4~5개 하이라이트 구간(서로 다른 startSec)으로 나눠 여러 장면에 배치합니다. */
function expandSimpleMedia() {
  const requested = simplePlanCount();
  const clips = [];
  for (const md of simple.media) {
    const dur = Number(md.videoDur) || 0;
    const canSplit = md.kind === "video" && state.autoSplit !== false && md.autoSplit !== false && dur >= HIGHLIGHT_MIN_DUR;
    if (canSplit) {
      const segs = buildHighlightSegments(dur, requested) || [];
      if (segs.length > 1) {
        for (const sg of segs) {
          clips.push({ ...md, segIndex: sg.index, segTotal: sg.count, start: sg.start, len: sg.len, autoSeg: true });
        }
        continue;
      }
    }
    clips.push({ ...md, segIndex: 0, segTotal: 1, autoSeg: false });
  }
  return clips;
}

function composeFromSimple({ freshText = false } = {}) {
  const plan = simple.plan;
  const planScenes = (plan && plan.scenes) || [];
  const media = expandSimpleMedia();
  if (!media.length && !planScenes.length) return;
  const n = Math.max(media.length, planScenes.length);
  const prev = state.scenes.slice();
  prev.forEach((s) => detachVideo(s));

  const next = [];
  for (let i = 0; i < n; i++) {
    const md = media[i];
    const ps = planScenes[i];
    const old = prev[i];
    const oldMatch = !!(old && md && old.mediaId === md.id && (old.segIndex || 0) === (md.segIndex || 0) && (old.segTotal || 1) === (md.segTotal || 1));
    const text = (k) => {
      if (freshText) return ps ? (ps[k] || "") : "";
      // 이미 초간단 모드에서 내 파일과 함께 쓰던 장면이면 그 글을 그대로 살립니다.
      if (oldMatch && old[k]) return old[k];
      if (ps && ps[k]) return ps[k];
      // 프리셋·다른 작업에서 온 글은 내 파일에 붙이지 않습니다.
      return "";
    };
    const bg = ps && ps.bg != null ? ps.bg : (old ? old.bg : (i % PALETTES.length));
    const narration = text("narration");
    const hasNarr = String(narration || "").trim().length > 0;
    if (md) {
      const s = makeScene({
        kind: md.kind,
        bg,
        title: text("title"),
        subtitle: text("subtitle"),
        narration,
        imageSrc: md.imageSrc || null,
        videoSrc: md.videoSrc || null,
        videoName: md.videoName || md.name || "",
        videoDur: md.videoDur || 0,
        videoW: md.videoW || 0,
        videoH: md.videoH || 0,
        mediaId: md.id,
        autoSeg: !!md.autoSeg, segIndex: md.segIndex || 0, segTotal: md.segTotal || 1,
      });
      s.img = md.img || null;
      if (md.kind === "video") {
        s.videoStart = Math.max(0, Number(md.start) || 0);
        s.startSec = s.videoStart;
        s.videoLen = Math.max(0, Number(md.len) || 0);
        // 하이라이트 구간: 대본·목소리 길이가 구간보다 길면 모자라지 않게 구간 길이를 늘립니다.
        if (md.autoSeg && hasNarr) {
          const need = estimatedSceneDuration(s) + 0.6;
          if (need > s.videoLen) s.videoLen = Math.min(Math.max(0, (Number(md.videoDur) || 0) - s.videoStart), Math.round(need * 100) / 100);
        }
        s.videoVolAuto = !!md.volAuto && !state.myVoice;
        s.videoVol = state.myVoice ? 1 : (md.volAuto ? (hasNarr ? 0.7 : 1) : (md.vol != null ? md.vol : 1));
        if (md.videoSrc) s.videoEl = attachVideo(s);
      }
      next.push(s);
    } else {
      next.push(makeScene({ kind: "card", bg, title: text("title"), subtitle: text("subtitle"), narration }));
    }
  }
  state.scenes = next;

  // 더 이상 쓰지 않는 동영상 주소를 정리합니다(초간단 목록에 남아 있으면 유지).
  prev.forEach((s) => {
    const src = s.videoSrc;
    if (!src) return;
    const stillScene = state.scenes.some((x) => x.videoSrc === src);
    const stillMedia = simple.media.some((m) => m.videoSrc === src);
    if (!stillScene && !stillMedia) { try { URL.revokeObjectURL(src); } catch (_) {} }
  });

  if (plan) {
    state.brandTag = plan.brandTag || state.brandTag || "";
    state.brandName = plan.brandName || state.brandName || "";
    if (plan.bgm) state.bgm.style = plan.bgm;
    if (plan.transition) state.transition = plan.transition;
    syncBgmUI();
    syncTransitionUI();
  }
  renderSceneList();
  updateAll();
  saveProject();
}

/* ---------- 2단계: 한 줄 → 대본·자막·목소리 자동 채우기 ----------
   [🎬 바로 영상 만들기] 안에서도 먼저 자동 실행된 뒤 녹화까지 이어집니다.
   보조 링크 [✨ 대본만 먼저 보기]를 누르면 녹화 없이 대본만 먼저 채웁니다. */
async function simpleAutoFill({ fromMake = false } = {}) {
  if (simple.busy || activeRun) return false;
  const input = $("#s-prompt");
  let text = ((input && input.value) || "").trim();
  if (!text) {
    // 명령어가 비어 있으면 기본 프리셋 문구로 바로 만들어 줍니다.
    text = "우리 서비스 홍보";
    if (input) input.value = text;
  }
  // 명령어에 "한국어로" 같은 언어 지시어가 있으면 저장된 상태와 상관없이 그 언어로 전환합니다.
  applyCommandLanguage(text);
  simple.busy = true;
  simple.done = false;
  const btn = $("#s-autofill");
  const makeBtn = $("#s-make");
  if (btn) { btn.disabled = true; btn.textContent = "만드는 중…"; }
  if (fromMake && makeBtn) { makeBtn.disabled = true; makeBtn.textContent = "✨ 대본·자막 준비 중…"; }
  const res = $("#s-result");
  if (res) res.hidden = true;
  const curLang = LANG_BY_ID[state.lang] || LANGS[0];
  setSimpleStatus(`✨ AI가 ${curLang.flag} ${curLang.name} 대본을 쓰고 있어요… 잠깐만 기다려 주세요.`);
  try {
    const plan = await generateVideoPlan(text, { lang: state.lang, ratio: state.ratio });
    simple.plan = plan;
    simple.planPrompt = text;
    simple.planLang = state.lang;
    composeFromSimple({ freshText: true });
    renderSimpleMedia();
    const srcTxt = plan.source === "ai" ? "AI" : "템플릿";
    simple.statusSource = srcTxt;
    setSimpleStatus(filledStatusHtml(), "filled");
    if (!fromMake) toast("대본·자막·목소리가 준비됐습니다", "ok");
    return true;
  } catch (err) {
    setSimpleStatus("자동 채우기에 실패했어요: " + ((err && err.message) || err));
    toast("자동 채우기 실패: " + ((err && err.message) || err), "err");
    console.error(err);
    return false;
  } finally {
    simple.busy = false;
    if (btn) { btn.disabled = false; btn.textContent = AUTO_LINK_LABEL; }
    updateSimpleUI();
    if (fromMake && makeBtn) {
      makeBtn.disabled = false;
      makeBtn.textContent = makeLabel();
    }
  }
}

/* ---------- 3단계: 버튼 하나로 대본 준비 → 녹화까지 한 번에 ---------- */
async function simpleMake() {
  if (simple.busy || (activeRun && activeRun.mode === "record")) return;
  const prompt = (($("#s-prompt") || {}).value || "").trim();
  const hasPrompt = prompt.length > 0;
  // "배틀링고 한국어로 나레이션 해줘" 처럼 언어 지시어가 있으면 대본을 만들기 전에 먼저 전환합니다.
  if (hasPrompt) applyCommandLanguage(prompt);
  // 같은 명령어·같은 언어로 이미 대본을 채워 둔 경우(대본만 먼저 보기 등)에는 다시 AI를 부르지 않고 바로 녹화합니다.
  const planMatches = hasPrompt && simple.planPrompt === prompt && simple.planLang === state.lang && state.scenes.length > 0;
  const needsPlan = hasPrompt ? !planMatches : state.scenes.length === 0;
  if (needsPlan) {
    const ok = await simpleAutoFill({ fromMake: true });
    if (!ok && !state.scenes.length) {
      toast("영상을 만들 대본을 준비하지 못했습니다. 잠시 후 다시 시도해 주세요", "err");
      return;
    }
  }
  if (!state.scenes.length) {
    toast("먼저 사진을 올리거나, 2번에 무슨 영상인지 적어 주세요", "err");
    const input = $("#s-prompt");
    if (input) input.focus();
    return;
  }
  const res = $("#s-result");
  if (res) res.hidden = true;
  simple.done = false;
  // 미리보기 재생 중에 버튼을 누르면 startRender가 미리보기를 멈추고 이어서 내보냅니다.
  await startRender();
}

function initSimple() {
  const fileInput = $("#s-file");
  if (!fileInput) return;
  fileInput.addEventListener("change", (e) => {
    // FileList는 value를 비우면 같이 비워지므로 먼저 배열로 복사합니다.
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    simpleAddMedia(files);
  });

  const drop = $("#s-drop");
  if (drop) {
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add("is-over");
    }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.remove("is-over");
    }));
    drop.addEventListener("drop", (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) simpleAddMedia(e.dataTransfer.files);
    });
  }

  const chips = $("#s-chips");
  if (chips) {
    chips.addEventListener("click", (e) => {
      const chip = e.target.closest(".schip");
      if (!chip || simple.busy) return;
      const input = $("#s-prompt");
      if (input) input.value = chip.dataset.prompt || chip.textContent.trim();
      autoGrowSimplePrompt();
      setSimpleStatus("명령어가 들어갔어요. 아래 <b>🎬 바로 영상 만들기</b>를 누르면 대본·목소리·녹화까지 한 번에 완성됩니다.");
    });
  }
  const fill = $("#s-autofill");
  if (fill) fill.addEventListener("click", () => simpleAutoFill());
  const prompt = $("#s-prompt");
  if (prompt) {
    prompt.addEventListener("input", autoGrowSimplePrompt);
    prompt.addEventListener("keydown", (e) => {
      // 일반 Enter는 줄바꿈, Ctrl/⌘+Enter로 바로 만들기
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); simpleMake(); }
    });
  }

  $$(".sratio-btn").forEach((b) => b.addEventListener("click", () => {
    setRatio(b.dataset.ratio);
    syncSimpleRatio();
    updateSimpleUI();
    saveProject();
  }));

  // 초간단 2번 화면 · 언어 칩(🇰🇷 한국어 / 🇺🇸 영어 / 🇯🇵 일본어 / 🇻🇳 베트남어 / 🇮🇩 인니어 / 🇪🇸 스페인어)
  const slang = $("#s-lang");
  if (slang) {
    slang.addEventListener("click", (e) => {
      const b = e.target.closest(".slang-btn[data-lang]");
      if (!b || simple.busy || activeRun) return;
      simple.done = false;
      const changed = setLanguage(b.dataset.lang);
      if (changed && simple.statusMode === "filled" && state.scenes.length) {
        const l = LANG_BY_ID[state.lang] || LANGS[0];
        simple.statusMode = null;
        setSimpleStatus(`🌐 ${l.flag} ${l.name}(으)로 바꿨어요. 아래 <b>✨ 대본만 먼저 보기</b> 또는 <b>🎬 바로 영상 만들기</b>를 누르면 ${l.name} 대본과 성우로 새로 만듭니다.`);
      }
      updateSimpleUI();
    });
  }
  syncSimpleLang();

  const qrWrap = $("#s-qr");
  if (qrWrap) {
    qrWrap.addEventListener("click", (e) => {
      const b = e.target.closest("[data-qr]");
      if (!b) return;
      state.qrSite = QR_SITES[b.dataset.qr] ? b.dataset.qr : "";
      syncQrUI();
      updateAll();
      saveProject();
    });
  }
  syncQrUI();

  const make = $("#s-make");
  if (make) make.addEventListener("click", () => simpleMake());

  const media = $("#s-media");
  if (media) {
    media.addEventListener("click", onSimpleMediaClick);
    media.addEventListener("change", onSimpleMediaChange);
  }

  const detail = $("#btn-detail");
  if (detail) detail.addEventListener("click", () => setMode(document.body.classList.contains("mode-simple") ? "detail" : "simple"));

  // 영상 스타일 토글 버튼 (초간단 2번 · 세부 편집 3번 양쪽 모두)
  $$("[data-style]").forEach((b) => b.addEventListener("click", () => {
    if (simple.busy || activeRun) return;
    setStyleToggle(b.dataset.style, state[b.dataset.style] === false);
  }));
  syncStyleUI();

  syncSimpleRatio();
  renderSimpleMedia();
  updateSimpleUI();
  autoGrowSimplePrompt();
  autoGrowAiCommand();
}

/* ================= 📲 PWA (앱 설치) ================= */
let deferredInstallPrompt = null;

function isStandaloneApp() {
  try {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  } catch (_) { return false; }
}

function installPlatform() {
  const ua = navigator.userAgent || "";
  const iPadOS = /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  if (/iPhone|iPad|iPod/i.test(ua) || iPadOS) return "ios";
  if (IS_ANDROID) return "android";
  return "desktop";
}

function installGuideHtml() {
  const p = installPlatform();
  if (p === "ios") {
    return `<p class="howto-p"><b>아이폰·아이패드(사파리)</b>에서 홈 화면에 앱처럼 설치하는 방법이에요.</p>
      <ol class="howto">
        <li>사파리 아래(또는 위)의 <b>공유</b> 버튼(□↑)을 누릅니다.</li>
        <li><b>홈 화면에 추가</b>를 누릅니다.</li>
        <li>오른쪽 위 <b>추가</b>를 누르면 끝!</li>
      </ol>
      <p class="howto-p">한 줄 요약: <b>공유 → 홈 화면에 추가</b></p>`;
  }
  if (p === "android") {
    return `<p class="howto-p"><b>안드로이드 크롬</b>에서 홈 화면에 앱처럼 설치하는 방법이에요.</p>
      <ol class="howto">
        <li>크롬 오른쪽 위 <b>⋮</b> 메뉴를 누릅니다.</li>
        <li><b>앱 설치</b>(또는 <b>홈 화면에 추가</b>)를 누릅니다.</li>
        <li><b>설치</b>를 누르면 끝!</li>
      </ol>
      <p class="howto-p">한 줄 요약: <b>⋮ → 앱 설치</b></p>`;
  }
  return `<p class="howto-p"><b>PC 크롬·엣지</b>에서는 주소창 오른쪽의 <b>설치</b> 아이콘을 누르거나, 오른쪽 위 메뉴에서 설치를 고릅니다.</p>
    <ol class="howto">
      <li>주소창 오른쪽의 <b>설치</b> 아이콘을 누르거나,</li>
      <li>오른쪽 위 <b>⋮ → 앱 설치</b>(엣지는 <b>… → 앱 → 이 사이트를 앱으로 설치</b>)를 누릅니다.</li>
      <li><b>설치</b>를 누르면 끝!</li>
    </ol>
    <p class="howto-p">한 줄 요약: <b>주소창 설치 아이콘 또는 ⋮ → 앱 설치</b></p>`;
}

function openInstallGuide() {
  const modal = $("#install-modal");
  if (!modal) return;
  const body = $("#install-guide");
  if (body) body.innerHTML = installGuideHtml();
  modal.hidden = false;
}

function updateInstallButton() {
  const b = $("#btn-install");
  if (!b) return;
  const standalone = isStandaloneApp();
  b.classList.toggle("is-installed", standalone);
  b.classList.toggle("can-install", !standalone && !!deferredInstallPrompt);
  if (standalone) {
    b.textContent = "✅ 설치됨";
    b.title = "이미 앱으로 설치되어 실행 중이에요";
  } else {
    b.textContent = "📲 앱 설치";
    b.title = deferredInstallPrompt ? "눌러서 바로 설치" : "홈 화면에 앱처럼 설치하는 방법";
  }
}

async function onInstallClick() {
  if (isStandaloneApp()) { toast("이미 앱으로 설치되어 실행 중이에요 📲", "ok"); return; }
  if (deferredInstallPrompt) {
    const ev = deferredInstallPrompt;
    deferredInstallPrompt = null;
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice && choice.outcome === "accepted") toast("📲 설치를 시작했어요! 홈 화면에서 영상 스튜디오를 열 수 있어요", "ok");
      else toast("설치는 언제든 위의 [📲 앱 설치] 버튼으로 다시 할 수 있어요");
    } catch (_) {
      openInstallGuide();
    }
    updateInstallButton();
    return;
  }
  openInstallGuide();
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const register = () => {
    try {
      const swUrl = new URL("../../sw.js", import.meta.url).href;
      const scope = new URL("../../", import.meta.url).href;
      navigator.serviceWorker.register(swUrl, { scope }).catch(() => {});
    } catch (_) {}
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

function initPwa() {
  updateInstallButton();
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButton();
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    updateInstallButton();
    toast("📲 영상 스튜디오를 설치했어요! 홈 화면에서 바로 열 수 있어요", "ok");
  });
  const btn = $("#btn-install");
  if (btn) btn.addEventListener("click", onInstallClick);
  const close = $("#btn-install-close");
  if (close) close.addEventListener("click", () => { const m = $("#install-modal"); if (m) m.hidden = true; });
  const modal = $("#install-modal");
  if (modal) modal.addEventListener("click", (e) => { if (e.target.id === "install-modal") modal.hidden = true; });
  try {
    const mq = window.matchMedia && window.matchMedia("(display-mode: standalone)");
    if (mq && mq.addEventListener) mq.addEventListener("change", updateInstallButton);
  } catch (_) {}
  registerServiceWorker();
}
function syncQualityUI() {
  $$("#quality-seg button").forEach((b) => b.classList.toggle("is-active", b.dataset.quality === state.quality));
}

function syncTransitionUI() {
  const sel = $("#transition-select");
  if (sel) sel.value = ["fade", "slide", "zoom", "cut"].includes(state.transition) ? state.transition : "fade";
}

function syncBgmUI() {
  $("#bgm-select").value = state.bgm.style;
  $("#bgm-volume").value = Math.round(state.bgm.volume * 100);
  $("#bgm-vol-label").textContent = `${Math.round(state.bgm.volume * 100)}%`;
}

/* ================= 🎙️ 내 목소리 살리기 (원클릭) =================
   누르면 한 번에: 모든 동영상 클립 원본 소리 100%(이후 새 동영상도 100% 기본)
   · AI 성우 대본 읽기 OFF · 배경음악 12% → 성헌님 목소리와 겹치지 않게 보호.
   다시 누르면 기존 기본값(동영상 무음 + AI 성우 ON)으로 깔끔 복귀. 선택은 localStorage에 기억. */
const MYV_KEY = "avs.myVoice";
const MYV_BGM_KEY = "avs.myVoiceBgmBefore";
const MYV_BGM_VOL = 0.12;
const MYV_GUIDE_TEXT = "🎙️ 내 목소리 살리기 켜짐 — 올린 영상의 원본 소리가 100% 유지돼요!";

function syncMyVoiceUI() {
  const on = !!state.myVoice;
  $$(".myvoice-btn").forEach((b) => {
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.textContent = on ? "🤖 AI 성우 모드로 돌아가기" : "🎙️ 내 목소리 살리기";
    b.title = on
      ? "누르면 AI 성우 모드(동영상 무음 + AI 성우 ON)로 돌아갑니다"
      : "내 목소리가 들어간 영상의 원본 소리를 100%로 살립니다";
  });
  $$(".myvoice-guide").forEach((el) => {
    el.hidden = !on;
    el.textContent = on ? MYV_GUIDE_TEXT : "";
  });
  $$(".myvoice-hint").forEach((el) => { el.hidden = on; });
  document.body.classList.toggle("myvoice-on", on);
}

/* ON: 모든 동영상 원본 소리 100% · AI 성우 끔 · BGM 12% */
function applyMyVoiceOn() {
  state.scenes.forEach((s) => {
    s.aiVoiceOff = true;
    if (s.kind === "video") { s.videoVol = 1; s.videoVolAuto = false; }
  });
  simple.media.forEach((m) => {
    if (m.kind === "video") { m.volAuto = false; m.vol = 1; }
  });
  state.bgm.volume = MYV_BGM_VOL;
}

/* OFF(AI 성우 모드 복귀): 동영상 무음 + AI 성우 ON + BGM 원래 음량 */
function applyMyVoiceOff() {
  state.scenes.forEach((s) => {
    s.aiVoiceOff = false;
    if (s.kind === "video") { s.videoVol = 0; s.videoVolAuto = false; }
  });
  simple.media.forEach((m) => {
    if (m.kind === "video") { m.volAuto = false; m.vol = 0; }
  });
  let prev = 0.14;
  try {
    const raw = localStorage.getItem(MYV_BGM_KEY);
    const n = raw == null ? NaN : Number(raw);
    if (Number.isFinite(n) && n >= 0 && n <= 0.6) prev = n;
  } catch (_) { /* 무시 */ }
  state.bgm.volume = prev;
}

function setMyVoice(on, { silent = false } = {}) {
  const next = !!on;
  if (next === !!state.myVoice) { syncMyVoiceUI(); return; }
  if (next) {
    try { localStorage.setItem(MYV_BGM_KEY, String(state.bgm.volume)); } catch (_) { /* 무시 */ }
    state.myVoice = true;
    applyMyVoiceOn();
  } else {
    state.myVoice = false;
    applyMyVoiceOff();
  }
  try { localStorage.setItem(MYV_KEY, next ? "1" : "0"); } catch (_) { /* 무시 */ }
  syncMyVoiceUI();
  syncBgmUI();
  renderSceneList();
  updateAll();
  saveProject();
  if (!silent) {
    if (next) toast("🎙️ 내 목소리 살리기 켜짐 — 영상 원본 소리 100% · AI 성우 끔 · 배경음악 12%", "ok");
    else toast("🤖 AI 성우 모드로 돌아왔습니다 — 동영상 무음 · AI 성우 켬", "ok");
  }
}

function initMyVoice() {
  let on = false;
  try { on = localStorage.getItem(MYV_KEY) === "1"; } catch (_) { /* 무시 */ }
  state.myVoice = on;
  if (on) applyMyVoiceOn();
  syncMyVoiceUI();
}

let toastTimer = null;
function toast(msg, kind) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast" + (kind ? " " + kind : "");
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

// 폰트 로딩 후 한 번 더 그리기
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => drawPreview());
}

// 오류 기록 (확인용 · 화면에는 띄우지 않음)
window.__errors = [];
window.addEventListener("error", (e) => { try { window.__errors.push(String(e.message || e.type)); } catch (_) {} });
window.addEventListener("unhandledrejection", (e) => {
  try { window.__errors.push("rejection: " + String((e.reason && e.reason.message) || e.reason)); } catch (_) {}
});

window.addEventListener("beforeunload", (e) => {
  if (activeRun) { e.preventDefault(); e.returnValue = ""; }
});

init();

// 테스트/디버그용 (읽기 전용)
window.__studio = {
  get state() { return state; },
  get myVoice() { return !!state.myVoice; },
  get mobile() { return IS_MOBILE; },
  get android() { return IS_ANDROID; },
  detectLang: (cmd) => detectCommandLang(cmd),
  parseCommand: (cmd) => parseCommandDetails(cmd),
  get installable() { return !!deferredInstallPrompt; },
  isStandalone: () => isStandaloneApp(),
  computeTimeline: () => computeTimeline(state.scenes, qrTlOpts()),
  drawOpts: () => styleOpts(),
  highlightSegments: (dur, n) => buildHighlightSegments(dur, n),
  drawFrameAt: (ctx, W, H, t, extra = {}) => {
    const tl = computeTimeline(state.scenes, qrTlOpts());
    drawFrame(ctx, W, H, state.scenes, t, tl, styleOpts(extra));
    return tl;
  },
  probeWebCodecs, wcSupported,
  canvasSize: () => canvasSize(),
  pickMime,
  mimeCandidates,
  probeFormat,
};
