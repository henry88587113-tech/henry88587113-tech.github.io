/* 영상 스튜디오 · 앱 로직 */
import { LANGS, LANG_BY_ID, defaultVoice, synthesize } from "./tts.js?v=17";
import { buildBgmBuffer } from "./bgm.js?v=17";
import { PRESETS, PALETTES, SOLIDS } from "./presets.js?v=17";
import { computeTimeline, drawFrame, sceneDuration, LEAD_IN, FONT_STACK } from "./render.js?v=17";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const RATIOS = {
  "9:16": { w: 1080, h: 1920, label: "세로 9:16", file: "쇼츠" },
  "16:9": { w: 1920, h: 1080, label: "가로 16:9", file: "가로" },
};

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
  quality: (window.innerWidth < 820 || (navigator.hardwareConcurrency || 8) <= 4) ? "720" : "1080",
  scenes: [],
  resultURL: null,
  resultExt: "mp4",
};

let project = 0;           // 장면 고유 id
let audioCtx = null;
let bgmCache = new Map();
let activeRun = null;      // {cancel}
let saveTimer = null;
let redrawTimer = null;

/* ================= 초기화 ================= */
function init() {
  buildLangGrid();
  buildVoiceSelect();
  buildPresetGrid();
  bindEvents();
  const restored = restoreProject();
  if (!restored) setRatio("9:16", { silent: true });
  syncVoiceUI();
  syncBgmUI();
  syncQualityUI();
  detectFormat();
  if (!restored) goStep(1);
  renderSceneList();
  updateAll();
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
    state.lang = btn.dataset.lang;
    state.voice = defaultVoice(state.lang);
    syncVoiceUI();
    saveProject();
  });
}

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
  const size = RATIOS[ratio];
  $("#preview-size").textContent = `${size.w}×${size.h}`;
  const stage = $("#stage");
  stage.classList.toggle("vertical", ratio === "9:16");
  stage.classList.toggle("horizontal", ratio === "16:9");
  setupCanvasCanvasElement();
  updateAll();
  if (!silent) saveProject();
}

function canvasCtx() {
  const c = $("#canvas");
  if (!c.__ctx) c.__ctx = c.getContext("2d", { alpha: false });
  return c.__ctx;
}

function setupCanvasCanvasElement() {
  const c = $("#canvas");
  const size = RATIOS[state.ratio];
  if (c.width !== size.w || c.height !== size.h) {
    c.width = size.w;
    c.height = size.h;
  }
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

function renderSceneList() {
  const wrap = $("#scene-list");
  const wide = state.ratio === "16:9";
  wrap.innerHTML = state.scenes.map((s, i) => `
    <div class="scene" data-i="${i}">
      <div class="scene-top">
        <span class="scene-idx">${i + 1}</span>
        <span class="scene-kind">${s.kind === "image" ? "사진 장면" : "타이틀 카드"}</span>
        <span class="scene-len" data-role="len"></span>
        <span class="scene-tools">
          <button type="button" class="icon-btn" data-act="up" title="위로" aria-label="위로">↑</button>
          <button type="button" class="icon-btn" data-act="down" title="아래로" aria-label="아래로">↓</button>
          <button type="button" class="icon-btn" data-act="copy" title="복제" aria-label="복제">⧉</button>
          <button type="button" class="icon-btn del" data-act="del" title="삭제" aria-label="삭제">✕</button>
        </span>
      </div>
      <div class="scene-body">
        <div class="thumb ${wide ? "wide" : ""}" data-role="thumb" data-act="show" title="눌러서 이 장면 미리보기">
          <canvas class="thumb-canvas" width="${wide ? 320 : 112}" height="${wide ? 180 : 199}"></canvas>
          <label class="thumb-upload">사진 바꾸기
            <input type="file" accept="image/*" hidden data-act="image">
          </label>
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
        <span class="voice-state" data-role="vstate"></span>
        <button type="button" class="btn ghost small" data-act="listen">음성 듣기</button>
      </div>
    </div>`).join("");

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
  const dur = sceneDuration(s);
  len.textContent = `${dur.toFixed(1)}초${s.audioDur ? "" : " (예상)"}`;
  const vs = el.querySelector('[data-role="vstate"]');
  if (!s.narration.trim()) {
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
  const canvas = el.querySelector("canvas");
  if (s.kind === "image" && s.img && s.img.naturalWidth) {
    if (canvas) canvas.style.display = "none";
    let imgEl = thumb.querySelector("img.scene-img");
    if (!imgEl) {
      imgEl = document.createElement("img");
      imgEl.className = "scene-img";
      thumb.prepend(imgEl);
    }
    imgEl.src = s.imageSrc;
  } else {
    const imgEl = thumb.querySelector("img.scene-img");
    if (imgEl) imgEl.remove();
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
  if (ctxState === "image" && !scene.img) {
    const tmp = { ...scene, kind: "card" };
    drawFrame(c, W, H, [tmp], Math.min(1.2, tl.total * 0.4), tl, {});
  } else {
    drawFrame(c, W, H, one, Math.min(1.2, tl.total * 0.4), tl, {});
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
    addImages(e.target.files);
    e.target.value = "";
  });
  $("#btn-add-card").addEventListener("click", () => addScene({ kind: "card" }));
  $("#btn-add-image").addEventListener("click", () => addScene({ kind: "image" }));

  $("#btn-next").addEventListener("click", () => goStep(Math.min(3, state.step + 1)));
  $("#btn-prev").addEventListener("click", () => goStep(Math.max(1, state.step - 1)));

  $("#btn-voice-test").addEventListener("click", testVoice);
  $("#btn-preview").addEventListener("click", () => previewPlayback());
  $("#btn-play-inline").addEventListener("click", () => { goStep(3, { silent: true }); previewPlayback(); });
  $("#btn-render").addEventListener("click", () => startRender());
  $("#btn-stop").addEventListener("click", () => { if (activeRun) activeRun.cancel(); });
  $("#btn-again").addEventListener("click", () => {
    $("#result-card").hidden = true;
    goStep(3);
  });

  $$("#quality-seg button").forEach((b) => {
    b.addEventListener("click", () => {
      state.quality = b.dataset.quality;
      $$("#quality-seg button").forEach((x) => x.classList.toggle("is-active", x === b));
      saveProject();
    });
  });

  $("#btn-help").addEventListener("click", () => { $("#help-modal").hidden = false; });
  $("#btn-help-close").addEventListener("click", () => { $("#help-modal").hidden = true; });
  $("#help-modal").addEventListener("click", (e) => {
    if (e.target.id === "help-modal") $("#help-modal").hidden = true;
  });
  $("#btn-new").addEventListener("click", resetProject);

  // 장면 목록 이벤트 위임
  const list = $("#scene-list");
  list.addEventListener("input", (e) => {
    const card = e.target.closest(".scene");
    if (!card) return;
    const i = Number(card.dataset.i);
    const f = e.target.dataset.f;
    if (!f || !state.scenes[i]) return;
    state.scenes[i][f] = e.target.value;
    if (f === "narration") {
      const s = state.scenes[i];
      s.audio = null; s.audioDur = null; s.voiceErr = "";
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
    if (e.target.dataset.f === "bg") {
      state.scenes[i].bg = e.target.value.startsWith("s:") ? e.target.value : Number(e.target.value);
      updateSceneCard(i);
      scheduleRedraw();
      saveProject();
    }
    if (e.target.dataset.act === "image") {
      const file = e.target.files && e.target.files[0];
      if (file) setSceneImage(i, file);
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
      state.scenes.splice(i, 1);
      renderSceneList(); updateAll(); saveProject();
    } else if (act === "up" && i > 0) {
      [state.scenes[i - 1], state.scenes[i]] = [state.scenes[i], state.scenes[i - 1]];
      renderSceneList(); updateAll(); saveProject();
    } else if (act === "down" && i < state.scenes.length - 1) {
      [state.scenes[i + 1], state.scenes[i]] = [state.scenes[i], state.scenes[i + 1]];
      renderSceneList(); updateAll(); saveProject();
    } else if (act === "copy") {
      const copy = makeScene({ ...state.scenes[i], imageSrc: state.scenes[i].imageSrc });
      copy.img = state.scenes[i].img;
      state.scenes.splice(i + 1, 0, copy);
      renderSceneList(); updateAll(); saveProject();
    } else if (act === "listen") {
      listenScene(i);
    } else if (act === "show") {
      previewScene = i;
      drawPreview();
      $("#preview-title").textContent = `미리보기 · ${i + 1}번 장면`;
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
  if (n === 3) { updateAll(); probeFormat(); }
  if (!silent) window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ================= 장면 추가/이미지 ================= */
function addScene(extra) {
  const s = makeScene({ kind: extra.kind, bg: state.scenes.length % PALETTES.length });
  state.scenes.push(s);
  renderSceneList(); updateAll(); saveProject();
  const el = sceneEl(state.scenes.length - 1);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function addImages(files) {
  const list = Array.from(files || []).filter((f) => f.type.startsWith("image/"));
  if (!list.length) return;
  toast(`${list.length}장을 장면으로 추가하는 중…`);
  for (const file of list) {
    const dataUrl = await downscaleImage(file);
    const s = makeScene({ kind: "image", imageSrc: dataUrl });
    state.scenes.push(s);
  }
  renderSceneList(); updateAll(); saveProject();
  toast(`사진 ${list.length}장을 장면으로 추가했습니다`, "ok");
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

async function setSceneImage(i, file) {
  const s = state.scenes[i];
  if (!s) return;
  try {
    s.imageSrc = await downscaleImage(file);
    s.kind = "image";
    s.img = await loadImage(s.imageSrc);
    renderSceneList(); updateAll(); saveProject();
    toast("사진을 넣었습니다", "ok");
  } catch (err) {
    toast("사진을 넣지 못했습니다: " + err.message, "err");
  }
}

/* ================= 음성 ================= */
async function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx({ sampleRate: 48000 });
    audioCtx.onstatechange = () => {};
  }
  if (audioCtx.state === "suspended") await audioCtx.resume();
  return audioCtx;
}

function invalidateAllAudio() {
  state.scenes.forEach((s) => { s.audio = null; s.audioDur = null; s.voiceErr = ""; });
  renderSceneList(); updateAll();
}

async function synthScene(i) {
  const s = state.scenes[i];
  if (!s || !s.narration.trim()) return null;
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

async function prepareVoices(onStep) {
  const targets = [];
  state.scenes.forEach((s, i) => { if (s.narration.trim() && !s.audio) targets.push(i); });
  let done = 0;
  const fail = [];
  for (const i of targets) {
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

/* ================= 미리보기 ================= */
function scheduleRedraw() {
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(() => drawPreview(), 60);
}

let previewScene = 0;

function drawPreview() {
  const c = $("#canvas");
  const ctx = canvasCtx();
  const tl = computeTimeline(state.scenes);
  let t = 0;
  if (state.scenes.length) {
    const i = Math.min(previewScene, state.scenes.length - 1);
    t = Math.min(tl.total - 0.01, tl.starts[i] + Math.min(0.7, tl.durs[i] * 0.3));
  }
  drawFrame(ctx, c.width, c.height, state.scenes, t, tl, { brandTag: state.brandTag });
  $("#stage-empty").hidden = state.scenes.length > 0;
}

function updateAll() {
  drawPreview();
  updateSummary();
  const tl = computeTimeline(state.scenes);
  const n = state.scenes.length;
  $("#preview-meta").textContent = `장면 ${n}개 · ${n ? tl.total.toFixed(1) : "0.0"}초`;
}

function updateSummary() {
  const tl = computeTimeline(state.scenes);
  const narrated = state.scenes.filter((s) => s.narration.trim()).length;
  const ready = state.scenes.filter((s) => s.audio).length;
  const size = RATIOS[state.ratio];
  $("#summary").innerHTML = `
    <div class="sum-item"><div class="k">화면</div><div class="v">${size.label}</div></div>
    <div class="sum-item"><div class="k">장면</div><div class="v">${state.scenes.length}개</div></div>
    <div class="sum-item"><div class="k">영상 길이</div><div class="v">${state.scenes.length ? tl.total.toFixed(1) + "초" : "-"}</div></div>
    <div class="sum-item"><div class="k">음성</div><div class="v">${narrated ? `${ready}/${narrated} 준비` : "없음"}</div></div>`;
}

/* ================= 렌더링(재생/녹화) ================= */
function pickMime() {
  if (typeof MediaRecorder === "undefined") return "";
  // 오디오 코덱은 브라우저가 고르게 둡니다.
  // (크롬은 AAC 인코더가 없어 mp4a 를 지정하면 실패하고, 엣지·사파리는 AAC를 고릅니다)
  const list = [
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const m of list) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (_) { /* 무시 */ }
  }
  return "";
}

// 실제로 어떤 형식이 나오는지(브라우저가 몰래 다른 코덱을 고르기도 함)
function formatInfo(actualMime) {
  const m = String(actualMime || pickMime() || "");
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

// 실제로 어떤 코덱이 나오는지 확인 (브라우저가 몰래 다른 코덱을 고르므로 실측)
let formatProbed = false;
async function probeFormat() {
  if (formatProbed || typeof MediaRecorder === "undefined") return;
  formatProbed = true;
  try {
    const ac = await ensureAudio();
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const cx = c.getContext("2d");
    cx.fillStyle = "#000"; cx.fillRect(0, 0, 64, 64);
    const st = c.captureStream(5);
    const dest = ac.createMediaStreamDestination();
    const osc = ac.createOscillator();
    const g = ac.createGain(); g.gain.value = 0.0001;
    osc.connect(g); g.connect(dest); osc.start();
    const mixed = new MediaStream([...st.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(mixed, { mimeType: pickMime(), videoBitsPerSecond: 200000 });
    const done = new Promise((r) => { rec.onstop = r; });
    rec.start();
    const actual = rec.mimeType;
    try { rec.stop(); } catch (_) {}
    await Promise.race([done, new Promise((r) => setTimeout(r, 2000))]);
    st.getTracks().forEach((t) => t.stop());
    try { osc.stop(); } catch (_) {}
    state.actualMime = actual || pickMime();
    paintFormatBadge(state.actualMime);
  } catch (_) {
    paintFormatBadge(pickMime());
  }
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
      ? "영상 길이만큼 실제로 재생하며 만듭니다. 20초 영상은 약 20초 걸립니다. 만드는 동안 이 화면을 닫지 마세요."
      : "이 브라우저는 WebM으로 저장됩니다(유튜브 업로드 가능). 틱톡·인스타용 MP4는 크롬 최신 버전이나 엣지에서 저장하세요.";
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

async function runTimeline({ mode, onProgress }) {
  const ac = await ensureAudio();
  const scenes = state.scenes;
  const tl = computeTimeline(scenes);

  setupCanvasCanvasElement();
  const c = $("#canvas");
  const W = c.width, H = c.height;
  const ctx = canvasCtx();

  drawFrame(ctx, W, H, scenes, LEAD_IN + 0.02, tl, { brandTag: state.brandTag });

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

  // 목소리
  scenes.forEach((s, i) => {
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

  if (mode === "record") {
    const stream = c.captureStream(30);
    videoTrack = stream.getVideoTracks()[0];
    const mixed = new MediaStream();
    if (videoTrack) mixed.addTrack(videoTrack);
    dest.stream.getAudioTracks().forEach((tr) => mixed.addTrack(tr));
    const mime = pickMime();
    const opts = {
      videoBitsPerSecond: state.quality === "1080" ? 8000000 : 4500000,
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
    let watchdog = 0;

    const cleanup = () => {
      cancelAnimationFrame(raf);
      clearTimeout(watchdog);
      sources.forEach((s) => { try { s.stop(); } catch (_) {} });
      try { bgmGain.disconnect(); } catch (_) {}
      try { voiceGain.disconnect(); } catch (_) {}
    };

    const finish = async (cancelled) => {
      if (stopped) return;
      stopped = true;
      cleanup();
      let blob = null;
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
        }
      }
      try { master.disconnect(); } catch (_) {}
      resolve({ blob, cancelled, error: recError });
    };

    const tick = () => {
      if (stopped) return;
      const now = ac.currentTime - t0;
      const t = Math.max(0, Math.min(tl.total, now));
      drawFrame(ctx, W, H, scenes, t, tl, { brandTag: state.brandTag });
      if (onProgress) onProgress(Math.max(0, Math.min(1, now / tl.total)), Math.max(0, now), tl.total);
      if (now >= tl.total + 0.05) { finish(false); return; }
      if (recError) { finish(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    // 화면이 백그라운드로 가면 requestAnimationFrame이 멈추므로 안전장치
    watchdog = setTimeout(() => { if (!stopped) finish(false); }, (tl.total + 6) * 1000);

    activeRun = { cancel: () => finish(true) };
  }).finally(() => { activeRun = null; });
}

function setBusyUI(busy, label) {
  $("#btn-preview").disabled = busy;
  $("#btn-render").disabled = busy;
  $("#btn-stop").hidden = !busy;
  $("#live-dot").classList.toggle("busy", !!busy);
  $("#progress-wrap").hidden = !busy;
  if (label) $("#progress-text").textContent = label;
}

async function previewPlayback() {
  if (!state.scenes.length) { toast("먼저 장면을 만들어 주세요"); return; }
  if (activeRun) return;
  try {
    setBusyUI(true, "음성 준비 중…");
    const { fail } = await prepareVoices((d, n) => {
      if (n) $("#progress-text").textContent = `음성 준비 중… ${d}/${n}`;
    });
    if (fail.length) toast(`음성 ${fail.length}개를 만들지 못했습니다 (나머지로 재생)`, "err");
    updateAll();
    setBusyUI(true, "미리보기 재생 중…");
    let last = 0;
    const { cancelled } = await runTimeline({
      mode: "preview",
      onProgress: (p, t, total) => {
        $("#progress-bar").style.width = (p * 100).toFixed(1) + "%";
        $("#progress-time").textContent = `${t.toFixed(1)} / ${total.toFixed(1)}초`;
        last = p;
      },
    });
    setBusyUI(false);
    $("#progress-bar").style.width = "0%";
    $("#progress-text").textContent = cancelled ? "미리보기를 멈췄습니다" : "미리보기 끝";
    $("#progress-wrap").hidden = false;
    setTimeout(() => { if (!activeRun) $("#progress-wrap").hidden = true; }, 2500);
    drawPreview();
  } catch (err) {
    setBusyUI(false);
    toast("미리보기 실패: " + (err.message || err), "err");
    console.error(err);
  }
}

async function startRender() {
  if (!state.scenes.length) { toast("먼저 장면을 만들어 주세요"); return; }
  if (typeof MediaRecorder === "undefined") {
    toast("이 브라우저는 영상 저장을 지원하지 않습니다. 크롬 최신 버전을 써 주세요.", "err");
    return;
  }
  if (activeRun) return;

  $("#result-card").hidden = true;
  try {
    setBusyUI(true, "음성 준비 중…");
    const { fail } = await prepareVoices((d, n) => {
      if (n) $("#progress-text").textContent = `음성 준비 중… ${d}/${n}`;
    });
    if (fail.length) toast(`음성 ${fail.length}개 실패 — 그 장면은 무음으로 만듭니다`, "err");
    updateAll();

    const tl = computeTimeline(state.scenes);
    setBusyUI(true, `영상 만드는 중… ${tl.total.toFixed(0)}초짜리`);
    const { blob, cancelled, error } = await runTimeline({
      mode: "record",
      onProgress: (p, t, total) => {
        $("#progress-bar").style.width = (p * 100).toFixed(1) + "%";
        $("#progress-time").textContent = `${t.toFixed(1)} / ${total.toFixed(1)}초`;
      },
    });
    setBusyUI(false);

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
    setBusyUI(false);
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

  const info = formatInfo(blob.type);
  const isMp4 = info.isMp4;
  const ext = info.ext;
  const name = (state.brandName || "영상") + "_" + RATIOS[state.ratio].file + "_" + stamp() + "." + ext;

  const v = $("#result-video");
  v.src = url;
  v.onloadedmetadata = () => { try { v.currentTime = Math.min(0.6, (v.duration || 1) * 0.05); } catch (_) {} };
  const a = $("#btn-download");
  a.href = url;
  a.download = name;

  const mb = blob.size / (1024 * 1024);
  const codecTxt = isMp4 ? (info.aac ? "H.264 + AAC" : "H.264") : (info.opus ? "VP9/VP8 + Opus" : "WebM");
  $("#result-desc").textContent =
    `${isMp4 ? "MP4" : "WebM"} (${codecTxt}) · ${mb.toFixed(1)}MB · ${RATIOS[state.ratio].label} · ${state.quality}p 설정`;
  $("#result-note").textContent = !isMp4
    ? "WebM 파일입니다. 유튜브에는 바로 올릴 수 있습니다. 틱톡·인스타그램은 MP4를 요구하니, 휴대폰이나 엣지 브라우저에서 다시 만들면 MP4로 저장됩니다."
    : (info.aac
      ? "유튜브·틱톡·인스타그램에 그대로 올릴 수 있는 형식입니다."
      : "MP4 파일입니다. 유튜브에는 그대로 올릴 수 있습니다. 틱톡·인스타그램은 AAC 오디오를 요구하므로, 그쪽에 올릴 때는 휴대폰이나 엣지 브라우저에서 만드는 편이 안전합니다.");
  $("#result-card").hidden = false;
  $("#result-card").scrollIntoView({ behavior: "smooth", block: "start" });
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
      v: 1,
      ratio: state.ratio,
      lang: state.lang,
      voice: state.voice,
      rate: state.rate,
      brandTag: state.brandTag,
      brandName: state.brandName,
      presetId: state.presetId,
      bgm: state.bgm,
      quality: state.quality,
      scenes: state.scenes.map((s) => ({
        id: s.id, kind: s.kind, bg: s.bg, title: s.title, subtitle: s.subtitle,
        narration: s.narration, holdDur: s.holdDur, imageSrc: s.kind === "image" ? s.imageSrc : null,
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
    state.voice = d.voice || defaultVoice(state.lang);
    state.rate = d.rate || "+0%";
    state.brandTag = d.brandTag || "";
    state.brandName = d.brandName || "";
    state.presetId = d.presetId || null;
    state.bgm = d.bgm || { style: "upbeat", volume: 0.14 };
    state.quality = d.quality === "720" ? "720" : "1080";
    state.scenes = d.scenes.map((s) => makeScene({
      kind: s.kind, bg: s.bg, title: s.title, subtitle: s.subtitle,
      narration: s.narration, holdDur: s.holdDur, imageSrc: s.imageSrc,
    }));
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
  state.scenes = [];
  state.brandTag = "";
  state.brandName = "";
  state.presetId = null;
  state.lang = "ko";
  state.voice = defaultVoice("ko");
  state.rate = "+0%";
  state.bgm = { style: "upbeat", volume: 0.14 };
  $("#rate-select").value = state.rate;
  $("#bgm-select").value = "upbeat";
  $("#bgm-volume").value = 14;
  $("#bgm-vol-label").textContent = "14%";
  $$(".preset-btn").forEach((b) => b.classList.remove("is-active"));
  syncVoiceUI();
  setRatio("9:16", { silent: true });
  renderSceneList(); updateAll();
  goStep(1);
  toast("새로 시작합니다");
}

/* ================= 기타 ================= */
function syncQualityUI() {
  $$("#quality-seg button").forEach((b) => b.classList.toggle("is-active", b.dataset.quality === state.quality));
}

function syncBgmUI() {
  $("#bgm-select").value = state.bgm.style;
  $("#bgm-volume").value = Math.round(state.bgm.volume * 100);
  $("#bgm-vol-label").textContent = `${Math.round(state.bgm.volume * 100)}%`;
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
  computeTimeline: () => computeTimeline(state.scenes),
  pickMime,
};
