/**
 * escape-3d · main.js — 진짜 3D 방탈출 미로 (Three.js 카툰 3D · 0원 · 모바일/PC 60fps)
 *
 * · 직접 아바타로 3D 복도/방을 걸어 다니며 잠긴 문 10개의 문제를 풀고 EXIT로 탈출
 * · PC: WASD/방향키 · Space 점프 · E 또는 문 클릭 · 마우스 드래그 시점
 * · 모바일: 좌하단 조이스틱 · 화면 드래그 시점 · 우하단 Open Door / Jump 버튼
 */
import * as THREE from 'three';
import { COLS, ROWS, CELL, WALL_H, MAP, DOORS, START, EXIT, QUESTIONS, I18N } from './data.js';
import { Sfx, ensureAudio } from './audio.js';

/* ────────────────────────── helpers ────────────────────────── */
const $ = (id) => document.getElementById(id);
// 브라우저 자동번역 차단: 만들거나 글자를 쓰는 모든 요소에 translate="no" class="notranslate"
const noTranslate = (node) => {
  if (node && node.setAttribute) {
    node.setAttribute('translate', 'no');
    if (node.classList) node.classList.add('notranslate');
  }
  return node;
};
const mk = (tag) => noTranslate(document.createElement(tag));
const sealNoTranslate = (root) => {
  if (!root || root.nodeType !== 1) return;
  noTranslate(root);
  if (root.querySelectorAll) root.querySelectorAll('*').forEach(noTranslate);
};
new MutationObserver((muts) => {
  for (const m of muts) {
    if (m.type === 'childList') {
      for (const n of m.addedNodes) if (n.nodeType === 1) sealNoTranslate(n);
    } else if (m.type === 'attributes' && m.target.nodeType === 1 && !m.target.classList.contains('notranslate')) {
      noTranslate(m.target);
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function shortestAngle(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
const wx = (col) => (col - (COLS - 1) / 2) * CELL;
const wz = (row) => (row - (ROWS - 1) / 2) * CELL;
const IS_TOUCH = document.documentElement.classList.contains('touch');
const tf = (template, vars = {}) => String(template).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : ''));
function norm(s) {
  return String(s == null ? '' : s)
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[.,!?~…。、]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const pad2 = (n) => String(n).padStart(2, '0');
function fmtTime(sec) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${pad2(m)}:${r < 10 ? '0' : ''}${r.toFixed(2)}`;
}

/* ────────────────────────── state ────────────────────────── */
const state = {
  lang: 'ko',
  started: false,
  running: false,
  escaped: false,
  startedAt: 0,
  elapsed: 0,
  solved: 0,
  correct: 0,
  wrong: 0,
  mapOpen: false,
  nearDoor: null,
  newRecord: false,
  best: 0,
};
try {
  const saved = localStorage.getItem('escape3d_lang');
  if (saved === 'en' || saved === 'ko') state.lang = saved;
} catch (e) {}

const player = {
  x: wx(START.col), z: wz(START.row), y: 0, vy: 0, grounded: true,
  yaw: Math.PI / 2, // +X 방향(동쪽)을 바라봄
  walkPhase: 0, moving: false, speedNow: 0, wave: 2.4, landT: 0,
};
const cam = { yaw: -Math.PI / 2, pitch: 0.42, dist: 7.8, cur: new THREE.Vector3(), target: new THREE.Vector3() };

const wallGrid = MAP.map((row) => row.split('').map((ch) => ch === '#'));
const doorByCell = new Map();
let doors = [];
const doorHitMeshes = [];

function isSolidCell(c, r) {
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
  if (wallGrid[r][c]) return true;
  const d = doorByCell.get(`${r},${c}`);
  if (d && !d.open) return true;
  return false;
}

function resolveCollision(px, pz, rad) {
  for (let it = 0; it < 3; it++) {
    let any = false;
    const cc = Math.floor(px / CELL + COLS / 2);
    const cr = Math.floor(pz / CELL + ROWS / 2);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = cc + dc, r = cr + dr;
        if (!isSolidCell(c, r)) continue;
        const cx = wx(c), cz = wz(r), h = CELL / 2;
        const nx = clamp(px, cx - h, cx + h);
        const nz = clamp(pz, cz - h, cz + h);
        const dx = px - nx, dz = pz - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 < rad * rad) {
          if (d2 > 1e-9) {
            const d = Math.sqrt(d2);
            px += (dx / d) * (rad - d);
            pz += (dz / d) * (rad - d);
          } else {
            const left = px - (cx - h), right = (cx + h) - px, top = pz - (cz - h), bottom = (cz + h) - pz;
            const m = Math.min(left, right, top, bottom);
            if (m === left) px = cx - h - rad;
            else if (m === right) px = cx + h + rad;
            else if (m === top) pz = cz - h - rad;
            else pz = cz + h + rad;
          }
          any = true;
        }
      }
    }
    if (!any) break;
  }
  return [px, pz];
}

/* ────────────────────────── Three.js 기본 ────────────────────────── */
const canvas = $('game');
// 소프트웨어(헤드리스·저사양) 렌더러 감지 → 안티얼리어스/해상도 자동 조절로 60fps 유지
function detectSoftwareGL() {
  try {
    const c = mk('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /swiftshader|llvmpipe|software/i.test(r);
  } catch (e) { return false; }
}
const IS_SOFT_GL = detectSoftwareGL();
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_SOFT_GL, powerPreference: 'high-performance', alpha: false });
} catch (e) {
  const st = mk('div');
  st.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#16224a;color:#fff;font:700 18px sans-serif;text-align:center;padding:24px;z-index:999';
  st.textContent = '이 브라우저에서는 3D(WebGL)를 사용할 수 없어요. 최신 Chrome/Edge/Safari에서 열어 주세요.';
  document.body.appendChild(st);
  throw e;
}
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x9bd4ff, 1);
// 소프트웨어 GL 환경에서 컨텍스트가 잠깐 끊길 때를 대비(복구 시 자동 재업로드)
window.__escape3dContextLost = false;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); window.__escape3dContextLost = true; });
canvas.addEventListener('webglcontextrestored', () => { window.__escape3dContextLost = false; });

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 260);

/* ────────────────────────── 캔버스 텍스처 ────────────────────────── */
function canvas2d(w, h) {
  const c = mk('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function rrPath(x, X, Y, W, H, R) {
  x.beginPath();
  x.moveTo(X + R, Y);
  x.arcTo(X + W, Y, X + W, Y + H, R);
  x.arcTo(X + W, Y + H, X, Y + H, R);
  x.arcTo(X, Y + H, X, Y, R);
  x.arcTo(X, Y, X + W, Y, R);
  x.closePath();
}

function makeSkyTexture() {
  const [c, x] = canvas2d(32, 512);
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#4aa6ff');
  g.addColorStop(0.42, '#8fd0ff');
  g.addColorStop(0.78, '#dff3ff');
  g.addColorStop(1, '#fff3d6');
  x.fillStyle = g; x.fillRect(0, 0, 32, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFloorTexture() {
  const [c, x] = canvas2d(256, 256);
  const tones = ['#fff6e2', '#ffebc4'];
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 2; j++) {
      x.fillStyle = tones[(i + j) % 2];
      x.fillRect(i * 128, j * 128, 128, 128);
      x.strokeStyle = 'rgba(221,176,104,0.55)';
      x.lineWidth = 5;
      rrPath(x, i * 128 + 12, j * 128 + 12, 104, 104, 16);
      x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.55)';
      x.beginPath(); x.arc(i * 128 + 32, j * 128 + 32, 4, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.arc(i * 128 + 96, j * 128 + 96, 4, 0, Math.PI * 2); x.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeWallTexture() {
  const [c, x] = canvas2d(256, 256);
  x.fillStyle = '#5d68bd';
  x.fillRect(0, 0, 256, 256);
  const rows = 4, bh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? -64 : 0;
    for (let k = -1; k < 5; k++) {
      const bx = k * 128 + off + 6, by = r * bh + 6, bw = 128 - 12, bh2 = bh - 12;
      const g = x.createLinearGradient(bx, by, bx, by + bh2);
      g.addColorStop(0, '#b3bdfb');
      g.addColorStop(0.5, '#93a0ee');
      g.addColorStop(1, '#7b88e0');
      rrPath(x, bx, by, bw, bh2, 13);
      x.fillStyle = g; x.fill();
      x.strokeStyle = 'rgba(255,255,255,0.4)';
      x.lineWidth = 3;
      rrPath(x, bx + 3, by + 3, bw - 6, bh2 - 6, 10);
      x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeDoorTexture(num, isBoss) {
  const [c, x] = canvas2d(512, 512);
  const g = x.createLinearGradient(0, 0, 512, 512);
  if (isBoss) {
    g.addColorStop(0, '#d6a2ff'); g.addColorStop(0.5, '#a55cff'); g.addColorStop(1, '#6a2bd6');
  } else {
    g.addColorStop(0, '#ffec93'); g.addColorStop(0.48, '#ffc845'); g.addColorStop(1, '#e6931b');
  }
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  const sh = x.createLinearGradient(0, 0, 512, 0);
  sh.addColorStop(0, 'rgba(255,255,255,0.3)');
  sh.addColorStop(0.32, 'rgba(255,255,255,0)');
  sh.addColorStop(0.7, 'rgba(255,255,255,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.16)');
  x.fillStyle = sh; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = 'rgba(255,255,255,0.68)'; x.lineWidth = 14; rrPath(x, 24, 24, 464, 464, 46); x.stroke();
  x.strokeStyle = 'rgba(90,50,0,0.4)'; x.lineWidth = 7; rrPath(x, 46, 46, 420, 420, 34); x.stroke();
  for (const [rx, ry] of [[80, 80], [432, 80], [80, 432], [432, 432]]) {
    x.beginPath(); x.arc(rx, ry, 13, 0, Math.PI * 2);
    x.fillStyle = 'rgba(255,255,255,0.58)'; x.fill();
    x.strokeStyle = 'rgba(90,50,0,0.45)'; x.lineWidth = 4; x.stroke();
  }
  // 가운데 자물쇠 판
  x.beginPath(); x.arc(256, 208, 122, 0, Math.PI * 2);
  x.fillStyle = isBoss ? '#2b1258' : '#22306a'; x.fill();
  x.lineWidth = 12; x.strokeStyle = '#ffe27a'; x.stroke();
  x.strokeStyle = '#ffe27a'; x.lineWidth = 20; x.lineCap = 'round';
  x.beginPath(); x.arc(256, 194, 42, Math.PI, 0); x.stroke();
  x.fillStyle = '#ffe27a'; rrPath(x, 202, 196, 108, 82, 16); x.fill();
  x.fillStyle = '#22306a';
  x.beginPath(); x.arc(256, 230, 13, 0, Math.PI * 2); x.fill();
  x.fillRect(249, 234, 14, 28);
  // 번호
  x.font = '900 108px "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", Arial, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 16; x.strokeStyle = 'rgba(70,35,0,0.55)';
  x.strokeText(String(num), 256, 420);
  x.fillStyle = '#ffffff';
  x.fillText(String(num), 256, 420);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function makeBadgeTexture(text, bg, border, fg) {
  const [c, x] = canvas2d(360, 132);
  rrPath(x, 8, 14, 344, 104, 52);
  x.fillStyle = bg; x.fill();
  x.lineWidth = 8; x.strokeStyle = border; x.stroke();
  x.font = '900 56px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", Arial, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = fg;
  x.fillText(text, 180, 71);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function makeExitTexture() {
  const [c, x] = canvas2d(512, 256);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 142px "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", Arial, sans-serif';
  x.shadowColor = '#18ff9c'; x.shadowBlur = 46;
  x.lineWidth = 18; x.strokeStyle = '#0d7a4c'; x.strokeText('EXIT', 256, 106);
  x.fillStyle = '#d7ffe9'; x.fillText('EXIT', 256, 106);
  x.shadowBlur = 0;
  x.font = '900 54px "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", Arial, sans-serif';
  x.fillStyle = '#b9ffdc';
  x.fillText('▼ ▼ ▼', 256, 208);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function makeBlobTexture() {
  const [c, x] = canvas2d(128, 128);
  const g = x.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(18,22,60,0.62)');
  g.addColorStop(0.6, 'rgba(18,22,60,0.34)');
  g.addColorStop(1, 'rgba(18,22,60,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function makeSparkTexture() {
  const [c, x] = canvas2d(64, 64);
  const g = x.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,240,180,0.7)');
  g.addColorStop(1, 'rgba(255,240,180,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeBeamTexture() {
  const [c, x] = canvas2d(32, 256);
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0.95)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 256);
  return new THREE.CanvasTexture(c);
}

/* ────────────────────────── 하늘 · 조명 · 바닥 ────────────────────────── */
scene.background = makeSkyTexture();
scene.fog = new THREE.Fog(0xdff2ff, 40, 98);

const hemi = new THREE.HemisphereLight(0xcfe9ff, 0xfff0cf, 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff6e0, 1.55);
sun.position.set(22, 38, 14);
scene.add(sun);
scene.add(new THREE.AmbientLight(0xffffff, 0.18));

// 바깥 잔디(파스텔 민트) — 벽 너머로 보이는 배경
{
  const g = new THREE.PlaneGeometry(420, 420);
  const m = new THREE.MeshStandardMaterial({ color: 0xc8ecd2, roughness: 1 });
  const mesh = new THREE.Mesh(g, m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.07;
  scene.add(mesh);
}

// 미로 바닥 (체커 타일)
{
  const floorTex = makeFloorTexture();
  floorTex.repeat.set(COLS / 2, ROWS / 2);
  const g = new THREE.PlaneGeometry(COLS * CELL, ROWS * CELL);
  const m = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95, metalness: 0 });
  const floor = new THREE.Mesh(g, m);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0);
  scene.add(floor);
  // 바닥 테두리(체크무늬 받침)
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(COLS * CELL + 0.9, 0.16, ROWS * CELL + 0.9),
    new THREE.MeshStandardMaterial({ color: 0xffd88a, roughness: 0.85 })
  );
  rim.position.y = -0.1;
  scene.add(rim);
}

/* ────────────────────────── 벽 (InstancedMesh) ────────────────────────── */
{
  const wallCells = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (MAP[r][c] === '#') wallCells.push([c, r]);
  const wallTex = makeWallTexture();
  const wallGeo = new THREE.BoxGeometry(CELL, WALL_H, CELL);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92, metalness: 0 });
  const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallCells.length);
  const capGeo = new THREE.BoxGeometry(CELL + 0.1, 0.2, CELL + 0.1);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xffeeb3, roughness: 0.8 });
  const capInst = new THREE.InstancedMesh(capGeo, capMat, wallCells.length);
  const m4 = new THREE.Matrix4();
  const tint = new THREE.Color();
  const palette = [0xffffff, 0xf3f5ff, 0xe9edff, 0xfff7ee, 0xf0f3ff];
  wallCells.forEach(([c, r], i) => {
    const x = wx(c), z = wz(r);
    m4.makeTranslation(x, WALL_H / 2, z);
    wallInst.setMatrixAt(i, m4);
    tint.setHex(palette[(c * 7 + r * 13) % palette.length]);
    wallInst.setColorAt(i, tint);
    m4.makeTranslation(x, WALL_H + 0.1, z);
    capInst.setMatrixAt(i, m4);
  });
  wallInst.instanceMatrix.needsUpdate = true;
  if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  wallInst.frustumCulled = false;
  capInst.frustumCulled = false;
  scene.add(wallInst);
  scene.add(capInst);
}

/* ────────────────────────── 문 10개 ────────────────────────── */
const goldMat = new THREE.MeshStandardMaterial({ color: 0xf7b93c, roughness: 0.32, metalness: 0.55, emissive: 0x6b3f00, emissiveIntensity: 0.4 });
const bossFrameMat = new THREE.MeshStandardMaterial({ color: 0xffcf4a, roughness: 0.3, metalness: 0.55, emissive: 0x7c2bff, emissiveIntensity: 0.55 });
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const keyMat = new THREE.MeshStandardMaterial({ color: 0xffd84a, roughness: 0.25, metalness: 0.65, emissive: 0xffb300, emissiveIntensity: 0.85 });

function makeKeyMesh() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.062, 8, 20), keyMat);
  ring.position.y = 0.22; g.add(ring);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.42, 0.085), keyMat);
  stem.position.y = -0.18; g.add(stem);
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.085, 0.085), keyMat);
  t1.position.set(0.11, -0.32, 0); g.add(t1);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.085, 0.085), keyMat);
  t2.position.set(0.085, -0.2, 0); g.add(t2);
  return g;
}

function buildDoors() {
  for (const meta of DOORS) {
    const isBoss = meta.id === 10;
    const x = wx(meta.col), z = wz(meta.row);
    const horiz = meta.id % 2 === 1; // 홀수 문: 동–서 통로(문판이 Z폭을 막음)
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    scene.add(group);

    // 황금 문틀 (기둥 2 + 상인방)
    const frameMat = isBoss ? bossFrameMat : goldMat;
    const postGeo = horiz ? new THREE.BoxGeometry(0.92, 3.15, 0.26) : new THREE.BoxGeometry(0.26, 3.15, 0.92);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, frameMat);
      if (horiz) post.position.set(0, 1.575, s * (CELL / 2 - 0.13));
      else post.position.set(s * (CELL / 2 - 0.13), 1.575, 0);
      group.add(post);
    }
    const lintelGeo = horiz ? new THREE.BoxGeometry(0.92, 0.5, CELL) : new THREE.BoxGeometry(CELL, 0.5, 0.92);
    const lintel = new THREE.Mesh(lintelGeo, frameMat);
    lintel.position.set(0, 3.0, 0);
    group.add(lintel);

    // 문판 (문양 텍스처)
    const faceTex = makeDoorTexture(meta.id, isBoss);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex, emissiveMap: faceTex, emissive: 0xffffff, emissiveIntensity: 0.24,
      roughness: 0.42, metalness: 0.35,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x8a45e8 : 0xe9a11f, roughness: 0.4, metalness: 0.5, emissive: 0x3a2400, emissiveIntensity: 0.3,
    });
    const mats = horiz
      ? [faceMat, faceMat, edgeMat, edgeMat, edgeMat, edgeMat]
      : [edgeMat, edgeMat, edgeMat, edgeMat, faceMat, faceMat];
    const panelGeo = horiz
      ? new THREE.BoxGeometry(0.36, 2.75, CELL - 0.14)
      : new THREE.BoxGeometry(CELL - 0.14, 2.75, 0.36);
    const panel = new THREE.Mesh(panelGeo, mats);
    const pivot = new THREE.Group();
    const up = meta.slide === 'up';
    pivot.position.y = up ? 2.75 : 0;
    panel.position.y = up ? -1.375 : 1.375;
    pivot.add(panel);
    group.add(pivot);

    // 열리면 문틈에 서리는 초록(보스는 보라) 포털 빛
    const glowGeo = horiz ? new THREE.BoxGeometry(0.08, 2.65, CELL - 0.5) : new THREE.BoxGeometry(CELL - 0.5, 2.65, 0.08);
    const glowMat = new THREE.MeshBasicMaterial({
      color: isBoss ? 0xd9a8ff : 0x8dffc0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.position.y = 1.38;
    group.add(glow);

    // 클릭 판정용 투명 박스
    const hit = new THREE.Mesh(horiz ? new THREE.BoxGeometry(1.15, 3.2, CELL) : new THREE.BoxGeometry(CELL, 3.2, 1.15), hitMat);
    hit.position.y = 1.6;
    hit.userData.doorId = meta.id;
    group.add(hit);
    doorHitMeshes.push(hit);

    // 문 위 배지 (잠김/열림)
    const lockTex = makeBadgeTexture(`${isBoss ? '👑' : '🔒'} ${meta.id}`, 'rgba(22,30,72,0.92)', isBoss ? '#d9a1ff' : '#ffd257', '#ffffff');
    const openTex = makeBadgeTexture(`${isBoss ? '👑' : '✅'} ${meta.id}`, 'rgba(8,74,46,0.92)', '#4dffa3', '#ffffff');
    const lockedSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: lockTex, transparent: true, depthWrite: false }));
    lockedSpr.position.set(0, 4.05, 0);
    lockedSpr.scale.set(isBoss ? 2.8 : 2.2, isBoss ? 1.03 : 0.81, 1);
    group.add(lockedSpr);
    const openSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: openTex, transparent: true, depthWrite: false }));
    openSpr.position.set(0, 4.05, 0);
    openSpr.scale.set(isBoss ? 2.8 : 2.2, isBoss ? 1.03 : 0.81, 1);
    openSpr.visible = false;
    group.add(openSpr);

    // 잠긴 문 위에 둥둥 떠도는 황금 열쇠
    const key = makeKeyMesh();
    key.position.set(0, 4.95, 0);
    key.scale.setScalar(isBoss ? 1.25 : 1);
    group.add(key);

    const door = {
      id: meta.id, num: meta.id, col: meta.col, row: meta.row, isBoss, x, z, horiz, slide: meta.slide,
      group, pivot, panel, glow, lockedSpr, openSpr, key,
      open: false, state: 'locked', t: 0,
    };
    doors.push(door);
    doorByCell.set(`${meta.row},${meta.col}`, door);
  }
}
buildDoors();

/* ────────────────────────── EXIT 포털 ────────────────────────── */
const exitPos = { x: wx(EXIT.col), z: wz(EXIT.row) };
let exitRing, exitSwirl, exitBeam, exitLabel, exitPlatform;
{
  const g = new THREE.Group();
  g.position.set(exitPos.x, 0, exitPos.z);
  scene.add(g);

  const neonMat = new THREE.MeshStandardMaterial({ color: 0x3bff9c, roughness: 0.3, metalness: 0.1, emissive: 0x14d977, emissiveIntensity: 1.5 });
  exitPlatform = new THREE.Mesh(
    new THREE.CylinderGeometry(1.7, 1.92, 0.18, 36),
    new THREE.MeshStandardMaterial({ color: 0x2fd487, roughness: 0.4, emissive: 0x0e7a49, emissiveIntensity: 0.9 })
  );
  exitPlatform.position.y = 0.09;
  g.add(exitPlatform);

  for (const s of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.5, 0.36), neonMat);
    pillar.position.set(s * 1.35, 1.85, 0);
    g.add(pillar);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.56), goldMat);
    foot.position.set(s * 1.35, 0.3, 0);
    g.add(foot);
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.42, 0.42), neonMat);
  topBeam.position.set(0, 3.75, 0);
  g.add(topBeam);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.46), goldMat);
  crown.position.set(0, 4.12, 0);
  g.add(crown);

  exitRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.22, 0.085, 10, 52),
    new THREE.MeshBasicMaterial({ color: 0x7bffc4 })
  );
  exitRing.position.set(0, 1.85, 0);
  g.add(exitRing);

  exitSwirl = new THREE.Mesh(
    new THREE.CircleGeometry(1.14, 40),
    new THREE.MeshBasicMaterial({ color: 0x9dffd0, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  exitSwirl.position.set(0, 1.85, 0.02);
  g.add(exitSwirl);

  const beamTex = makeBeamTexture();
  exitBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.0, 1.38, 18, 28, 1, true),
    new THREE.MeshBasicMaterial({ map: beamTex, color: 0x7bffc4, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  exitBeam.position.y = 9;
  g.add(exitBeam);

  exitLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeExitTexture(), transparent: true, depthWrite: false }));
  exitLabel.position.set(0, 5.05, 0);
  exitLabel.scale.set(4.4, 2.2, 1);
  g.add(exitLabel);

  const exLight = new THREE.PointLight(0x55ffaa, 26, 14, 2);
  exLight.position.set(0, 2.4, 0);
  g.add(exLight);
}

/* ────────────────────────── 아바타 ────────────────────────── */
function buildAvatar() {
  const g = new THREE.Group();
  const mSkin = new THREE.MeshStandardMaterial({ color: 0xffe0b8, roughness: 0.65 });
  const mHood = new THREE.MeshStandardMaterial({ color: 0xffcf3f, roughness: 0.55 });
  const mPants = new THREE.MeshStandardMaterial({ color: 0x3f7cf6, roughness: 0.6 });
  const mShoe = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const mHair = new THREE.MeshStandardMaterial({ color: 0x3d2a1a, roughness: 0.8 });
  const mDark = new THREE.MeshStandardMaterial({ color: 0x1e1a2e, roughness: 0.4 });
  const mPack = new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.6 });
  const mCheek = new THREE.MeshStandardMaterial({ color: 0xff9db0, roughness: 0.8 });

  // 다리
  const legL = new THREE.Group();
  legL.position.set(-0.17, 0.58, 0);
  {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.26, 4, 10), mPants);
    m.position.y = -0.2; legL.add(m);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.34), mShoe);
    shoe.position.set(0, -0.43, 0.06); legL.add(shoe);
  }
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.17;
  g.add(legR);

  // 몸통
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 0.36, 6, 14), mHood);
  torso.position.y = 1.0;
  g.add(torso);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 8, 20), mHood);
  collar.position.set(0, 1.36, 0); collar.rotation.x = Math.PI / 2;
  g.add(collar);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.22), mPack);
  pack.position.set(0, 1.02, -0.34);
  g.add(pack);

  // 머리
  const head = new THREE.Group();
  head.position.y = 1.74;
  g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.43, 24, 18), mSkin);
  skull.scale.set(1, 0.95, 0.96);
  head.add(skull);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.455, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), mHair);
  hair.position.set(0, 0.05, -0.03); hair.rotation.x = -0.22;
  head.add(hair);
  const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), mHair);
  fringe.position.set(0.12, 0.22, 0.3); fringe.scale.set(1.1, 0.55, 0.6);
  head.add(fringe);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), mDark);
    eye.position.set(sx * 0.16, 0.02, 0.385);
    head.add(eye);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), mShoe);
    shine.position.set(sx * 0.16 + 0.02, 0.05, 0.43);
    head.add(shine);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), mCheek);
    cheek.position.set(sx * 0.27, -0.08, 0.32); cheek.scale.set(1, 0.6, 0.45);
    head.add(cheek);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 8, 16, Math.PI), mDark);
  mouth.position.set(0, -0.08, 0.385); mouth.rotation.z = Math.PI;
  head.add(mouth);

  // 팔
  const armL = new THREE.Group();
  armL.position.set(-0.43, 1.28, 0);
  {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.28, 4, 10), mHood);
    m.position.y = -0.22; armL.add(m);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), mSkin);
    hand.position.y = -0.44; armL.add(hand);
  }
  g.add(armL);
  const armR = armL.clone();
  armR.position.x = 0.43;
  g.add(armR);

  return { group: g, legL, legR, armL, armR, head };
}
const avatar = buildAvatar();
scene.add(avatar.group);
const shadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.62, 24),
  new THREE.MeshBasicMaterial({ map: makeBlobTexture(), transparent: true, opacity: 0.5, depthWrite: false })
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.03;
scene.add(shadow);

/* ────────────────────────── 구름 · 반짝이 ────────────────────────── */
const clouds = [];
{
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.18 });
  const geo = new THREE.SphereGeometry(1, 12, 10);
  const spots = [[-30, 15, -34], [6, 17, -28], [26, 14, -8], [-22, 16, 6], [14, 18, 18], [-8, 15, 34], [30, 16, 34], [-34, 17, 24]];
  spots.forEach(([x, y, z], i) => {
    const c = new THREE.Group();
    const puff = [[0, 0, 0, 2.1], [1.7, -0.3, 0.2, 1.55], [-1.7, -0.2, -0.1, 1.5], [0.6, 0.7, 0.3, 1.4], [-0.7, 0.5, -0.3, 1.3]];
    for (const [px, py, pz, s] of puff) {
      const m = new THREE.Mesh(geo, cloudMat);
      m.position.set(px, py, pz); m.scale.set(s, s * 0.72, s * 0.9);
      c.add(m);
    }
    c.position.set(x, y, z);
    c.userData.v = 0.35 + (i % 3) * 0.22;
    scene.add(c);
    clouds.push(c);
  });
}

let stars;
{
  const N = 150;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 52;
    pos[i * 3 + 1] = 1.2 + Math.random() * 5.5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 92;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.28, map: makeSparkTexture(), transparent: true, opacity: 0.85, depthWrite: false,
    color: 0xfff0b8, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  stars = new THREE.Points(geo, mat);
  scene.add(stars);
}

/* ────────────────────────── DOM 참조 ────────────────────────── */
const el = {
  startOverlay: $('startOverlay'), btnStart: $('btnStart'),
  quizOverlay: $('quizOverlay'), quizDoorBadge: $('quizDoorBadge'), quizTypeBadge: $('quizTypeBadge'),
  quizPrompt: $('quizPrompt'), quizBody: $('quizBody'), quizFeedback: $('quizFeedback'),
  quizListen: $('quizListen'), quizClose: $('quizClose'),
  mapOverlay: $('mapOverlay'), minimapBig: $('minimapBig'), minimap: $('minimap'), minimapBox: $('minimapBox'),
  resultOverlay: $('resultOverlay'),
  doorPrompt: $('doorPrompt'), doorPromptText: $('doorPromptText'),
  toast: $('toast'),
  statDoors: $('statDoors'), statTimer: $('statTimer'), progressDots: $('progressDots'),
  btnOpen: $('btnOpen'), btnJump: $('btnJump'),
};
for (let i = 0; i < 10; i++) {
  const d = mk('i');
  if (i === 9) d.className = 'boss';
  el.progressDots.appendChild(d);
}

/* ────────────────────────── i18n ────────────────────────── */
function applyLang() {
  const L = I18N[state.lang];
  document.documentElement.lang = L.htmlLang;
  document.title = L.title;
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const k = node.dataset.i18n;
    if (L[k] != null) node.textContent = L[k];
    noTranslate(node);
  });
  document.querySelectorAll('#langToggle button').forEach((b) => b.classList.toggle('active', b.dataset.lang === state.lang));
  lastPromptKey = '';
  updateHud();
}

/* ────────────────────────── HUD ────────────────────────── */
let lastTimerText = '';
function updateHud() {
  const L = I18N[state.lang];
  el.statDoors.textContent = tf(L.doors, { n: state.solved });
  const dots = el.progressDots.children;
  for (let i = 0; i < dots.length; i++) dots[i].classList.toggle('done', !!(doors[i] && doors[i].open));
}
function updateTimer(now) {
  if (!state.started) return;
  if (state.running && !state.escaped) state.elapsed = (now - state.startedAt) / 1000;
  const sec = Math.floor(state.elapsed);
  const txt = `⏱ ${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
  if (txt !== lastTimerText) {
    lastTimerText = txt;
    el.statTimer.textContent = txt;
  }
}

/* ────────────────────────── 토스트 ────────────────────────── */
let toastTimer = null;
function toast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1700);
}

/* ────────────────────────── TTS ────────────────────────── */
function speakTTS(text, lang) {
  const L = I18N[state.lang];
  try {
    if (!('speechSynthesis' in window)) { toast(L.speakUnsupported); return; }
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang || 'ko-KR';
    u.rate = 0.95;
    u.pitch = 1.05;
    synth.speak(u);
  } catch (e) { /* TTS 미지원이어도 게임은 계속 */ }
  el.quizListen.classList.add('speaking');
  clearTimeout(quiz.listenTimer);
  quiz.listenTimer = setTimeout(() => el.quizListen.classList.remove('speaking'), 900);
}

/* ────────────────────────── 퀴즈 ────────────────────────── */
const quiz = {
  active: false, door: null, qi: 0, q: null, v: null,
  busy: false, final: false, orderSel: [], wrongOnce: false,
  fbTimer: null, doneTimer: null, rec: null, listenTimer: null,
};

function cancelQuizTimers() {
  if (quiz.fbTimer) { clearTimeout(quiz.fbTimer); quiz.fbTimer = null; }
  if (quiz.doneTimer) { clearTimeout(quiz.doneTimer); quiz.doneTimer = null; }
  if (quiz.rec) {
    try { quiz.rec.onresult = quiz.rec.onerror = quiz.rec.onend = null; quiz.rec.abort(); } catch (e) {}
    quiz.rec = null;
  }
  try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
}

function nearestLockedDoor(maxDist) {
  let best = null, bestD = maxDist;
  for (const d of doors) {
    if (d.open) continue;
    const dd = Math.hypot(player.x - d.x, player.z - d.z);
    if (dd < bestD) { bestD = dd; best = d; }
  }
  return best;
}

function openQuiz(door) {
  if (!state.running || state.escaped || quiz.active || state.mapOpen) return;
  ensureAudio();
  quiz.active = true;
  quiz.door = door;
  quiz.qi = door.num - 1;
  quiz.busy = false; quiz.final = false; quiz.wrongOnce = false; quiz.orderSel = [];
  keys = {};
  resetJoy();
  el.doorPrompt.classList.add('hidden');
  el.quizOverlay.classList.remove('hidden');
  Sfx.click();
  renderQuiz();
}

function finishQuiz() {
  cancelQuizTimers();
  el.quizOverlay.classList.add('hidden');
  quiz.active = false; quiz.door = null; quiz.busy = false; quiz.final = false;
  el.quizBody.innerHTML = '';
  el.quizPrompt.innerHTML = '';
  el.quizFeedback.textContent = '';
  el.quizFeedback.className = '';
}

function lockQuizControls() {
  document.querySelectorAll('#quizBody button, #quizBody input').forEach((b) => { b.disabled = true; });
}

function tfSafe(key, vars) { return tf(I18N[state.lang][key], vars); }

function onWrong(resetUI) {
  quiz.busy = true;
  state.wrong += 1;
  Sfx.wrong();
  el.quizFeedback.className = 'wrong';
  el.quizFeedback.textContent = tfSafe('wrong');
  quiz.fbTimer = setTimeout(() => {
    quiz.fbTimer = null;
    el.quizFeedback.className = '';
    el.quizFeedback.textContent = '';
    quiz.busy = false;
    if (typeof resetUI === 'function') resetUI();
  }, 1500);
}

function onCorrect() {
  quiz.busy = true;
  quiz.final = true;
  state.correct += 1;
  lockQuizControls();
  Sfx.correct();
  const L = I18N[state.lang];
  el.quizFeedback.className = 'correct';
  el.quizFeedback.innerHTML = '';
  const line = mk('span');
  line.textContent = L.correct;
  el.quizFeedback.appendChild(line);
  if (quiz.v && quiz.v.explain) {
    const ex = mk('span');
    ex.className = 'explain';
    ex.textContent = quiz.v.explain;
    el.quizFeedback.appendChild(ex);
  }
  quiz.doneTimer = setTimeout(() => {
    quiz.doneTimer = null;
    const d = quiz.door;
    finishQuiz();
    if (d) openDoor(d);
  }, 1150);
}

function openDoor(d) {
  if (d.open) return;
  d.open = true;
  d.state = 'opening';
  d.t = 0;
  d.key.visible = false;
  state.solved = doors.filter((x) => x.open).length;
  if (d.isBoss) Sfx.bossOpen(); else Sfx.doorOpen();
  burstAtDoor(d, d.isBoss ? 90 : 46);
  updateHud();
}

function renderQuiz() {
  cancelQuizTimers();
  const L = I18N[state.lang];
  const q = QUESTIONS[quiz.qi];
  const v = q[state.lang];
  quiz.q = q; quiz.v = v;
  quiz.busy = false; quiz.final = false; quiz.orderSel = []; quiz.wrongOnce = false;

  el.quizDoorBadge.textContent = tf(q.boss ? L.quizBossBadge : L.quizDoorBadge, { n: quiz.door.num });
  el.quizDoorBadge.classList.toggle('boss', !!q.boss);
  el.quizTypeBadge.textContent = L['type' + q.type.charAt(0).toUpperCase() + q.type.slice(1)];

  el.quizPrompt.innerHTML = '';
  const p = mk('div');
  p.textContent = v.prompt;
  el.quizPrompt.appendChild(p);
  if (q.type === 'order' && v.sub) {
    const s = mk('div');
    s.className = 'quizSub';
    s.textContent = v.sub;
    el.quizPrompt.appendChild(s);
  }
  el.quizFeedback.className = '';
  el.quizFeedback.textContent = '';
  el.quizBody.innerHTML = '';

  if (q.type === 'choice') buildChoiceQuiz(v.options, (i) => v.options[i] === v.answer, false);
  else if (q.type === 'picture') buildChoiceQuiz(v.options, (i) => i === v.answer, true);
  else if (q.type === 'order') buildOrderQuiz(v);
  else if (q.type === 'blank') buildBlankQuiz(v);
  else if (q.type === 'speak') buildSpeakQuiz(v);
}

function buildChoiceQuiz(options, isCorrectFn, isPicture) {
  const wrap = mk('div');
  wrap.className = 'choices' + (isPicture ? ' picture-grid' : '');
  options.forEach((opt, i) => {
    const b = mk('button');
    b.type = 'button';
    b.className = 'choiceBtn';
    b.dataset.idx = String(i);
    if (isPicture) {
      b.innerHTML = '';
      const sp = mk('span');
      sp.textContent = opt.emoji;
      sp.setAttribute('role', 'img');
      sp.setAttribute('aria-label', opt.label || '');
      b.appendChild(sp);
      b.setAttribute('aria-label', opt.label || '');
      b.dataset.answer = String(i);
    } else {
      b.textContent = opt;
    }
    b.addEventListener('click', () => {
      if (quiz.busy || quiz.final) return;
      if (isCorrectFn(i)) {
        b.classList.add('correct');
        onCorrect();
      } else {
        b.classList.add('wrong');
        onWrong(() => b.classList.remove('wrong'));
      }
    });
    wrap.appendChild(b);
  });
  el.quizBody.appendChild(wrap);
}

function buildOrderQuiz(v) {
  const L = I18N[state.lang];
  const tokens = v.tokens;
  const row = mk('div');
  row.className = 'orderRow';
  const label = mk('span');
  label.className = 'orderLabel';
  label.textContent = L.orderBuiltLabel;
  const reset = mk('button');
  reset.type = 'button';
  reset.className = 'orderReset';
  reset.textContent = L.orderReset;
  reset.addEventListener('click', () => {
    if (quiz.busy || quiz.final) return;
    Sfx.click();
    quiz.orderSel = [];
    renderOrder();
  });
  row.append(label, reset);
  el.quizBody.appendChild(row);

  const built = mk('div');
  built.className = 'orderBuilt';
  built.id = 'orderBuilt';
  el.quizBody.appendChild(built);

  const bankLabel = mk('span');
  bankLabel.className = 'orderLabel';
  bankLabel.textContent = L.orderHint;
  el.quizBody.appendChild(bankLabel);

  const bank = mk('div');
  bank.className = 'orderBank';
  bank.id = 'orderBank';
  el.quizBody.appendChild(bank);

  function renderOrder() {
    built.innerHTML = '';
    bank.innerHTML = '';
    built.classList.remove('correct', 'wrong');
    if (!quiz.orderSel.length) {
      const ph = mk('span');
      ph.className = 'placeholder';
      ph.textContent = '…';
      built.appendChild(ph);
    } else {
      quiz.orderSel.forEach((idx, pos) => {
        const b = mk('button');
        b.type = 'button';
        b.className = 'tokenBtn placed';
        b.dataset.pos = String(pos);
        b.textContent = tokens[idx];
        b.addEventListener('click', () => {
          if (quiz.busy || quiz.final) return;
          quiz.orderSel.splice(pos, 1);
          renderOrder();
        });
        built.appendChild(b);
      });
    }
    tokens.forEach((tok, idx) => {
      const b = mk('button');
      b.type = 'button';
      b.className = 'tokenBtn';
      b.dataset.idx = String(idx);
      b.textContent = tok;
      if (quiz.orderSel.includes(idx)) b.classList.add('used');
      b.addEventListener('click', () => {
        if (quiz.busy || quiz.final || quiz.orderSel.includes(idx)) return;
        Sfx.click();
        quiz.orderSel.push(idx);
        renderOrder();
        if (quiz.orderSel.length === tokens.length) checkOrder();
      });
      bank.appendChild(b);
    });
  }

  function checkOrder() {
    const sentence = quiz.orderSel.map((i) => tokens[i]).join(' ');
    if (norm(sentence) === norm(v.answer)) {
      built.classList.add('correct');
      built.querySelectorAll('.tokenBtn').forEach((t) => { t.classList.add('correct'); t.disabled = true; });
      onCorrect();
    } else {
      built.classList.add('wrong');
      onWrong(() => {
        quiz.orderSel = [];
        renderOrder();
      });
    }
  }

  renderOrder();
}

function buildBlankQuiz(v) {
  const L = I18N[state.lang];
  const sent = mk('div');
  sent.className = 'blankSentence';
  const parts = v.sentence.split('___');
  sent.appendChild(document.createTextNode(parts[0] || ''));
  const slot = mk('span');
  slot.className = 'blankSlot';
  slot.textContent = '?';
  sent.appendChild(slot);
  sent.appendChild(document.createTextNode(parts[1] || ''));
  el.quizBody.appendChild(sent);

  const row = mk('div');
  row.className = 'blankRow';
  const input = mk('input');
  input.type = 'text';
  input.className = 'blankInput';
  input.id = 'blankInput';
  input.placeholder = L.blankPlaceholder;
  input.autocomplete = 'off';
  input.autocapitalize = 'off';
  input.spellcheck = false;
  input.setAttribute('enterkeyhint', 'done');
  const btn = mk('button');
  btn.type = 'button';
  btn.className = 'primaryBtn';
  btn.id = 'blankSubmit';
  btn.textContent = L.blankSubmit;
  row.append(input, btn);
  el.quizBody.appendChild(row);

  const hint = mk('div');
  hint.className = 'blankHint';
  hint.id = 'blankHint';
  el.quizBody.appendChild(hint);

  const submit = () => {
    if (quiz.busy || quiz.final) return;
    const val = norm(input.value);
    if (!val) { input.focus(); return; }
    const ok = v.answers.some((a) => norm(a) === val);
    if (ok) {
      row.classList.remove('wrong');
      row.classList.add('correct');
      input.disabled = true;
      btn.disabled = true;
      slot.textContent = v.answers[0];
      slot.style.color = '#0b8f52';
      slot.style.borderColor = '#22c777';
      onCorrect();
    } else {
      quiz.wrongOnce = true;
      row.classList.add('wrong');
      hint.textContent = tf(L.blankHint, { h: v.answers[0].charAt(0) });
      Sfx.click();
      onWrong(() => {
        row.classList.remove('wrong');
        try { input.focus(); input.select(); } catch (e) {}
      });
    }
  };
  btn.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
    else if (e.key === 'Escape') { finishQuiz(); }
  });
  setTimeout(() => { try { input.focus(); } catch (e) {} }, 70);
}

function speechMatches(transcript, acceptList) {
  const words = norm(transcript).split(' ').filter(Boolean);
  if (!words.length) return false;
  const joined = ' ' + words.join(' ') + ' ';
  for (const target of acceptList) {
    const tw = norm(target).split(' ').filter(Boolean);
    if (!tw.length) continue;
    let hit = 0;
    for (const w of tw) if (joined.includes(' ' + w + ' ')) hit += 1;
    if (hit / tw.length >= 0.75) return true;
  }
  return false;
}

function buildSpeakQuiz(v) {
  const L = I18N[state.lang];
  const sent = mk('div');
  sent.className = 'speakSentence';
  sent.id = 'speakSentence';
  sent.textContent = v.sentence;
  el.quizBody.appendChild(sent);

  if (quiz.q.boss) {
    const bossTag = mk('div');
    bossTag.className = 'speakHint';
    bossTag.textContent = '👑 BOSS';
    el.quizBody.appendChild(bossTag);
  }
  const hint = mk('div');
  hint.className = 'speakHint';
  hint.textContent = L.speakHint;
  el.quizBody.appendChild(hint);

  const mic = mk('button');
  mic.type = 'button';
  mic.className = 'micBtn';
  mic.id = 'micBtn';
  mic.textContent = L.speakPress;
  el.quizBody.appendChild(mic);

  const status = mk('div');
  status.className = 'speakStatus';
  status.id = 'speakStatus';
  el.quizBody.appendChild(status);

  const heard = mk('div');
  heard.className = 'speakStatus';
  heard.id = 'speakHeard';
  el.quizBody.appendChild(heard);

  const fbBtn = mk('button');
  fbBtn.type = 'button';
  fbBtn.className = 'linkBtn';
  fbBtn.id = 'speakFallbackBtn';
  fbBtn.textContent = L.speakFallbackBtn;
  el.quizBody.appendChild(fbBtn);

  const fbWrap = mk('div');
  fbWrap.className = 'speakFallback hidden';
  fbWrap.id = 'speakFallback';
  el.quizBody.appendChild(fbWrap);

  let fallbackShown = false;
  function showFallback(msg) {
    if (msg) status.textContent = msg;
    if (fallbackShown) return;
    fallbackShown = true;
    fbWrap.innerHTML = '';
    const title = mk('div');
    title.className = 'speakFallbackTitle';
    title.textContent = v.fallbackPrompt;
    fbWrap.appendChild(title);
    const grid = mk('div');
    grid.className = 'choices';
    v.fallbackOptions.forEach((opt, i) => {
      const b = mk('button');
      b.type = 'button';
      b.className = 'choiceBtn';
      b.textContent = opt;
      b.addEventListener('click', () => {
        if (quiz.busy || quiz.final) return;
        if (v.fallbackOptions[i] === v.fallbackAnswer) {
          b.classList.add('correct');
          onCorrect();
        } else {
          b.classList.add('wrong');
          onWrong(() => b.classList.remove('wrong'));
        }
      });
      grid.appendChild(b);
    });
    fbWrap.appendChild(grid);
    fbWrap.classList.remove('hidden');
    fbBtn.classList.add('hidden');
  }
  fbBtn.addEventListener('click', () => {
    if (quiz.busy || quiz.final) return;
    Sfx.click();
    showFallback(null);
  });

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    mic.classList.add('hidden');
    showFallback(L.speakUnsupported);
    return;
  }

  let listening = false;
  mic.addEventListener('click', () => {
    if (quiz.busy || quiz.final) return;
    if (listening) {
      try { if (quiz.rec) quiz.rec.stop(); } catch (e) {}
      return;
    }
    try {
      const rec = new SR();
      quiz.rec = rec;
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      listening = true;
      mic.classList.add('listening');
      mic.textContent = L.speakStop;
      status.textContent = L.speakListening;
      heard.textContent = '';
      rec.onresult = (ev) => {
        const alts = [];
        for (let i = 0; i < ev.results.length; i++) {
          for (let j = 0; j < ev.results[i].length; j++) {
            const tr = ev.results[i][j].transcript;
            if (tr) alts.push(tr);
          }
        }
        heard.textContent = L.speakHeard + '“' + (alts[0] || '') + '”';
        const pass = alts.some((a) => speechMatches(a, v.accept || [v.sentence]));
        if (pass) {
          sent.style.borderColor = '#22c777';
          sent.style.background = '#eafff3';
          onCorrect();
        } else {
          status.textContent = L.speakNoMatch;
          onWrong(null);
        }
      };
      rec.onerror = (ev) => {
        listening = false;
        mic.classList.remove('listening');
        mic.textContent = L.speakPress;
        showFallback(ev && ev.error === 'no-speech' ? L.speakNoMatch : L.speakUnsupported);
      };
      rec.onend = () => {
        listening = false;
        mic.classList.remove('listening');
        mic.textContent = L.speakPress;
      };
      rec.start();
    } catch (e) {
      listening = false;
      mic.classList.remove('listening');
      mic.textContent = L.speakPress;
      showFallback(L.speakUnsupported);
    }
  });
}

el.quizListen.addEventListener('click', () => {
  if (!quiz.active || !quiz.v) return;
  speakTTS(quiz.v.tts || quiz.v.prompt, quiz.v.ttsLang || (state.lang === 'en' ? 'en-US' : 'ko-KR'));
});
el.quizClose.addEventListener('click', () => {
  if (quiz.final) return;
  Sfx.click();
  finishQuiz();
});

/* ────────────────────────── 미니맵 ────────────────────────── */
function mapRoundRect(x, X, Y, W, H, R) {
  x.beginPath();
  x.moveTo(X + R, Y);
  x.arcTo(X + W, Y, X + W, Y + H, R);
  x.arcTo(X + W, Y + H, X, Y + H, R);
  x.arcTo(X, Y + H, X, Y, R);
  x.arcTo(X, Y, X + W, Y, R);
  x.closePath();
}

function drawDoorMarker(x, cx, cy, size, open, isBoss) {
  const s = size;
  x.save();
  mapRoundRect(x, cx - s / 2, cy - s / 2, s, s, s * 0.28);
  x.fillStyle = open ? '#2ee68a' : (isBoss ? '#ffb347' : '#ffd23f');
  x.fill();
  x.lineWidth = Math.max(1.2, s * 0.1);
  x.strokeStyle = open ? '#0a6b3c' : (isBoss ? '#8a4b00' : '#9a6800');
  x.stroke();
  if (open) {
    x.strokeStyle = '#0d3a2a';
    x.lineWidth = Math.max(1.6, s * 0.16);
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(cx - s * 0.24, cy + s * 0.02);
    x.lineTo(cx - s * 0.06, cy + s * 0.2);
    x.lineTo(cx + s * 0.25, cy - s * 0.17);
    x.stroke();
  } else {
    x.fillStyle = '#20305e'; x.strokeStyle = '#20305e';
    x.lineWidth = Math.max(1.5, s * 0.13);
    x.beginPath(); x.arc(cx, cy - s * 0.05, s * 0.17, Math.PI, 0); x.stroke();
    mapRoundRect(x, cx - s * 0.25, cy - s * 0.05, s * 0.5, s * 0.36, s * 0.09); x.fill();
    if (isBoss) {
      x.fillStyle = '#ffe27a';
      x.beginPath(); x.arc(cx, cy - s * 0.05, s * 0.045, 0, Math.PI * 2); x.fill();
    }
  }
  x.restore();
}

function drawFlagMarker(x, cx, cy, cell, big) {
  const h = Math.max(cell * 2.4, big ? 20 : 9);
  x.save();
  x.beginPath(); x.arc(cx, cy, h * 0.78, 0, Math.PI * 2);
  x.fillStyle = 'rgba(255,77,94,0.2)'; x.fill();
  x.lineCap = 'round';
  x.strokeStyle = '#ffffff'; x.lineWidth = Math.max(1.6, h * 0.13);
  x.beginPath(); x.moveTo(cx - h * 0.28, cy + h * 0.6); x.lineTo(cx - h * 0.28, cy - h * 0.62); x.stroke();
  x.beginPath();
  x.moveTo(cx - h * 0.28, cy - h * 0.62);
  x.lineTo(cx + h * 0.52, cy - h * 0.3);
  x.lineTo(cx - h * 0.28, cy + h * 0.02);
  x.closePath();
  x.fillStyle = '#ff4d5e'; x.fill();
  x.restore();
  if (big) {
    x.font = '900 ' + Math.max(10, Math.round(cell * 0.95)) + 'px \"Noto Sans CJK KR\", \"Noto Sans KR\", Arial, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'top';
    x.lineWidth = 3; x.strokeStyle = 'rgba(10,16,40,0.85)';
    x.strokeText('EXIT', cx, cy + h * 0.7);
    x.fillStyle = '#ffd9dd'; x.fillText('EXIT', cx, cy + h * 0.7);
  }
}

function drawMinimap(cv, big) {
  const rect = cv.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.round(rect.width * dpr), H = Math.round(rect.height * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const x = cv.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = rect.width, h = rect.height;
  x.clearRect(0, 0, w, h);
  const pad = big ? 8 : 3;
  const cell = Math.min((w - pad * 2) / COLS, (h - pad * 2) / ROWS) * (big ? 0.95 : 0.97);
  const ox = (w - cell * COLS) / 2, oy = (h - cell * ROWS) / 2;

  // 바닥 칸
  x.fillStyle = 'rgba(136, 164, 255, 0.17)';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (MAP[r][c] !== '#') x.fillRect(ox + c * cell, oy + r * cell, cell + 0.4, cell + 0.4);
    }
  }
  // 벽
  x.fillStyle = big ? '#93a1f7' : '#8b99f0';
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (MAP[r][c] === '#') x.fillRect(ox + c * cell - 0.2, oy + r * cell - 0.2, cell + 0.6, cell + 0.6);
    }
  }
  // 시작점 표시 (확대 지도에만)
  if (big) {
    const sx = ox + (START.col + 0.5) * cell, sy = oy + (START.row + 0.5) * cell;
    x.fillStyle = 'rgba(255,255,255,0.6)';
    x.beginPath(); x.arc(sx, sy, Math.max(3, cell * 0.45), 0, Math.PI * 2); x.fill();
    x.font = '900 ' + Math.max(10, Math.round(cell * 0.95)) + 'px \"Noto Sans CJK KR\", \"Noto Sans KR\", Arial, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'bottom';
    x.lineWidth = 3; x.strokeStyle = 'rgba(10,16,40,0.85)';
    x.strokeText('START', sx, sy - cell * 0.7);
    x.fillStyle = '#e6ecff'; x.fillText('START', sx, sy - cell * 0.7);
  }
  // EXIT 깃발
  drawFlagMarker(x, ox + (EXIT.col + 0.5) * cell, oy + (EXIT.row + 0.5) * cell, cell, big);
  // 문 10개
  for (const d of doors) {
    const cx = ox + (d.col + 0.5) * cell, cy = oy + (d.row + 0.5) * cell;
    const size = Math.max(cell * 1.95, big ? 16 : 7.5);
    drawDoorMarker(x, cx, cy, size, d.open, d.isBoss);
    if (big) {
      x.font = '900 ' + Math.max(10, Math.round(cell * 0.85)) + 'px \"Noto Sans CJK KR\", \"Noto Sans KR\", Arial, sans-serif';
      x.textAlign = 'left'; x.textBaseline = 'middle';
      x.lineWidth = 3.5; x.strokeStyle = 'rgba(8,14,38,0.9)';
      const tx = cx + size * 0.55, ty = cy;
      x.strokeText(String(d.num), tx, ty);
      x.fillStyle = d.open ? '#9dffcb' : '#fff3c4';
      x.fillText(String(d.num), tx, ty);
    }
  }
  // 내 위치
  const pcx = ox + (player.x / CELL + COLS / 2) * cell;
  const pcy = oy + (player.z / CELL + ROWS / 2) * cell;
  const pr = Math.max(cell * 0.95, big ? 7.5 : 3.2);
  const pulse = (performance.now() / 1000 % 1.1) / 1.1;
  x.beginPath(); x.arc(pcx, pcy, pr * (1.25 + pulse * 1.5), 0, Math.PI * 2);
  x.strokeStyle = `rgba(90,160,255,${0.8 * (1 - pulse)})`;
  x.lineWidth = Math.max(1.2, pr * 0.3); x.stroke();
  const dx = Math.sin(player.yaw), dy = Math.cos(player.yaw);
  const px2 = -dy, py2 = dx;
  x.beginPath();
  x.moveTo(pcx + dx * pr * 2.0, pcy + dy * pr * 2.0);
  x.lineTo(pcx + px2 * pr * 0.95 + dx * pr * 0.25, pcy + py2 * pr * 0.95 + dy * pr * 0.25);
  x.lineTo(pcx - px2 * pr * 0.95 + dx * pr * 0.25, pcy - py2 * pr * 0.95 + dy * pr * 0.25);
  x.closePath();
  x.fillStyle = 'rgba(72,138,255,0.9)'; x.fill();
  x.beginPath(); x.arc(pcx, pcy, pr, 0, Math.PI * 2);
  x.fillStyle = '#3b82f6'; x.fill();
  x.lineWidth = Math.max(1.4, pr * 0.36); x.strokeStyle = '#ffffff'; x.stroke();
}

function sizeBigMap() {
  const c = el.minimapBig;
  const maxH = Math.min(window.innerHeight * 0.62, 620);
  let h = Math.max(240, maxH);
  let w = h * COLS / ROWS;
  const maxW = Math.min(window.innerWidth - 72, 460);
  if (w > maxW) { const k = maxW / w; w *= k; h *= k; }
  c.style.width = Math.round(w) + 'px';
  c.style.height = Math.round(h) + 'px';
}

function openMap() {
  if (!state.running || state.escaped || quiz.active) return;
  state.mapOpen = true;
  el.mapOverlay.classList.remove('hidden');
  el.doorPrompt.classList.add('hidden');
  sizeBigMap();
  Sfx.click();
  keys = {};
  resetJoy();
}
function closeMap() {
  if (!state.mapOpen) return;
  state.mapOpen = false;
  el.mapOverlay.classList.add('hidden');
  Sfx.click();
}
el.minimapBox.addEventListener('click', openMap);
el.minimapBox.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMap(); }
});
$('mapClose').addEventListener('click', closeMap);
$('mapZoomOut').addEventListener('click', closeMap);
el.mapOverlay.addEventListener('click', (e) => { if (e.target === el.mapOverlay) closeMap(); });

/* ────────────────────────── 입력 ────────────────────────── */
let keys = {};

window.addEventListener('keydown', (e) => {
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.code === 'Escape') {
    if (state.mapOpen) { closeMap(); return; }
    if (quiz.active && !quiz.final) { finishQuiz(); return; }
  }
  if (e.code === 'KeyM' && !e.repeat && state.running && !state.escaped) {
    if (state.mapOpen) closeMap(); else if (!quiz.active) openMap();
    return;
  }
  if (quiz.active || state.mapOpen || state.escaped || !state.started) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'Space' && !e.repeat) doJump();
  if (e.code === 'KeyE' && !e.repeat) interact();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { keys = {}; resetJoy(); });

function doJump() {
  if (!state.running || state.escaped || quiz.active || state.mapOpen) return;
  if (!player.grounded) return;
  player.grounded = false;
  player.vy = 7.3;
  Sfx.jump();
}

function interact() {
  if (!state.running || state.escaped || quiz.active || state.mapOpen) return;
  const d = nearestLockedDoor(4.4);
  if (d) openQuiz(d);
  else toast(I18N[state.lang].toastNoDoor);
}
el.btnOpen.addEventListener('click', () => { if (!quiz.active && !state.mapOpen) interact(); });
el.btnJump.addEventListener('click', () => { doJump(); });

// 캔버스 드래그 = 카메라 회전, 짧은 탭 = 문 클릭
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  ensureAudio();
  drag = { id: e.pointerId, lx: e.clientX, ly: e.clientY, moved: 0, t: performance.now(), type: e.pointerType };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
  drag.lx = e.clientX; drag.ly = e.clientY;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  if (quiz.active || state.mapOpen || state.escaped || !state.started) return;
  const k = e.pointerType === 'touch' ? 0.0062 : 0.0052;
  cam.yaw -= dx * k;
  cam.pitch = clamp(cam.pitch + dy * 0.0036, 0.14, 1.05);
});
function endDrag(e) {
  if (!drag || drag.id !== e.pointerId) return;
  const tap = drag.moved < 9 && (performance.now() - drag.t) < 450;
  drag = null;
  if (tap && state.running && !state.escaped && !quiz.active && !state.mapOpen) tryTapDoor(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', (e) => { if (drag && drag.id === e.pointerId) drag = null; });
canvas.addEventListener('wheel', (e) => {
  if (quiz.active || state.mapOpen) return;
  e.preventDefault();
  cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 0.6, 5.2, 11);
}, { passive: false });

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function tryTapDoor(cx, cy) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(doorHitMeshes, false);
  if (!hits.length) return;
  for (const h of hits) {
    const d = doors.find((x) => x.id === h.object.userData.doorId);
    if (!d || d.open) continue;
    const dd = Math.hypot(player.x - d.x, player.z - d.z);
    if (dd <= 4.6 && hasLineOfSight(player.x, player.z, d.x, d.z)) { openQuiz(d); return; }
    if (dd > 4.6) { toast(I18N[state.lang].toastFar); return; }
  }
}
function hasLineOfSight(x1, z1, x2, z2) {
  const steps = 28;
  for (let i = 3; i < steps - 2; i++) {
    const t = i / steps;
    const px = lerp(x1, x2, t), pz = lerp(z1, z2, t);
    const c = Math.floor(px / CELL + COLS / 2), r = Math.floor(pz / CELL + ROWS / 2);
    if (c >= 0 && r >= 0 && c < COLS && r < ROWS && wallGrid[r][c]) return false;
  }
  return true;
}

// 조이스틱
const joy = { active: false, id: null, x: 0, y: 0 };
const joyBase = $('joyBase');
const joyKnob = $('joyKnob');
function resetJoy() {
  joy.active = false; joy.id = null; joy.x = 0; joy.y = 0;
  joyKnob.style.transform = 'translate(0px, 0px)';
}
function joyUpdate(e) {
  const r = joyBase.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const maxR = r.width / 2 - 8;
  const len = Math.hypot(dx, dy);
  if (len > maxR) { dx = dx / len * maxR; dy = dy / len * maxR; }
  joy.x = dx / maxR; joy.y = dy / maxR;
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}
joyBase.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  ensureAudio();
  joy.active = true; joy.id = e.pointerId;
  try { joyBase.setPointerCapture(e.pointerId); } catch (err) {}
  joyUpdate(e);
});
joyBase.addEventListener('pointermove', (e) => { if (joy.active && joy.id === e.pointerId) joyUpdate(e); });
function joyEnd(e) { if (joy.id === e.pointerId) resetJoy(); }
joyBase.addEventListener('pointerup', joyEnd);
joyBase.addEventListener('pointercancel', joyEnd);

/* ────────────────────────── 컨페티 ────────────────────────── */
const confetti = (() => {
  const cv = $('confetti');
  const cx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const parts = [];
  let rainT = 0;
  let dirty = false;
  const COLORS = ['#ffd23f', '#ff6b6b', '#4dabf7', '#51cf66', '#cc5de8', '#ff922b', '#ffffff', '#63e6be'];
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();
  function spawn(x, y, vx, vy, g, life) {
    parts.push({
      x, y, vx, vy, g, w: 6 + Math.random() * 8, h: 4 + Math.random() * 6,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12,
      color: COLORS[(Math.random() * COLORS.length) | 0],
      life, age: 0, shape: Math.random() < 0.25 ? 'c' : 'r',
    });
  }
  function burst(x, y, n = 40) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 140 + Math.random() * 430;
      spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 230, 720, 1.1 + Math.random() * 0.9);
    }
  }
  function rain(sec = 3) { rainT = Math.max(rainT, sec); }
  function tick(dt) {
    if (!parts.length && rainT <= 0) {
      if (dirty) { cx.clearRect(0, 0, W, H); dirty = false; }
      return;
    }
    dirty = true;
    if (rainT > 0) {
      rainT -= dt;
      for (let i = 0; i < 5; i++) {
        spawn(Math.random() * W, -20, (Math.random() - 0.5) * 130, 70 + Math.random() * 170, 260, 2.4 + Math.random());
      }
    }
    cx.clearRect(0, 0, W, H);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age > p.life || p.y > H + 40) { parts.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= (1 - 0.9 * dt);
      p.rot += p.vr * dt;
      const alpha = clamp(1.4 - (p.age / p.life) * 1.4, 0, 1);
      cx.save();
      cx.globalAlpha = alpha;
      cx.translate(p.x, p.y);
      cx.rotate(p.rot);
      cx.fillStyle = p.color;
      if (p.shape === 'c') { cx.beginPath(); cx.arc(0, 0, p.w * 0.55, 0, Math.PI * 2); cx.fill(); }
      else cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      cx.restore();
    }
  }
  function clear() { parts.length = 0; rainT = 0; }
  return { burst, rain, tick, clear, resize };
})();

const projV = new THREE.Vector3();
function burstAtDoor(d, n) {
  projV.set(d.x, 2.2, d.z).project(camera);
  const sx = (projV.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-projV.y * 0.5 + 0.5) * window.innerHeight;
  if (sx > -40 && sx < window.innerWidth + 40 && sy > -40 && sy < window.innerHeight + 40) confetti.burst(sx, sy, n);
  else confetti.burst(window.innerWidth / 2, window.innerHeight * 0.4, Math.min(n, 34));
}

/* ────────────────────────── 게임 진행 ────────────────────────── */
function resetDoor(d) {
  d.open = false; d.state = 'locked'; d.t = 0;
  const up = d.slide === 'up';
  d.pivot.position.set(0, up ? 2.75 : 0, 0);
  d.pivot.scale.set(1, 1, 1);
  d.glow.material.opacity = 0;
  d.lockedSpr.visible = true;
  d.openSpr.visible = false;
  d.key.visible = true;
}

function resetRun() {
  cancelQuizTimers();
  el.quizOverlay.classList.add('hidden');
  el.mapOverlay.classList.add('hidden');
  el.resultOverlay.classList.add('hidden');
  quiz.active = false; quiz.door = null; quiz.busy = false; quiz.final = false;
  state.mapOpen = false;
  state.escaped = false; state.newRecord = false;
  state.running = true; state.started = true;
  state.startedAt = performance.now(); state.elapsed = 0;
  state.solved = 0; state.correct = 0; state.wrong = 0; state.nearDoor = null;
  player.x = wx(START.col); player.z = wz(START.row); player.y = 0; player.vy = 0; player.grounded = true;
  player.yaw = Math.PI / 2; player.walkPhase = 0; player.wave = 2.6; player.landT = 0;
  player.moving = false; player.speedNow = 0;
  cam.yaw = -Math.PI / 2; cam.pitch = 0.42; cam.dist = 7.8;
  cam.target.set(player.x, 1.5, player.z);
  cam.cur.set(player.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, 1.5 + Math.sin(cam.pitch) * cam.dist, player.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
  for (const d of doors) resetDoor(d);
  keys = {};
  resetJoy();
  confetti.clear();
  lastTimerText = '';
  updateHud();
}

function startGame() {
  ensureAudio();
  Sfx.unlock();
  Sfx.click();
  el.startOverlay.classList.add('hidden');
  document.documentElement.classList.add('started');
  resetRun();
}

function renderResult() {
  const L = I18N[state.lang];
  $('resultTime').textContent = fmtTime(state.elapsed);
  $('resultDoors').textContent = `${state.solved}/10`;
  $('resultCorrect').textContent = String(state.correct);
  $('resultWrong').textContent = String(state.wrong);
  const attempts = state.correct + state.wrong;
  $('resultAccuracy').textContent = attempts ? `${Math.round((state.correct / attempts) * 100)}%` : '100%';
  const rec = $('resultRecord');
  rec.classList.toggle('new', state.newRecord);
  rec.textContent = state.newRecord
    ? `${L.newRecord} · ${fmtTime(state.best)}`
    : `${L.bestRecord} · ${fmtTime(state.best)}`;
}

function triggerSuccess() {
  if (state.escaped) return;
  state.escaped = true;
  state.running = false;
  state.elapsed = (performance.now() - state.startedAt) / 1000;
  player.wave = 6;
  keys = {};
  resetJoy();
  Sfx.escape();
  confetti.rain(3.4);
  confetti.burst(window.innerWidth / 2, window.innerHeight * 0.35, 90);
  let best = 0;
  try { best = parseFloat(localStorage.getItem('escape3d_best_v1') || '0') || 0; } catch (e) {}
  state.newRecord = !best || state.elapsed < best;
  state.best = state.newRecord ? state.elapsed : best;
  if (state.newRecord) {
    try { localStorage.setItem('escape3d_best_v1', String(state.elapsed)); } catch (e) {}
    setTimeout(() => Sfx.record(), 1300);
  }
  renderResult();
  el.resultOverlay.classList.remove('hidden');
}

el.btnStart.addEventListener('click', startGame);
$('btnReplay').addEventListener('click', () => {
  ensureAudio();
  Sfx.click();
  resetRun();
});

/* ────────────────────────── 언어 전환 ────────────────────────── */
function setLang(lang) {
  if (lang !== 'ko' && lang !== 'en') return;
  if (state.lang === lang) return;
  state.lang = lang;
  try { localStorage.setItem('escape3d_lang', lang); } catch (e) {}
  applyLang();
  if (quiz.active && !quiz.final) {
    cancelQuizTimers();
    el.quizFeedback.className = '';
    el.quizFeedback.textContent = '';
    renderQuiz();
  }
  if (state.escaped) renderResult();
}
document.querySelectorAll('#langToggle button').forEach((b) => {
  b.addEventListener('click', () => { Sfx.click(); setLang(b.dataset.lang); });
});

/* ────────────────────────── 프레임 업데이트 ────────────────────────── */
let clock = 0;
let lastMapDraw = 0;
let lastPromptKey = '';

function updateInput(dt) {
  const blocked = !state.running || state.escaped || quiz.active || state.mapOpen;
  let ix = 0, iz = 0;
  if (!blocked) {
    if (keys['KeyW'] || keys['ArrowUp']) iz += 1;
    if (keys['KeyS'] || keys['ArrowDown']) iz -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
    if (joy.active) { ix += joy.x; iz += -joy.y; }
  }
  let len = Math.hypot(ix, iz);
  if (len > 1) { ix /= len; iz /= len; len = 1; }
  if (len < 0.09) { ix = 0; iz = 0; len = 0; }
  const SPEED = 5.9;
  player.moving = len > 0;
  player.speedNow = SPEED * len;
  if (len > 0) {
    const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    const rx = -fz, rz = fx;
    let mx = fx * iz + rx * ix, mz = fz * iz + rz * ix;
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml; mz /= ml;
    let nx = player.x + mx * SPEED * len * dt;
    let nz = player.z + mz * SPEED * len * dt;
    [nx, nz] = resolveCollision(nx, nz, 0.52);
    player.x = nx; player.z = nz;
    const targetYaw = Math.atan2(mx, mz);
    player.yaw += shortestAngle(player.yaw, targetYaw) * Math.min(1, dt * 14);
  }
  if (!player.grounded) {
    player.vy -= 21 * dt;
    player.y += player.vy * dt;
    if (player.y <= 0) { player.y = 0; player.vy = 0; player.grounded = true; player.landT = 0.16; }
  }
  if (player.landT > 0) player.landT = Math.max(0, player.landT - dt);
  if (player.wave > 0) player.wave = Math.max(0, player.wave - dt);

  if (state.running && !state.escaped && doors[9].open) {
    if (Math.hypot(player.x - exitPos.x, player.z - exitPos.z) < 1.55) triggerSuccess();
  }
}

function animateAvatar(dt) {
  const a = avatar;
  let bob = 0;
  if (player.moving && player.grounded) {
    player.walkPhase += dt * (8.5 + player.speedNow * 0.9);
    bob = Math.abs(Math.sin(player.walkPhase)) * 0.07;
  } else {
    player.walkPhase += dt * 2.2;
  }
  const squash = player.landT > 0 ? Math.sin((player.landT / 0.16) * Math.PI) * 0.16 : 0;
  a.group.position.set(player.x, player.y + bob, player.z);
  a.group.rotation.y = player.yaw;
  const stretch = !player.grounded ? 1.07 : 1;
  a.group.scale.set(1 + squash * 0.6, (1 - squash) * stretch, 1 + squash * 0.6);

  const swing = player.moving && player.grounded ? Math.sin(player.walkPhase) * 0.85 : 0;
  a.legL.rotation.x = swing;
  a.legR.rotation.x = -swing;
  a.armL.rotation.set(-swing * 0.8, 0, -0.16);
  a.armR.rotation.set(swing * 0.8, 0, 0.16);
  if (!player.grounded) {
    a.armL.rotation.x = -2.5; a.armR.rotation.x = -2.5;
    a.armL.rotation.z = -0.35; a.armR.rotation.z = 0.35;
    a.legL.rotation.x = 0.55; a.legR.rotation.x = -0.35;
  }
  if (player.wave > 0 && player.grounded) {
    a.armR.rotation.z = 2.35 + Math.sin(clock * 13) * 0.34;
    a.armR.rotation.x = -0.15;
    a.head.rotation.z = Math.sin(clock * 13) * 0.07;
  } else {
    a.head.rotation.z = 0;
  }
  a.head.position.y = 1.74 + Math.sin(clock * 2.4) * 0.012;

  shadow.position.set(player.x, 0.03, player.z);
  const k = clamp(1 - player.y * 0.18, 0.55, 1);
  shadow.scale.setScalar(k);
  shadow.material.opacity = clamp(0.5 * k, 0.22, 0.5);
}

function updateCamera(dt) {
  cam.target.x = lerp(cam.target.x, player.x, 1 - Math.exp(-13 * dt));
  cam.target.y = lerp(cam.target.y, 1.5 + player.y * 0.6, 1 - Math.exp(-10 * dt));
  cam.target.z = lerp(cam.target.z, player.z, 1 - Math.exp(-13 * dt));
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const dirx = Math.sin(cam.yaw) * cp, diry = sp, dirz = Math.cos(cam.yaw) * cp;
  const maxD = cam.dist;
  let allowed = maxD;
  for (let i = 2; i <= 24; i++) {
    const t = i / 24;
    const px = cam.target.x + dirx * maxD * t;
    const py = cam.target.y + diry * maxD * t;
    const pz = cam.target.z + dirz * maxD * t;
    if (py < WALL_H + 0.4) {
      const c = Math.floor(px / CELL + COLS / 2), r = Math.floor(pz / CELL + ROWS / 2);
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS || wallGrid[r][c]) {
        allowed = Math.max(1.8, maxD * ((i - 1.25) / 24));
        break;
      }
    }
  }
  const dx = cam.target.x + dirx * allowed;
  const dy = Math.max(0.95, cam.target.y + diry * allowed);
  const dz = cam.target.z + dirz * allowed;
  const k = 1 - Math.exp(-16 * dt);
  cam.cur.x = lerp(cam.cur.x, dx, k);
  cam.cur.y = lerp(cam.cur.y, dy, k);
  cam.cur.z = lerp(cam.cur.z, dz, k);
  camera.position.copy(cam.cur);
  camera.lookAt(cam.target.x, cam.target.y, cam.target.z);
}

function updateDoors(dt) {
  for (const d of doors) {
    if (d.state === 'opening') {
      d.t = Math.min(1, d.t + dt / 1.15);
      const e = easeInOutCubic(d.t);
      if (d.slide === 'up') {
        d.pivot.scale.y = Math.max(0.02, 1 - e * 0.985);
        d.pivot.position.y = 2.75 + Math.sin(d.t * Math.PI) * 0.1;
      } else {
        const sign = d.slide === 'side+' ? 1 : -1;
        if (d.horiz) d.pivot.position.z = sign * 2.56 * e;
        else d.pivot.position.x = sign * 2.56 * e;
      }
      d.glow.material.opacity = e * (d.isBoss ? 0.24 : 0.15);
      if (d.t >= 1) {
        d.state = 'open';
        d.lockedSpr.visible = false;
        d.openSpr.visible = true;
      }
    }
  }
}

function updateWorldFx(dt) {
  exitRing.rotation.z += dt * 0.8;
  exitSwirl.rotation.z -= dt * 1.9;
  exitSwirl.material.opacity = 0.24 + 0.11 * Math.sin(clock * 3);
  exitBeam.rotation.y += dt * 0.4;
  const wantBeam = doors[9].open ? 0.6 : 0.25;
  exitBeam.material.opacity = lerp(exitBeam.material.opacity, wantBeam + Math.sin(clock * 2.2) * 0.05, Math.min(1, dt * 3));
  exitLabel.position.y = 5.05 + Math.sin(clock * 2) * 0.13;
  for (const d of doors) {
    if (d.key.visible) {
      d.key.rotation.y += dt * 2.2;
      d.key.position.y = 4.95 + Math.sin(clock * 2.2 + d.id) * 0.12;
    }
    const bob = Math.sin(clock * 2 + d.id * 0.7) * 0.06;
    d.lockedSpr.position.y = 4.02 + bob;
    d.openSpr.position.y = 4.02 + bob;
  }
  for (const c of clouds) {
    c.position.x += c.userData.v * dt;
    if (c.position.x > 62) c.position.x = -62;
  }
  stars.rotation.y += dt * 0.02;
  stars.position.y = Math.sin(clock * 0.6) * 0.25;
}

function updateNearDoor() {
  if (!state.running || state.escaped || quiz.active || state.mapOpen || !state.started) {
    if (state.nearDoor) {
      state.nearDoor = null;
      el.doorPrompt.classList.add('hidden');
      el.btnOpen.classList.add('dim');
    } else {
      el.btnOpen.classList.add('dim');
    }
    return;
  }
  const d = nearestLockedDoor(4.35);
  state.nearDoor = d;
  el.btnOpen.classList.toggle('dim', !d);
  if (d) {
    const L = I18N[state.lang];
    const txt = tf(IS_TOUCH ? L.promptOpenMobile : L.promptOpen, { n: d.num });
    if (txt !== lastPromptKey) {
      lastPromptKey = txt;
      el.doorPromptText.textContent = txt;
      el.statDoors.dataset.door = String(d.num);
    }
    el.doorPrompt.classList.remove('hidden');
  } else {
    el.doorPrompt.classList.add('hidden');
  }
}

function updateMinimap(now) {
  if (!state.started) return;
  if (now - lastMapDraw > 70) {
    lastMapDraw = now;
    drawMinimap(el.minimap, false);
    if (state.mapOpen) drawMinimap(el.minimapBig, true);
  } else if (state.mapOpen) {
    drawMinimap(el.minimapBig, true);
  }
}

function applyPixelRatio() {
  const w = window.innerWidth;
  const base = Math.min(window.devicePixelRatio || 1, w < 760 ? 1.8 : 2);
  renderer.setPixelRatio(Math.max(0.35, base * resScale));
}
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  applyPixelRatio();
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.75 ? 66 : 57;
  camera.updateProjectionMatrix();
  confetti.resize();
  if (state.mapOpen) sizeBigMap();
}
window.addEventListener('resize', onResize);

// 적응형 해상도: fps가 낮으면 렌더 해상도를 단계적으로 낮춰 부드럽게 유지 (고사양·일반 기기는 1.0 그대로)
let resScale = 1;
let autoRes = true;
let fpsFrames = 0;
let fpsT0 = performance.now();
function adaptQuality(now) {
  fpsFrames += 1;
  const span = now - fpsT0;
  if (span < 1500) return;
  const fps = (fpsFrames * 1000) / span;
  fpsFrames = 0; fpsT0 = now;
  if (!autoRes) return;
  if (fps < 28 && resScale > 0.4) { resScale = Math.max(0.4, resScale * 0.68); applyPixelRatio(); }
  else if (fps > 54 && resScale < 1) { resScale = Math.min(1, resScale + 0.12); applyPixelRatio(); }
}

let last = performance.now();
function stepGame(dt) {
  clock += dt;
  updateInput(dt);
  animateAvatar(dt);
  updateCamera(dt);
  updateDoors(dt);
  updateWorldFx(dt);
}
function loop(now) {
  requestAnimationFrame(loop);
  // 프레임이 느린 기기에서도 게임 속도(이동·점프·문 열림)가 일정하도록 물리/이동을 작은 스텝으로 나눠 계산
  const dt = Math.min(0.16, Math.max(0.0001, (now - last) / 1000));
  last = now;
  adaptQuality(now);
  const steps = Math.max(1, Math.ceil(dt / 0.034));
  const sub = dt / steps;
  for (let i = 0; i < steps; i++) stepGame(sub);
  updateTimer(now);
  updateNearDoor();
  updateMinimap(now);
  confetti.tick(dt);
  renderer.render(scene, camera);
}

/* ────────────────────────── 부팅 ────────────────────────── */
onResize();
// 초기 카메라 위치(시작 화면 미리보기)
cam.target.set(player.x, 1.5, player.z);
cam.cur.set(
  player.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
  1.5 + Math.sin(cam.pitch) * cam.dist,
  player.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist
);
camera.position.copy(cam.cur);
camera.lookAt(cam.target);
applyLang();
animateAvatar(0.016);
updateCamera(0.016);

// 도어 초기 배지/위치 정리
for (const d of doors) resetDoor(d);

// 테스트/디버그용 읽기 전용 정보 (정답은 노출하지 않음)
window.__escape3d = {
  version: '1.0',
  // 테스트용: 문이 화면 어디에 그려졌는지(뷰포트 px) — 정답 정보 아님
  // 테스트/스크린샷용: 렌더 해상도 배율 (null = 자동)
  setQuality: (scale) => {
    if (scale == null) { autoRes = true; resScale = IS_SOFT_GL ? 0.4 : 1; applyPixelRatio(); }
    else { autoRes = false; resScale = clamp(Number(scale) || 1, 0.3, 2); applyPixelRatio(); }
    return resScale;
  },
  screenOf: (doorId) => {
    const d = doors.find((x) => x.id === doorId);
    if (!d) return null;
    const v = new THREE.Vector3(d.x, 1.8, d.z).project(camera);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, visible: v.z < 1 };
  },
  getState: () => ({
    started: state.started, running: state.running, escaped: state.escaped, lang: state.lang,
    solved: state.solved, correct: state.correct, wrong: state.wrong,
    player: { x: +player.x.toFixed(3), z: +player.z.toFixed(3), y: +player.y.toFixed(3), yaw: +player.yaw.toFixed(3), grounded: player.grounded },
    cam: { yaw: +cam.yaw.toFixed(3), pitch: +cam.pitch.toFixed(3) },
    doors: doors.map((d) => ({ id: d.id, open: d.open, state: d.state, x: d.x, z: d.z })),
    quiz: quiz.active ? { door: quiz.door ? quiz.door.num : null, type: quiz.q ? quiz.q.type : null, busy: quiz.busy, final: quiz.final } : null,
    mapOpen: state.mapOpen, nearDoor: state.nearDoor ? state.nearDoor.num : null,
    elapsed: +state.elapsed.toFixed(2),
  }),
};
window.__escape3dReady = true;

requestAnimationFrame(loop);
