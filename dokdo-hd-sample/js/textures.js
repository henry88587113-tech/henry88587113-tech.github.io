// Texture sources: verified Wikimedia Commons photos (crops) + procedural canvas textures.
import * as THREE from "../vendor/three.module.min.js";
import { makeCanvas, canvasTex, mulberry32, fbm, clamp } from "./util.js";

/* ------------------------------------------------------------------ photo texture loading */

const PHOTO_FILES = {
  seoulBackdrop: "seoul-backdrop.jpg",   // Gwanghwamun December 2023 (CC0) — Bugaksan skyline
  cloudSky: "cloud-sky.jpg",             // Kwanghwamun.JPG (Public domain) — cumulus sky band
  dokdoBackdrop: "dokdo-backdrop.jpg",   // Korea.net Honorary Reporters Dokdo 01 (CC BY-SA 2.0) — Dongdo vista
  dokdoRock: "dokdo-rock.jpg",           // Dokdo-West-Isle.JPG (CC BY-SA 3.0) — cliff face texture
  sign: "gate-sign.jpg",                 // Gwanghwamun Close Up of Roof and Title (CC0) — 光化門 signboard
  dancheong: "gate-dancheong.jpg",       // CC0 — bracket-set dancheong frieze
  lotus: "gate-lotus.jpg",               // CC0 — lotus beam band
  lattice: "gate-lattice.jpg",           // CC0 — lattice windows
  eave: "gate-eave.jpg",                 // CC0 — round tile ends + rafter ends
  roof: "gate-roof.jpg",                 // CC0 — giwa roof tiles
  wallBrick: "gate-wall-brick.jpg",      // CC0 — patterned brick palace wall
};

// Photos are kept in display (sRGB) numbers: custom shaders output them directly.
export async function loadPhotos(base = "./assets/") {
  const loader = new THREE.TextureLoader();
  const entries = Object.entries(PHOTO_FILES);
  const out = {};
  let done = 0;
  await Promise.all(entries.map(([key, file]) =>
    new Promise((resolve, reject) => {
      loader.load(base + file, (t) => {
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        out[key] = t; done++;
        if (window.__HD_PROGRESS__) window.__HD_PROGRESS__(done / entries.length * 0.5);
        resolve();
      }, undefined, (e) => reject(new Error("texture load failed: " + file)));
    })
  ));
  return out;
}

/* ------------------------------------------------------------------ procedural textures */

export function makePavingTexture() {
  const S = 1024, c = makeCanvas(S, S), g = c.getContext("2d");
  const rng = mulberry32(4242);
  g.fillStyle = "#9c978a"; g.fillRect(0, 0, S, S);
  const N = 8, cell = S / N;
  for (let j = 0; j < N; j++) {
    const off = (j % 2) ? cell / 2 : 0;
    for (let i = -1; i < N; i++) {
      const x = i * cell + off, y = j * cell;
      const l = 69 + (rng() - 0.5) * 9;
      const warm = rng() * 5;
      g.fillStyle = `hsl(${38 + warm}, ${7 + rng() * 4}%, ${l}%)`;
      g.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      // subtle top-left highlight and bottom-right shade
      g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(x + 2, y + 2, cell - 4, 3);
      g.fillStyle = "rgba(0,0,0,0.10)"; g.fillRect(x + 2, y + cell - 5, cell - 4, 3);
      // granite speckles
      for (let k = 0; k < 26; k++) {
        const px = x + 4 + rng() * (cell - 8), py = y + 4 + rng() * (cell - 8);
        const dark = rng() > 0.5;
        g.fillStyle = dark ? "rgba(60,58,52,0.16)" : "rgba(255,255,250,0.22)";
        const r = 0.6 + rng() * 1.8;
        g.beginPath(); g.arc(px, py, r, 0, 6.3); g.fill();
      }
    }
  }
  // joints
  g.strokeStyle = "rgba(72,68,60,0.9)"; g.lineWidth = 3;
  for (let j = 0; j <= N; j++) { g.beginPath(); g.moveTo(0, j * cell); g.lineTo(S, j * cell); g.stroke(); }
  for (let j = 0; j < N; j++) {
    const off = (j % 2) ? cell / 2 : 0;
    for (let i = 0; i <= N; i++) { const x = ((i * cell + off) % S); g.beginPath(); g.moveTo(x, j * cell); g.lineTo(x, (j + 1) * cell); g.stroke(); }
  }
  return canvasTex(c, { repeat: [1, 1] });
}

// large cut-stone blocks (Gwanghwamun stone base / woldae terrace)
export function makeGraniteBlockTexture({ seed = 11, cols = 5, rows = 9, baseL = 80, warm = 34, sat = 8 } = {}) {
  const S = 1024, c = makeCanvas(S, S), g = c.getContext("2d");
  const rng = mulberry32(seed);
  g.fillStyle = "#5b564c"; g.fillRect(0, 0, S, S);
  const bw = S / cols, bh = S / rows;
  for (let j = 0; j < rows; j++) {
    const off = (j % 2) ? bw * 0.5 : 0;
    for (let i = -1; i < cols; i++) {
      const x = i * bw + off, y = j * bh;
      const l = baseL + (rng() - 0.5) * 10;
      g.fillStyle = `hsl(${warm + rng() * 8}, ${sat + rng() * 4}%, ${l}%)`;
      g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      g.fillStyle = "rgba(255,255,255,0.14)"; g.fillRect(x + 3, y + 3, bw - 6, 3);
      g.fillStyle = "rgba(0,0,0,0.16)"; g.fillRect(x + 3, y + bh - 7, bw - 6, 4);
      g.fillStyle = "rgba(0,0,0,0.07)"; g.fillRect(x + bw - 8, y + 3, 5, bh - 6);
      // weathered speckles + faint drip streaks
      for (let k = 0; k < 40; k++) {
        const px = x + 4 + rng() * (bw - 8), py = y + 4 + rng() * (bh - 8);
        g.fillStyle = rng() > 0.5 ? "rgba(50,45,38,0.13)" : "rgba(255,252,240,0.16)";
        g.beginPath(); g.arc(px, py, 0.7 + rng() * 2.2, 0, 6.3); g.fill();
      }
    }
  }
  // overall soft weather stain
  const grad = g.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, "rgba(70,60,45,0.10)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.0)");
  grad.addColorStop(1, "rgba(60,55,45,0.14)");
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  return canvasTex(c, { repeat: [1, 1] });
}

export function makeWoodTexture({ seed = 3, hue = 12, sat = 62, light = 26, vertical = true } = {}) {
  const W = 256, H = 512, c = makeCanvas(W, H), g = c.getContext("2d");
  const rng = mulberry32(seed);
  g.fillStyle = `hsl(${hue},${sat}%,${light}%)`; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 180; i++) {
    const x = rng() * W;
    g.strokeStyle = `hsla(${hue + (rng() - 0.5) * 8}, ${sat}%, ${light + (rng() - 0.5) * 14}%, 0.5)`;
    g.lineWidth = 0.6 + rng() * 2.2;
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + (rng() - 0.5) * 14, H * 0.33, x + (rng() - 0.5) * 14, H * 0.66, x + (rng() - 0.5) * 8, H);
    g.stroke();
  }
  const t = canvasTex(c, { repeat: [1, 1] });
  return t;
}

export function makeGrassTexture() {
  const S = 512, c = makeCanvas(S, S), g = c.getContext("2d");
  const rng = mulberry32(99);
  g.fillStyle = "#5f8f3c"; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 6000; i++) {
    const x = rng() * S, y = rng() * S;
    const h = 88 + rng() * 34, l = 32 + rng() * 22;
    g.fillStyle = `hsla(${h}, ${46 + rng() * 20}%, ${l}%, 0.55)`;
    g.beginPath(); g.ellipse(x, y, 1.5 + rng() * 4, 1 + rng() * 2.4, rng() * 3.14, 0, 6.3); g.fill();
  }
  // soft patches
  for (let i = 0; i < 40; i++) {
    const x = rng() * S, y = rng() * S, r = 20 + rng() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rng() > 0.5 ? "rgba(180,205,90,0.16)" : "rgba(40,90,40,0.16)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return canvasTex(c, { repeat: [1, 1] });
}

// Taegeukgi (flag of the Republic of Korea) drawn crisply on canvas
export function makeTaegeukgiTexture() {
  const W = 1024, H = Math.round(1024 * 2 / 3), c = makeCanvas(W, H), g = c.getContext("2d");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
  const cx = W / 2, cy = H / 2, R = H * 0.24;

  // taegeuk, tilted -33 degrees (red upper-left, blue lower-right)
  g.save();
  g.translate(cx, cy); g.rotate(-Math.PI * 33 / 180);
  g.fillStyle = "#cd2e3a";
  g.beginPath(); g.arc(0, 0, R, Math.PI, 2 * Math.PI); g.fill();            // red top half
  g.fillStyle = "#0047a0";
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI); g.fill();                       // blue bottom half
  g.fillStyle = "#cd2e3a";
  g.beginPath(); g.arc(-R / 2, 0, R / 2, 0, 2 * Math.PI); g.fill();          // red bulge (left)
  g.fillStyle = "#0047a0";
  g.beginPath(); g.arc(R / 2, 0, R / 2, 0, 2 * Math.PI); g.fill();           // blue bulge (right)
  g.restore();

  // trigrams: ☰ (geon) top-left, ☵ (gam) top-right, ☲ (ri) bottom-left, ☷ (gon) bottom-right
  const bar = (x, y, w, h) => g.fillRect(x - w / 2, y - h / 2, w, h);
  function trigram(angDeg, pattern) { // pattern: 1 = solid, 0 = broken
    const a = angDeg * Math.PI / 180;
    const dist = H * 0.335;
    const tx = cx + Math.cos(a) * dist, ty = cy + Math.sin(a) * dist;
    g.save();
    g.translate(tx, ty);
    g.rotate(a + Math.PI / 2);          // bars perpendicular to the diagonal
    const bw = H * 0.26, bh = H * 0.038, gap = H * 0.028, sp = H * 0.062;
    g.fillStyle = "#1b1b1b";
    pattern.forEach((solid, i) => {
      const y = (i - 1) * sp;
      if (solid) bar(0, y, bw, bh);
      else { bar(-bw * 0.30, y, bw * 0.36, bh); bar(bw * 0.30, y, bw * 0.36, bh); }
    });
    g.restore();
  }
  trigram(-135, [1, 1, 1]);  // ☰ top-left
  trigram(-45, [0, 1, 0]);   // ☵ top-right
  trigram(135, [1, 0, 1]);   // ☲ bottom-left
  trigram(45, [0, 0, 0]);    // ☷ bottom-right

  return canvasTex(c);
}

// Dokdo stone marker face
export function makeDokdoMarkerTexture() {
  const W = 768, H = 384, c = makeCanvas(W, H), g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#e9e2d2"); grad.addColorStop(1, "#c9bfa8");
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // rock speckle
  const rng = mulberry32(5);
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = rng() > 0.5 ? "rgba(90,80,60,0.10)" : "rgba(255,255,245,0.14)";
    g.beginPath(); g.arc(rng() * W, rng() * H, 0.8 + rng() * 2.4, 0, 6.3); g.fill();
  }
  g.fillStyle = "#9c2d23";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = '900 190px "Noto Serif CJK KR", "Noto Serif KR", "Nanum Myeongjo", "Batang", serif';
  g.fillText("독 도", W / 2, H * 0.42);
  g.font = '700 52px "Baloo 2", "Noto Sans CJK KR", sans-serif';
  g.fillStyle = "#7d231b";
  g.fillText("DOKDO · 대한민국", W / 2, H * 0.80);
  return canvasTex(c);
}

// modern city building windows (used on the Haemi/Seoul backdrop blocks)
export function makeWindowTexture({ seed = 21, cols = 6, rows = 12, hue = 208 } = {}) {
  const W = 256, H = 512, c = makeCanvas(W, H), g = c.getContext("2d");
  const rng = mulberry32(seed);
  g.fillStyle = `hsl(${hue}, 12%, 76%)`; g.fillRect(0, 0, W, H);
  const cw = W / cols, ch = H / rows;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const lit = rng() > 0.86;
    g.fillStyle = lit ? "rgba(255,236,186,0.8)" : `hsla(${hue}, 26%, ${50 + rng() * 16}%, 0.85)`;
    g.fillRect(i * cw + 3, j * ch + 3, cw - 6, ch - 7);
    g.fillStyle = "rgba(255,255,255,0.26)";
    g.fillRect(i * cw + 3, j * ch + 3, cw - 6, 2);
  }
  return canvasTex(c, { repeat: [1, 1] });
}

// Heavy wooden palace gate doors (dark red planks with brass studs)
export function makeDoorTexture() {
  const W = 256, H = 512, c = makeCanvas(W, H), g = c.getContext('2d');
  const rng = mulberry32(314);
  g.fillStyle = '#5a2019'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `hsl(${6 + rng() * 6}, ${52 + rng() * 10}%, ${17 + rng() * 8}%)`;
    g.fillRect(i * (W / 8), 0, W / 8 - 2, H);
  }
  // frame
  g.strokeStyle = '#2e100c'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
  g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
  // brass studs
  for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) {
    const x = 34 + i * (W - 68) / 3, y = 60 + j * (H - 120) / 5;
    g.fillStyle = '#c9a54a'; g.beginPath(); g.arc(x, y, 7, 0, 6.3); g.fill();
    g.fillStyle = 'rgba(255,240,190,0.7)'; g.beginPath(); g.arc(x - 2, y - 2, 2.4, 0, 6.3); g.fill();
  }
  return canvasTex(c);
}

// soft radial glow sprite (sun, lighthouse lamp)
export function makeGlowTexture(inner = "rgba(255,244,214,1)", outer = "rgba(255,244,214,0)") {
  const S = 256, c = makeCanvas(S, S), g = c.getContext("2d");
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, inner.replace(/1\)$/, "0.45)")); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// foam ring texture (white, noisy ring with alpha) for shore breakers
export function makeFoamTexture() {
  const S = 512, c = makeCanvas(S, S), g = c.getContext("2d");
  const rng = mulberry32(77);
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 1500; i++) {
    const a = rng() * Math.PI * 2;
    const r = S * (0.36 + Math.pow(rng(), 2.2) * 0.12);
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
    g.fillStyle = `rgba(255,255,255,${0.25 + rng() * 0.55})`;
    g.beginPath(); g.ellipse(x, y, 2 + rng() * 8, 1.5 + rng() * 4, a, 0, 6.3); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
