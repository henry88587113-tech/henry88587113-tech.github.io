// bgmEngine.js — 배틀링고 · 플레이온 · 읽기클릭 공용 🎵 무료 배경음악(BGM) + 자동 오디오 덕킹 (₩0)
//
//  · 외부 음원 파일·다운로드·유료 API 0건. 브라우저 Web Audio API 로 그 자리에서 합성하는 절차적 루프.
//  · 분위기 3종:
//      bright  — 밝고 경쾌한 아케이드/퀴즈 루프 (96 BPM · 칼림바/마림바) · master 0.36 (2026-12-28 3배 증폭)
//      calm    — 부드럽고 집중되는 앰비언트 루프 (72 BPM · 패드 + 드문 벨)    · master 0.26  (읽기 훈련·학습)
//      mystery — 방탈출·긴장 라이트 미스터리 루프 (80 BPM · 낮은 펄스)        · master 0.28  (방탈출)
//  · master 앞에 가벼운 DynamicsCompressorNode(threshold -14dB · ratio 4 · knee 12 · attack 5ms · release 150ms)
//    → 폰 스피커에서 확실히 들리도록 3배 올려도 클리핑/찢어짐 없이 체감 음량(RMS)을 끌어올린다
//  · 자동 덕킹(필수):
//      TTS / 원어민 MP3 / 효과음 재생 중 → 0.06
//        · speechSynthesis.speaking 자동 감지 (브라우저 내장 음성)
//        · HTMLMediaElement.play() 자동 후크 (모든 <audio> · new Audio())
//        · holdTts()/duck() 명시 호출 (Web Audio 효과음)
//      마이크(SpeechRecognition / 녹음) 활성 중 → 0 (완전 음소거)
//        · setMicActive(true/false) + SpeechRecognition 자동 래핑
//  · 상단 🎵 / 🔇 토글 버튼: localStorage 저장 → 다음 게임·다음 방문에도 유지
//  · 첫 사용자 제스처(pointerdown·touchstart·keydown)에서 AudioContext.resume() (브라우저 자동재생 정책)
//
//  사용(React):
//    import { initBgm, setMood, toggle, isOn, subscribe, holdTts, setMicActive } from '@/lib/bgmEngine';
//    initBgm({ storageKey: 'bl_bgm_v1', defaultMood: 'bright' });
//    setMood('mystery');  holdTts(4000);  setMicActive(true);
//  사용(정적 HTML):
//    <button class="bgm-toggle" type="button">🎵</button>
//    window.BGM_CONFIG = { storageKey: 'readclick_bgm_v1', defaultMood: 'calm', autoToggle: true };
//    <script type="module" src="./bgmEngine.js?v=1.1.6"></script>   ← window.BGM_CONFIG 가 있으면 자동 init
//  QA 훅: window.__bgm.state() / isOn() / setOn() / toggle() / setMood() / holdTts() / setMicActive()

export const BGM_VOL = { bright: 0.36, calm: 0.26, mystery: 0.28, duck: 0.06, mic: 0 };
export const BGM_FADE = 0.12; // setTargetAtTime 시상수(초) — 0.3초 남짓 부드럽게
export const BGM_MOODS = ['bright', 'calm', 'mystery'];
export const BGM_STORAGE_KEY = 'bgm_v1';

let cfg = { storageKey: BGM_STORAGE_KEY, autoToggle: false };
let prefLoaded = false;
let enabled = true;
let mood = 'bright';
let ctx = null;
let master = null;
let bus = null;
let comp = null;
let started = false;
let inited = false;
let schedTimer = 0;
let uiTimer = 0;
let nextBarTime = 0;
let barIdx = 0;
let barsScheduled = 0;
let ttsCount = 0;
let micOn = false;
let micWrappedCount = 0;
let synthWasSpeaking = false;
let gainTarget = 0;
let hidden = false;
let gestureBound = false;
let visBound = false;
let mediaHooked = false;
let srHooked = false;
const ttsTimers = new Set();
const mediaTracked = new WeakSet();
const mediaActive = new Set();
const listeners = new Set();

/* ───────────────────────────── 음악 패턴 (순수 데이터 · 외부 파일 0) ───────────────────────────── */

// MIDI 번호 → 주파수 (A4 = 69 = 440Hz)
function midiToFreq(m) { return 440 * Math.pow(2, (Number(m) - 69) / 12); }

// bright — C 장조 펜타토닉(C D E G A) 칼림바/마림바 루프 · 8마디 · 96 BPM
const BRIGHT = {
  bpm: 96,
  chords: [
    [60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62],
    [60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62],
  ],
  bass: [48, 45, 41, 43, 48, 45, 41, 43],
  lead: [
    [[0, 76, 1], [1, 79, .85], [1.5, 81, .8], [2.5, 79, .8]],
    [[0, 76, .95], [1, 74, .8], [2, 72, .85]],
    [[0.5, 69, .8], [1, 72, .85], [2, 74, .85], [2.5, 76, .85]],
    [[0, 74, .9], [1.5, 67, .75], [2.5, 71, .75]],
    [[0, 79, .95], [1, 76, .85], [2, 74, .8], [3, 72, .8]],
    [[0.5, 69, .8], [1, 72, .85], [2, 76, .85]],
    [[0, 72, .85], [1, 69, .8], [2, 67, .75], [3, 69, .8]],
    [[0, 67, .8], [1.5, 71, .8], [2, 74, .85], [3, 79, .8]],
  ],
  padVol: 0.22, leadVol: 0.48, leadDur: 0.9, bassVol: 0.38, bassBeat2: true, padEvery2: false, pulse: false,
};

// calm — 부드럽고 집중되는 앰비언트 루프 (읽기 훈련·학습) · 8마디 · 72 BPM · 긴 패드 + 성긴 벨
const CALM = {
  bpm: 72,
  chords: [
    [60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 64],
    [60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67],
  ],
  bass: [48, 45, 41, 43, 48, 45, 41, 43],
  lead: [
    [[0, 76, .55], [2, 79, .5]],
    [[0.5, 72, .5], [2.5, 76, .5]],
    [[0, 72, .5], [1.5, 69, .45], [3, 72, .45]],
    [[0, 71, .45], [2, 74, .5]],
    [[0, 76, .5], [1.5, 79, .5], [3, 84, .45]],
    [[0.5, 76, .5], [2, 72, .45]],
    [[0, 69, .5], [2, 72, .5]],
    [[0, 74, .5], [2, 71, .5]],
  ],
  padVol: 0.52, leadVol: 0.66, leadDur: 1.6, bassVol: 0.44, bassBeat2: false, padEvery2: false, pulse: false, // 2026-12-28 실측 RMS ≥ −26 dBFS 맞춤 상향
};

// mystery — A 단조 라이트 미스터리 루프 (방탈출) · 8마디 · 80 BPM · 낮은 펄스 + 성긴 멜로디
const MYSTERY = {
  bpm: 80,
  chords: [
    [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59],
    [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59],
  ],
  bass: [45, 41, 50, 40, 45, 41, 50, 40],
  lead: [
    [[0, 69, .9], [1.5, 76, .65], [2.5, 74, .6], [3.25, 72, .55]],
    [[0, 72, .7], [1, 69, .65], [2.5, 65, .6]],
    [[0, 74, .75], [1.5, 72, .6], [2.5, 69, .6]],
    [[0.5, 71, .65], [1.5, 68, .55], [2.75, 64, .55]],
    [[0, 69, .85], [1, 72, .6], [2, 76, .7], [3, 79, .65]],
    [[0.5, 77, .65], [1.5, 76, .6], [2.5, 72, .55]],
    [[0, 74, .7], [1.5, 77, .6], [2.5, 81, .65]],
    [[0, 80, .65], [1.5, 76, .6], [2.5, 71, .55]],
  ],
  padVol: 0.32, leadVol: 0.48, leadDur: 1.3, bassVol: 0.38, bassBeat2: false, padEvery2: true, pulse: true, pulseFreq: 62, pulseVol: 0.16, // 2026-12-28 실측 RMS ≥ −26 dBFS 맞춤 상향
};

const MOOD_DEFS = { bright: BRIGHT, calm: CALM, mystery: MYSTERY };

/* ───────────────────────────── Web Audio 합성 보이스 (따뜻한 저볼륨) ───────────────────────────── */

function playMallet(t, freq, vol, dur) {
  if (!ctx || !bus) return;
  const a = ctx;
  const v = Math.max(0.0008, vol);
  // 마림바/칼림바 기본음
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, t);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.06);
  // 아주 옅은 4배음 — 칼림바의 반짝임
  const o2 = a.createOscillator();
  o2.type = 'sine';
  o2.frequency.setValueAtTime(freq * 4, t);
  const g2 = a.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.exponentialRampToValueAtTime(v * 0.22, t + 0.006);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  o2.connect(g2); g2.connect(bus);
  o2.start(t); o2.stop(t + 0.2);
}

function playBass(t, freq, vol, dur) {
  if (!ctx || !bus) return;
  const a = ctx;
  const o = a.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(freq, t);
  const lp = a.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(380, t);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, dur));
  o.connect(lp); lp.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.08);
}

function playPad(t, midis, vol, dur) {
  if (!ctx || !bus) return;
  const a = ctx;
  const per = (vol / Math.max(1, midis.length)) * 0.9;
  midis.forEach((m, i) => {
    const f = midiToFreq(m);
    [-5, 5].forEach((det) => {
      const o = a.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      o.detune.setValueAtTime(det, t);
      const lp = a.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(860 + i * 150, t);
      const g = a.createGain();
      const att = Math.min(1.1, dur * 0.3);
      const rel = Math.min(1.3, dur * 0.4);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(per, t + att);
      g.gain.setValueAtTime(per, t + Math.max(att + 0.05, dur - rel));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel * 0.7);
      o.connect(lp); lp.connect(g); g.connect(bus);
      o.start(t); o.stop(t + dur + rel + 0.1);
    });
  });
}

function playPulse(t, freq, vol) {
  if (!ctx || !bus) return;
  const a = ctx;
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, t);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.001, vol), t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + 0.26);
}

/* ───────────────────────────── 오디오 그래프 · 스케줄러 ───────────────────────────── */

function ensureCtx() {
  if (ctx) return ctx;
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    // 가벼운 리미터(컴프레서) — master 바로 앞에서 피크를 누르고 평균 음량(RMS)을 올린다
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.15;
    comp.connect(master);
    bus = ctx.createGain();
    bus.gain.value = 1;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 5600; lp.Q.value = 0.4;
    bus.connect(lp); lp.connect(comp);
    // 은은한 공간감 (짧은 피드백 딜레이)
    const d = ctx.createDelay(0.8); d.delayTime.value = 0.31;
    const fb = ctx.createGain(); fb.gain.value = 0.2;
    const wet = ctx.createGain(); wet.gain.value = 0.16;
    bus.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(comp);
  } catch (_) {
    ctx = null; master = null; bus = null; comp = null;
    return null;
  }
  return ctx;
}

function scheduleBar(def, idx, t0, bar) {
  const n = def.chords.length;
  const i = idx % n;
  const chord = def.chords[i];
  const beat = bar / 4;
  if (!def.padEvery2 || idx % 2 === 0) {
    playPad(t0, chord, def.padVol, def.padEvery2 ? bar * 2 : bar);
  }
  const bassM = def.bass[i];
  if (bassM != null) {
    playBass(t0, midiToFreq(bassM), def.bassVol, bar * 0.9);
    if (def.bassBeat2) playBass(t0 + bar * 0.5, midiToFreq(bassM), def.bassVol * 0.6, bar * 0.4);
  }
  const notes = def.lead[i] || [];
  notes.forEach(([b, m, v]) => {
    playMallet(t0 + b * beat, midiToFreq(m), def.leadVol * (v || 1), def.leadDur);
  });
  if (def.pulse) {
    for (let k = 0; k < 4; k += 1) playPulse(t0 + k * beat, def.pulseFreq || 62, (def.pulseVol || 0.1) * 0.55);
  }
  barsScheduled += 1;
}

function synthSpeaking() {
  try {
    const s = typeof window !== 'undefined' && window.speechSynthesis;
    return !!(s && s.speaking);
  } catch (_) { return false; }
}

function schedule() {
  // 브라우저 내장 TTS(speechSynthesis) 말하는 중 감지 → 자동 덕킹 (180ms 마다 확인)
  const sp = synthSpeaking();
  if (sp !== synthWasSpeaking) { synthWasSpeaking = sp; applyGain(); }

  if (!ctx || !started || !enabled) return;
  try {
    if (ctx.state === 'suspended') { ctx.resume().catch(() => {}); return; }
    const def = MOOD_DEFS[mood] || BRIGHT;
    const bar = (4 * 60) / def.bpm;
    if (!Number.isFinite(nextBarTime) || nextBarTime < ctx.currentTime) nextBarTime = ctx.currentTime + 0.05;
    let guard = 0;
    while (nextBarTime < ctx.currentTime + 0.55 && guard < 8) {
      scheduleBar(def, barIdx, nextBarTime, bar);
      nextBarTime += bar;
      barIdx += 1;
      guard += 1;
    }
  } catch (e) { try { console.warn('[bgm]', e && e.message); } catch (_) {} }
}

function startNow() {
  if (started) return true;
  const a = ensureCtx();
  if (!a) return false;
  try { if (a.state === 'suspended') a.resume().catch(() => {}); } catch (_) {}
  started = true;
  barIdx = 0;
  nextBarTime = a.currentTime + 0.12;
  if (!schedTimer) schedTimer = setInterval(schedule, 180);
  schedule();
  applyGain();
  return true;
}

function mediaBusy() {
  for (const el of Array.from(mediaActive)) {
    try {
      if (!el || el.ended || el.paused) mediaActive.delete(el);
    } catch (_) { mediaActive.delete(el); }
  }
  return mediaActive.size > 0;
}

function micBusy() { return micOn || micWrappedCount > 0; }

function targetGain() {
  if (!enabled || !started || hidden) return 0;
  if (micBusy()) return BGM_VOL.mic;
  if (ttsCount > 0 || synthWasSpeaking || mediaBusy()) return BGM_VOL.duck;
  return BGM_VOL[mood] != null ? BGM_VOL[mood] : 0.1;
}

function applyGain() {
  gainTarget = targetGain();
  if (master && ctx) {
    const now = ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(gainTarget, now, BGM_FADE);
    } catch (_) {
      try { master.gain.value = gainTarget; } catch (__) {}
    }
  }
  updateToggleUi();
}

/* ───────────────────────────── 상황 연동 (TTS·MP3·효과음 덕킹 · 마이크 음소거) ───────────────────────────── */

/** 성우 TTS / 듣기 재생 / 효과음 시작 → 볼륨을 6% 로 부드럽게 낮춘다. 돌려받은 release() 를 재생 종료 때 꼭 호출 */
export function holdTts(maxMs = 30000) {
  ttsCount += 1;
  applyGain();
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    if (timer) clearTimeout(timer);
    ttsTimers.delete(timer);
    ttsCount = Math.max(0, ttsCount - 1);
    applyGain();
  };
  const timer = setTimeout(release, Math.max(600, Number(maxMs) || 30000));
  ttsTimers.add(timer);
  return release;
}

export function beginTts() { return holdTts(); }
export function endTts() { if (ttsCount > 0) { ttsCount -= 1; applyGain(); } }

/** 짧은 효과음(SFX)용 덕킹 — 지정한 시간(ms) 동안만 BGM 볼륨을 낮춘다 */
export function duck(ms = 1200) { return holdTts(ms); }

/** 마이크 음성 인식 중 → BGM 0% (에코·오인식 방지). 끝나면 false → 부드럽게 복귀 */
export function setMicActive(on) {
  const next = !!on;
  if (micOn === next) return;
  micOn = next;
  applyGain();
}

/* ───────────────────────────── 자동 후크 1) <audio>.play() (원어민 MP3 · TTS 오디오) ───────────────────────────── */

function trackMediaStart(el) {
  if (!el || mediaTracked.has(el)) return;
  mediaTracked.add(el);
  const stop = () => { if (mediaActive.delete(el)) applyGain(); };
  ['ended', 'pause', 'error', 'emptied', 'abort'].forEach((ev) => {
    try { el.addEventListener(ev, stop); } catch (_) {}
  });
  try { el.addEventListener('playing', () => { if (!mediaActive.has(el)) { mediaActive.add(el); applyGain(); } }); } catch (_) {}
}

function trackMedia(el) {
  if (!el) return;
  if (!mediaTracked.has(el)) trackMediaStart(el);
  if (!mediaActive.has(el)) { mediaActive.add(el); applyGain(); }
}

function hookMedia() {
  if (mediaHooked || typeof window === 'undefined' || typeof HTMLMediaElement === 'undefined') return;
  mediaHooked = true;
  try {
    const proto = HTMLMediaElement.prototype;
    const origPlay = proto.play;
    if (typeof origPlay === 'function') {
      proto.play = function patchedPlay(...args) {
        try { trackMedia(this); } catch (_) {}
        let p;
        try {
          p = origPlay.apply(this, args);
        } catch (e) {
          try { if (mediaActive.delete(this)) applyGain(); } catch (_) {}
          throw e;
        }
        if (p && typeof p.then === 'function') {
          p.then(() => {
            try { if (this.paused || this.ended) { if (mediaActive.delete(this)) applyGain(); } else trackMedia(this); } catch (_) {}
          }, () => {
            try { if (mediaActive.delete(this)) applyGain(); } catch (_) {}
          });
        }
        return p;
      };
    }
    const origPause = proto.pause;
    if (typeof origPause === 'function') {
      proto.pause = function patchedPause(...args) {
        try { if (mediaActive.delete(this)) applyGain(); } catch (_) {}
        return origPause.apply(this, args);
      };
    }
  } catch (_) {}
}

/* ───────────────────────────── 자동 후크 2) SpeechRecognition (마이크 활성 → 음소거) ───────────────────────────── */

function hookSpeechRecognition() {
  if (srHooked || typeof window === 'undefined') return;
  srHooked = true;
  ['SpeechRecognition', 'webkitSpeechRecognition'].forEach((key) => {
    try {
      const Orig = window[key];
      if (typeof Orig !== 'function' || Orig.__bgmWrapped) return;
      const Wrapped = function BgmSpeechRecognition(...args) {
        const rec = new Orig(...args);
        let active = false;
        const setActive = (v) => {
          if (active === v) return;
          active = v;
          micWrappedCount = Math.max(0, micWrappedCount + (v ? 1 : -1));
          applyGain();
        };
        try {
          const oStart = rec.start ? rec.start.bind(rec) : null;
          const oStop = rec.stop ? rec.stop.bind(rec) : null;
          const oAbort = rec.abort ? rec.abort.bind(rec) : null;
          if (oStart) rec.start = (...a) => {
            setActive(true);
            try { return oStart(...a); } catch (e) { setActive(false); throw e; }
          };
          if (oStop) rec.stop = (...a) => { try { return oStop(...a); } finally { setActive(false); } };
          if (oAbort) rec.abort = (...a) => { try { return oAbort(...a); } finally { setActive(false); } };
          rec.addEventListener('end', () => setActive(false));
          rec.addEventListener('error', () => setActive(false));
        } catch (_) {}
        return rec;
      };
      Wrapped.prototype = Orig.prototype;
      Wrapped.__bgmWrapped = true;
      try {
        Object.defineProperty(window, key, { value: Wrapped, configurable: true, writable: true });
      } catch (_) { window[key] = Wrapped; }
    } catch (_) {}
  });
}

/* ───────────────────────────── 설정 · 토글 버튼 ───────────────────────────── */

function loadPref() {
  try {
    const v = localStorage.getItem(cfg.storageKey);
    enabled = v !== '0';
  } catch (_) { enabled = true; }
}

function savePref() {
  try { localStorage.setItem(cfg.storageKey, enabled ? '1' : '0'); } catch (_) {}
}

function notify() {
  for (const fn of Array.from(listeners)) {
    try { fn(); } catch (_) {}
  }
}

/** React useSyncExternalStore 용 구독 (enabled·mood 바뀔 때 호출) */
export function subscribe(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function isOn() { return enabled; }
export function getMood() { return mood; }

export function setOn(on) {
  enabled = !!on;
  savePref();
  if (enabled) {
    if (!started) startNow();
    else { try { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch (_) {} }
    if (started && ctx) { barIdx = 0; nextBarTime = ctx.currentTime + 0.08; }
  }
  applyGain();
  notify();
  return enabled;
}

export function toggle() {
  // 첫 제스처가 🎵 토글 버튼일 때: pointerdown/touchstart(onGesture)가 startNow()로 켠 직후
  // 같은 탭의 click 이 toggle()을 불러 곧바로 꺼 버리던 버그 수리 — 아직 시작 전이거나
  // AudioContext 가 잠겨(suspended) 있으면 끄지 않고 '켜기(잠금 해제)'만 한다. 두 번째 탭부터 정상 ON/OFF.
  if (enabled && (!started || !ctx || ctx.state === 'suspended')) return setOn(true);
  return setOn(!enabled);
}

export function setMood(next) {
  const m = BGM_MOODS.includes(next) ? next : 'bright';
  if (m === mood) return mood;
  mood = m;
  if (started && ctx) {
    barIdx = 0;
    nextBarTime = ctx.currentTime + 0.08;
  }
  applyGain();
  notify();
  return mood;
}

function btnIcon() { return enabled ? '🎵' : '🔇'; }

function updateToggleUi() {
  try {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('.bgm-toggle').forEach((b) => {
      if (b.dataset && b.dataset.bgmReact === '1') return; // React 컴포넌트가 직접 그림
      const ic = btnIcon();
      if (b.textContent !== ic) b.textContent = ic;
      b.classList.toggle('off', !enabled);
      b.setAttribute('aria-pressed', String(enabled));
      b.setAttribute('aria-label', enabled ? '배경음악 끄기' : '배경음악 켜기');
      b.title = enabled ? '배경음악 끄기' : '배경음악 켜기';
      b.dataset.bgmOn = enabled ? '1' : '0';
      b.dataset.bgmMood = mood;
    });
  } catch (_) {}
}

/** 정적 HTML 의 .bgm-toggle 버튼에 클릭 핸들러를 연결한다 (React 앱은 컴포넌트 onClick 사용) */
export function syncToggle() {
  if (typeof document === 'undefined') return;
  try {
    document.querySelectorAll('.bgm-toggle').forEach((b) => {
      if (b.__bgmBound) return;
      b.__bgmBound = true;
      b.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        try { b.blur(); } catch (_) {}
        toggle();
      });
    });
    updateToggleUi();
  } catch (_) {}
}

/* ───────────────────────────── 자동재생 잠금 해제 · 초기화 ───────────────────────────── */

function bindGestures() {
  if (gestureBound || typeof window === 'undefined' || !window.addEventListener) return;
  gestureBound = true;
  const onGesture = (ev) => {
    // 🎵/🔇 토글 버튼 자체를 첫 제스처로 눌렀을 때는 toggle() 이 켜기/끄기를 직접 처리한다
    // (여기서 startNow()를 불러 켠 뒤 click 의 toggle()이 곧바로 꺼 버리지 않게 한다)
    try {
      const t = ev && ev.target;
      if (t && typeof t.closest === 'function' && t.closest('.bgm-toggle')) return;
    } catch (_) {}
    if (enabled && !started) startNow();
    else if (enabled && started && ctx && ctx.state === 'suspended') { try { ctx.resume().catch(() => {}); } catch (_) {} }
  };
  // click·touchend 추가 — iOS/Android 모든 브라우저에서 첫 탭에 확실히 AudioContext.resume()
  try {
    ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach((ev) => {
      window.addEventListener(ev, onGesture, { capture: true, passive: true });
    });
  } catch (_) {
    ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach((ev) => {
      try { window.addEventListener(ev, onGesture, true); } catch (__) {}
    });
  }
}

function bindVisibility() {
  if (visBound || typeof document === 'undefined' || !document.addEventListener) return;
  visBound = true;
  try {
    document.addEventListener('visibilitychange', () => {
      hidden = !!document.hidden;
      applyGain();
      if (!hidden && enabled && started && ctx && ctx.state === 'suspended') { try { ctx.resume().catch(() => {}); } catch (_) {} }
    });
  } catch (_) {}
}

export function getState() {
  return {
    enabled,
    started,
    mood,
    ctxState: ctx ? ctx.state : 'none',
    gainTarget,
    gain: master && ctx ? Number(master.gain.value.toFixed(4)) : 0,
    compressor: !!comp,
    ttsCount,
    micOn: micBusy(),
    synthSpeaking: synthWasSpeaking,
    mediaActive: mediaBusy(),
    barsScheduled,
    volume: { ...BGM_VOL },
    storageKey: cfg.storageKey,
    normalGain: BGM_VOL[mood] != null ? BGM_VOL[mood] : 0.1,
  };
}

function expose() {
  if (typeof window === 'undefined') return;
  try {
    window.__bgm = {
      isOn, setOn, toggle, setMood, getMood, holdTts, beginTts, endTts, duck, setMicActive, syncToggle, getState,
      state: getState,
      _forceStart: () => startNow(),
    };
    window.BgmEngine = window.__bgm;
  } catch (_) {}
}

/** 시작 때 1번 호출: 저장된 설정 불러오기 · 첫 제스처 잠금 해제 · 자동 후크 · QA 훅 노출 */
export function initBgm(opts = {}) {
  if (opts && opts.storageKey) cfg.storageKey = String(opts.storageKey);
  if (opts && opts.autoToggle != null) cfg.autoToggle = !!opts.autoToggle;
  if (!prefLoaded) {
    loadPref();
    prefLoaded = true;
  }
  if (opts && opts.defaultMood && BGM_MOODS.includes(opts.defaultMood)) {
    if (!inited) mood = opts.defaultMood;
  }
  bindGestures();
  bindVisibility();
  hookMedia();
  hookSpeechRecognition();
  expose();
  if (cfg.autoToggle) {
    syncToggle();
    if (!uiTimer && typeof setInterval === 'function') uiTimer = setInterval(syncToggle, 400);
  }
  inited = true;
  return api;
}

/** 테스트·정리용 (앱에서는 사용 안 함) */
export function _shutdownBgm() {
  if (schedTimer) { clearInterval(schedTimer); schedTimer = 0; }
  if (uiTimer) { clearInterval(uiTimer); uiTimer = 0; }
  ttsTimers.forEach((tm) => clearTimeout(tm));
  ttsTimers.clear();
  mediaActive.clear();
  try { if (ctx && ctx.close) ctx.close(); } catch (_) {}
  ctx = null; master = null; bus = null; comp = null; started = false; ttsCount = 0; micOn = false; micWrappedCount = 0; inited = false;
}

const api = {
  initBgm, isOn, setOn, toggle, setMood, getMood, holdTts, beginTts, endTts, duck, setMicActive,
  syncToggle, subscribe, getState, state: getState,
};
export default api;

// 정적 HTML(읽기클릭) — window.BGM_CONFIG 가 있으면 로드 즉시 자동 init
if (typeof window !== 'undefined' && window.BGM_CONFIG) {
  try { initBgm(window.BGM_CONFIG); } catch (_) {}
}
