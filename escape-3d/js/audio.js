/**
 * escape-3d · audio.js — Web Audio 효과음 (외부 파일 0개, 전부 합성)
 * 문 열림 · 정답 딩동 · 오답 버저 · 보스 문 열림 · 탈출 팡파레 · 점프 · 클릭
 */

let ctx = null;
let master = null;
let noiseBuf = null;

export function ensureAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
      // 1초 화이트노이즈 버퍼 (whoosh용)
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  } catch (e) {
    return null;
  }
}

function now() { return ctx ? ctx.currentTime : 0; }

function tone({ freq = 440, to = null, type = 'sine', dur = 0.2, vol = 0.2, delay = 0, attack = 0.008, vibrato = 0 }) {
  if (!ctx) return;
  const t0 = now() + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  if (vibrato) {
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = vibrato;
    lg.gain.value = freq * 0.06;
    lfo.connect(lg); lg.connect(osc.frequency);
    lfo.start(t0); lfo.stop(t0 + dur + 0.05);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.03);
}

function noise({ dur = 0.4, vol = 0.18, delay = 0, f0 = 400, f1 = 3000, q = 1.2 }) {
  if (!ctx || !noiseBuf) return;
  const t0 = now() + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.Q.value = q;
  flt.frequency.setValueAtTime(f0, t0);
  flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(flt); flt.connect(g); g.connect(master);
  src.start(t0); src.stop(t0 + dur + 0.05);
}

function bell(freq, delay = 0, vol = 0.22, dur = 0.5) {
  tone({ freq, type: 'sine', dur, vol, delay });
  tone({ freq: freq * 2, type: 'sine', dur: dur * 0.7, vol: vol * 0.35, delay });
  tone({ freq: freq * 3.01, type: 'triangle', dur: dur * 0.35, vol: vol * 0.18, delay });
}

export const Sfx = {
  unlock() { ensureAudio(); },
  click() { if (!ensureAudio()) return; tone({ freq: 660, to: 760, type: 'triangle', dur: 0.07, vol: 0.12 }); },
  jump() { if (!ensureAudio()) return; tone({ freq: 320, to: 640, type: 'sine', dur: 0.18, vol: 0.16 }); },
  step() { if (!ensureAudio()) return; tone({ freq: 170, to: 120, type: 'triangle', dur: 0.05, vol: 0.035 }); },
  correct() {
    if (!ensureAudio()) return;
    // 딩동!
    bell(1318.5, 0, 0.24, 0.45);
    bell(1046.5, 0.14, 0.24, 0.65);
  },
  wrong() {
    if (!ensureAudio()) return;
    // 버저 — 낮게 두 번
    tone({ freq: 155, to: 130, type: 'sawtooth', dur: 0.2, vol: 0.16, delay: 0, vibrato: 26 });
    tone({ freq: 155, to: 120, type: 'sawtooth', dur: 0.24, vol: 0.16, delay: 0.22, vibrato: 26 });
    tone({ freq: 110, type: 'square', dur: 0.18, vol: 0.06, delay: 0.02 });
  },
  doorOpen() {
    if (!ensureAudio()) return;
    // 스르륵 — whoosh + 밝은 3음 아르페지오
    noise({ dur: 0.55, vol: 0.16, f0: 260, f1: 2600, q: 1.1 });
    tone({ freq: 392, type: 'triangle', dur: 0.4, vol: 0.16, delay: 0.04 });
    tone({ freq: 523.25, type: 'triangle', dur: 0.4, vol: 0.16, delay: 0.14 });
    tone({ freq: 783.99, type: 'triangle', dur: 0.5, vol: 0.16, delay: 0.24 });
  },
  bossOpen() {
    if (!ensureAudio()) return;
    noise({ dur: 1.0, vol: 0.2, f0: 180, f1: 3200, q: 0.9 });
    tone({ freq: 130.8, to: 65.4, type: 'sawtooth', dur: 0.9, vol: 0.16, delay: 0, vibrato: 5 });
    const notes = [261.6, 329.6, 392, 523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      tone({ freq: f, type: 'triangle', dur: 0.55, vol: 0.18, delay: 0.15 + i * 0.1 });
      bell(f * 2, 0.15 + i * 0.1, 0.08, 0.4);
    });
    // 반짝임
    for (let i = 0; i < 6; i++) tone({ freq: 2200 + Math.random() * 1600, type: 'sine', dur: 0.16, vol: 0.05, delay: 0.6 + i * 0.07 });
  },
  escape() {
    if (!ensureAudio()) return;
    // 팡파레 — C 장조 아르페지오 + 화음
    const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5, 1568, 2093];
    seq.forEach((f, i) => {
      const d = i < 3 ? 0.12 : i < 6 ? 0.14 : 0.18;
      tone({ freq: f, type: 'triangle', dur: 0.34, vol: 0.2, delay: i * 0.11 });
      tone({ freq: f * 0.5, type: 'square', dur: 0.24, vol: 0.05, delay: i * 0.11 });
    });
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => bell(f, 1.05, 0.2, 1.3));
    noise({ dur: 0.8, vol: 0.14, f0: 800, f1: 5000, q: 0.8, delay: 0.95 });
    for (let i = 0; i < 12; i++) tone({ freq: 2400 + Math.random() * 2200, type: 'sine', dur: 0.2, vol: 0.045, delay: 1.0 + i * 0.07 });
  },
  record() {
    if (!ensureAudio()) return;
    bell(1568, 0, 0.16, 0.4);
    bell(2093, 0.12, 0.16, 0.6);
  },
};
