/* 배경음악 · 기기 안에서 직접 합성 (저작권/서버비 0원)
   OfflineAudioContext 로 짧은 루프를 만들어 계속 반복 재생합니다. */

const BPM_LOOP = 8; // 초

function makeNoise(ctx, dur = 0.08) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.round(sr * dur));
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function tone(ctx, out, { freq, start, dur, type = "sine", gain = 0.2, attack = 0.006, decay = 0.5 }) {
  const t0 = Math.max(0, start);
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(attack + 0.02, dur));
  o.connect(g);
  g.connect(out);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
  return g;
}

function kick(ctx, out, start, gain = 0.55) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t0 = Math.max(0, start);
  o.type = "sine";
  o.frequency.setValueAtTime(130, t0);
  o.frequency.exponentialRampToValueAtTime(46, t0 + 0.16);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
  o.connect(g); g.connect(out);
  o.start(t0); o.stop(t0 + 0.25);
}

function hat(ctx, out, start, gain = 0.09) {
  const src = ctx.createBufferSource();
  src.buffer = makeNoise(ctx, 0.05);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 7000;
  const g = ctx.createGain();
  const t0 = Math.max(0, start);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
  src.connect(hp); hp.connect(g); g.connect(out);
  src.start(t0); src.stop(t0 + 0.06);
}

function snare(ctx, out, start, gain = 0.16) {
  const src = ctx.createBufferSource();
  src.buffer = makeNoise(ctx, 0.12);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1900;
  bp.Q.value = 0.9;
  const g = ctx.createGain();
  const t0 = Math.max(0, start);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
  src.connect(bp); bp.connect(g); g.connect(out);
  src.start(t0); src.stop(t0 + 0.14);
}

// 화음 (Am - F - C - G)
const PROG = [
  { root: 55.0, chord: [220.0, 261.63, 329.63] },   // A3 C4 E4
  { root: 43.65, chord: [174.61, 220.0, 261.63] },  // F3 A3 C4
  { root: 65.41, chord: [261.63, 329.63, 392.0] },  // C4 E4 G4
  { root: 49.0, chord: [196.0, 246.94, 293.66] },   // G3 B3 D4
];

function buildUpbeat(ctx, out, len) {
  const step = 0.25;                 // 16분음표 감각(120bpm 8분)
  const barLen = len / 4;
  for (let bar = 0; bar < 4; bar++) {
    const t = bar * barLen;
    const p = PROG[bar % 4];
    // 드럼
    for (let b = 0; b < 4; b++) kick(ctx, out, t + b * (barLen / 4), b === 0 ? 0.55 : 0.42);
    snare(ctx, out, t + barLen * 0.25, 0.13);
    snare(ctx, out, t + barLen * 0.75, 0.14);
    for (let i = 0; i < barLen / step; i++) hat(ctx, out, t + i * step, i % 2 === 0 ? 0.075 : 0.045);
    // 베이스
    for (let i = 0; i < 4; i++) {
      tone(ctx, out, { freq: p.root, start: t + i * (barLen / 4), dur: 0.22, type: "triangle", gain: 0.26, decay: 0.2 });
    }
    // 멜로디 아르페지오
    const pattern = [0, 1, 2, 1, 2, 1, 0, 2];
    for (let i = 0; i < 8; i++) {
      const f = p.chord[pattern[i]];
      tone(ctx, out, { freq: f * 2, start: t + i * (barLen / 8), dur: 0.3, type: "sine", gain: 0.12, decay: 0.26 });
    }
  }
}

function buildBright(ctx, out, len) {
  const barLen = len / 4;
  for (let bar = 0; bar < 4; bar++) {
    const t = bar * barLen;
    const p = PROG[bar % 4];
    // 부드러운 패드
    p.chord.forEach((f, i) => {
      tone(ctx, out, { freq: f, start: t, dur: barLen * 0.95, type: "triangle", gain: 0.10, attack: 0.12, decay: 1.2 });
      tone(ctx, out, { freq: f * 2, start: t + 0.02 * i, dur: barLen * 0.8, type: "sine", gain: 0.05, attack: 0.2, decay: 1.0 });
    });
    // 피아노 같은 아르페지오
    const seq = [0, 2, 1, 2, 0, 1, 2, 1];
    for (let i = 0; i < 8; i++) {
      tone(ctx, out, {
        freq: p.chord[seq[i]] * (i % 2 ? 2 : 1),
        start: t + i * (barLen / 8),
        dur: 0.55, type: "sine", gain: 0.075, attack: 0.005, decay: 0.5,
      });
    }
    tone(ctx, out, { freq: p.root / 2, start: t, dur: barLen * 0.9, type: "sine", gain: 0.16, attack: 0.05, decay: 1.0 });
  }
}

function buildCalm(ctx, out, len) {
  const barLen = len / 4;
  for (let bar = 0; bar < 4; bar++) {
    const t = bar * barLen;
    const p = PROG[bar % 4];
    p.chord.forEach((f) => {
      tone(ctx, out, { freq: f, start: t, dur: barLen * 1.05, type: "sine", gain: 0.085, attack: 0.4, decay: 1.6 });
    });
    tone(ctx, out, { freq: p.root, start: t, dur: barLen, type: "sine", gain: 0.13, attack: 0.25, decay: 1.4 });
    // 드문 종소리
    tone(ctx, out, { freq: p.chord[2] * 2, start: t + barLen * 0.5, dur: 1.2, type: "sine", gain: 0.05, attack: 0.01, decay: 1.1 });
  }
}

const BUILDERS = { upbeat: buildUpbeat, bright: buildBright, calm: buildCalm };

/** style 에 맞는 8초 루프 AudioBuffer 생성 (없으면 null) */
export async function buildBgmBuffer(style, sampleRate = 48000) {
  const build = BUILDERS[style];
  if (!build) return null;
  const sr = sampleRate;
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OfflineCtx) return null;
  const ctx = new OfflineCtx(2, Math.round(sr * BPM_LOOP), sr);

  const master = ctx.createGain();
  master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 3;
  master.connect(comp);
  comp.connect(ctx.destination);

  build(ctx, master, BPM_LOOP);

  const buf = await ctx.startRendering();

  // 피크 정규화 (0.6)
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  }
  if (peak > 0.0001) {
    const k = 0.6 / peak;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] *= k;
    }
  }
  return buf;
}

export const BGM_STYLES = [
  { id: "upbeat", name: "경쾌한 비트" },
  { id: "bright", name: "밝은 피아노" },
  { id: "calm", name: "차분한 패드" },
  { id: "none", name: "사용 안 함" },
];
