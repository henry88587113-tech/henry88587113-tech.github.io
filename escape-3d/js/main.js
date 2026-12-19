/**
 * escape-3d · main.js — 진짜 3D 방탈출 미로 (Three.js 카툰 3D · 0원 · 모바일/PC 60fps)
 *
 * · 직접 아바타로 3D 복도/방을 걸어 다니며 잠긴 문 10개의 문제를 풀고 EXIT로 탈출
 * · PC: WASD/방향키 · Space 점프 · E 또는 문 클릭 · 마우스 드래그 시점
 * · 모바일: 좌하단 조이스틱 · 화면 드래그 시점 · 우하단 Open Door / Jump 버튼
 */
import * as THREE from 'three';
import { COLS, ROWS, CELL, WALL_H, MAP, DOORS, START, EXIT, QUESTIONS, I18N, CASTER, POSTERS } from './data.js?v=4';
import { Sfx, ensureAudio } from './audio.js?v=4';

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
  broadcast: false,   // v2: 중계 모드 (분할 레이아웃 + 드론 카메라 + 중계 패널)
  caster: false,      // v2: AI 캐스터 음성 ON/OFF
  uiModal: null,      // v2: 'avatar' | 'ranking' | null (열려 있으면 이동 입력 차단)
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

/* ────────────────────────── v2: 4대 사이트 브랜드 배너/포스터 (벽면 3D 액자) ────────────────────────── */
function makePosterTexture(p) {
  const [c, x] = canvas2d(768, 384);
  const g = x.createLinearGradient(0, 0, 768, 384);
  g.addColorStop(0, p.bg1); g.addColorStop(1, p.bg2);
  x.fillStyle = g; x.fillRect(0, 0, 768, 384);
  // 대각선 빛줄기
  x.save();
  x.globalAlpha = 0.09; x.fillStyle = '#ffffff';
  for (let i = 0; i < 7; i++) {
    x.beginPath();
    x.moveTo(i * 150, 0); x.lineTo(i * 150 + 64, 0);
    x.lineTo(i * 150 - 130, 384); x.lineTo(i * 150 - 194, 384);
    x.closePath(); x.fill();
  }
  x.restore();
  // 상단 광채
  const rg = x.createRadialGradient(120, 40, 10, 120, 40, 330);
  rg.addColorStop(0, 'rgba(255,255,255,0.3)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = rg; x.fillRect(0, 0, 768, 384);
  // 테두리
  x.strokeStyle = 'rgba(255,255,255,0.88)'; x.lineWidth = 14; rrPath(x, 14, 14, 740, 356, 34); x.stroke();
  x.strokeStyle = p.accent; x.lineWidth = 6; rrPath(x, 32, 32, 704, 320, 24); x.stroke();
  // 이모지 배지
  x.font = '148px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", Arial, sans-serif';
  x.textAlign = 'left'; x.textBaseline = 'middle';
  x.fillText(p.emoji, 62, 148);
  // 한글 이름
  x.textBaseline = 'alphabetic';
  x.font = '900 106px "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", Arial, sans-serif';
  x.lineWidth = 16; x.strokeStyle = 'rgba(0,0,0,0.38)'; x.lineJoin = 'round';
  x.strokeText(p.ko, 242, 180);
  x.fillStyle = p.ink; x.fillText(p.ko, 242, 180);
  // 영문 이름
  x.font = '900 56px "EscapeLatin", "Segoe UI", Arial, sans-serif';
  x.fillStyle = p.accent; x.fillText(p.en, 244, 250);
  // 설명
  x.font = '800 30px "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", Arial, sans-serif';
  x.fillStyle = 'rgba(255,255,255,0.94)'; x.fillText(p.sub, 64, 344);
  x.font = '700 24px "EscapeLatin", Arial, sans-serif';
  x.fillStyle = 'rgba(255,255,255,0.75)'; x.textAlign = 'right';
  x.fillText(p.subEn, 704, 344);
  // 새 탭 열기 표시
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.beginPath(); x.arc(688, 92, 38, 0, Math.PI * 2);
  x.fillStyle = 'rgba(255,255,255,0.18)'; x.fill();
  x.lineWidth = 5; x.strokeStyle = p.accent; x.stroke();
  x.fillStyle = p.accent; x.font = '900 46px Arial, sans-serif';
  x.fillText('↗', 688, 94);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const posterHitMeshes = [];
function buildPosters() {
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xffd24a, roughness: 0.35, metalness: 0.45, emissive: 0x6b4300, emissiveIntensity: 0.35 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  const W = 2.16, H = 1.08;
  for (const p of POSTERS) {
    const cx = wx(p.wall.col), cz = wz(p.wall.row);
    const off = CELL / 2 + 0.1; // 벽면에서 살짝 앞(offset) — 벽에 박히지 않음
    let px = cx, pz = cz, ry = 0;
    if (p.face === 'N') { pz = cz - off; ry = Math.PI; }
    else if (p.face === 'S') { pz = cz + off; ry = 0; }
    else if (p.face === 'E') { px = cx + off; ry = Math.PI / 2; }
    else if (p.face === 'W') { px = cx - off; ry = -Math.PI / 2; }
    const group = new THREE.Group();
    group.position.set(px, 1.88, pz);
    group.rotation.y = ry;
    scene.add(group);
    // 3D 액자 테두리
    const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, H + 0.16, 0.08), frameMat);
    frame.position.z = -0.04;
    group.add(frame);
    // 포스터 판 (앞면 = +Z → 그룹 회전으로 벽면 정면을 향함)
    const tex = makePosterTexture(p);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.05, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.32 });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
    plane.position.z = 0.012;
    group.add(plane);
    // 클릭/탭 판정용 투명 박스
    const hit = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, H + 0.14, 0.14), hitMat);
    hit.position.z = 0.02;
    hit.userData.posterUrl = p.url;
    hit.userData.posterId = p.id;
    group.add(hit);
    posterHitMeshes.push(hit);
    // 위쪽 작은 벽등
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, 0.07, 0.1), lampMat);
    lamp.position.set(0, H / 2 + 0.2, 0.04);
    group.add(lamp);
  }
}
buildPosters();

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

/* ────────────────────────── 아바타 (v2: 꾸미기 · localStorage 유지) ────────────────────────── */
const AVATAR_KEY = 'escape3d_avatar_v1';
const AVATAR_DEFAULTS = { hood: 'sun', hair: 'brown', hat: 'none', pack: 'red' };
const AVATAR_OPTS = {
  hood: [
    { id: 'sun', color: '#ffcf3f' }, { id: 'coral', color: '#ff7a6b' }, { id: 'sky', color: '#4da3ff' },
    { id: 'mint', color: '#37d39b' }, { id: 'grape', color: '#a06bff' }, { id: 'pink', color: '#ff8fc7' },
  ],
  hair: [
    { id: 'brown', color: '#3d2a1a', style: 'short' },
    { id: 'black', color: '#26222e', style: 'bob' },
    { id: 'gold', color: '#f2bf3a', style: 'spike' },
    { id: 'pink', color: '#ff6fa8', style: 'pony' },
    { id: 'sky', color: '#59b8ff', style: 'twin' },
    { id: 'purple', color: '#9b5cf6', style: 'curly' },
  ],
  hat: [
    { id: 'none', icon: '🚫' }, { id: 'cap', icon: '🧢' }, { id: 'crown', icon: '👑' }, { id: 'cat', icon: '🐱' }, { id: 'explorer', icon: '🧭' },
  ],
  pack: [
    { id: 'red', color: '#ff6b6b' }, { id: 'blue', color: '#4d8dff' }, { id: 'green', color: '#37c97a' },
    { id: 'yellow', color: '#ffc63d' }, { id: 'purple', color: '#a66bff' },
  ],
};
function avOpt(list, id) { return list.find((o) => o.id === id) || list[0]; }
function loadAvatarCfg() {
  const cfg = { ...AVATAR_DEFAULTS };
  try {
    const raw = JSON.parse(localStorage.getItem(AVATAR_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      cfg.hood = avOpt(AVATAR_OPTS.hood, raw.hood).id;
      cfg.hair = avOpt(AVATAR_OPTS.hair, raw.hair).id;
      cfg.hat = avOpt(AVATAR_OPTS.hat, raw.hat).id;
      cfg.pack = avOpt(AVATAR_OPTS.pack, raw.pack).id;
    }
  } catch (e) {}
  return cfg;
}
let avatarCfg = loadAvatarCfg();

function disposeGroupChildren(group) {
  while (group.children.length) {
    const c = group.children[group.children.length - 1];
    group.remove(c);
    if (c.traverse) c.traverse((n) => { if (n.geometry && n.geometry.dispose) n.geometry.dispose(); });
  }
}

function buildHair(group, style, mHair, mAccent) {
  disposeGroupChildren(group);
  const add = (geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, mat = mHair) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
    group.add(m); return m;
  };
  // 기본 머리 덮개 + 앞머리
  add(new THREE.SphereGeometry(0.455, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), 0, 0.05, -0.03, -0.22, 0, 0);
  add(new THREE.SphereGeometry(0.2, 14, 10), 0.12, 0.22, 0.3, 0, 0, 0, 1.1, 0.55, 0.6);
  if (style === 'bob') {
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.2, 14, 12), s * 0.36, -0.12, 0.02, 0, 0, 0, 0.62, 1.25, 0.85);
    add(new THREE.SphereGeometry(0.3, 14, 12), 0, -0.12, -0.2, 0, 0, 0, 1, 0.85, 0.7);
  } else if (style === 'spike') {
    const spikes = [[0, 0.5, 0.04, 0, 0.16], [0.2, 0.44, -0.02, 0.45, 0.14], [-0.2, 0.44, -0.02, -0.45, 0.14], [0.08, 0.44, -0.22, 0.22, 0.14], [-0.08, 0.44, -0.22, -0.22, 0.14]];
    for (const [x, y, z, rz, r] of spikes) add(new THREE.ConeGeometry(r, 0.34, 8), x, y, z, 0.1, 0, rz);
  } else if (style === 'pony') {
    add(new THREE.SphereGeometry(0.19, 14, 12), 0, -0.2, -0.44, 0.35, 0, 0, 0.85, 1.0, 0.85);
    add(new THREE.SphereGeometry(0.15, 12, 10), 0, -0.46, -0.5, 0.25, 0, 0, 0.85, 1.25, 0.85);
    add(new THREE.TorusGeometry(0.12, 0.035, 8, 18), 0, -0.02, -0.44, 0.9, 0, 0, 1, 1, 1, mAccent);
  } else if (style === 'twin') {
    for (const s of [-1, 1]) {
      add(new THREE.SphereGeometry(0.17, 12, 10), s * 0.48, -0.02, -0.06, 0, 0, 0, 0.8, 1.15, 0.8);
      add(new THREE.SphereGeometry(0.15, 12, 10), s * 0.5, -0.3, -0.1, 0, 0, s * 0.1, 0.8, 1.35, 0.8);
      add(new THREE.TorusGeometry(0.1, 0.032, 8, 16), s * 0.42, 0.08, -0.05, 1.0, 0, 0, 1, 1, 1, mAccent);
    }
  } else if (style === 'curly') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      add(new THREE.SphereGeometry(0.15, 10, 8), Math.cos(a) * 0.3, 0.3 - (i % 3) * 0.06, Math.sin(a) * 0.26 - 0.05);
    }
    add(new THREE.SphereGeometry(0.2, 10, 8), 0, 0.46, 0);
  }
}

function buildHat(group, hatId, mHat, mHatAccent, mHood) {
  disposeGroupChildren(group);
  if (hatId === 'none') return;
  const add = (geo, x, y, z, mat, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
    group.add(m); return m;
  };
  if (hatId === 'cap') {
    add(new THREE.SphereGeometry(0.47, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), 0, 0.14, 0, mHat);
    add(new THREE.CylinderGeometry(0.62, 0.62, 0.055, 26), 0, 0.2, 0.14, mHatAccent);
    add(new THREE.SphereGeometry(0.07, 10, 8), 0, 0.61, 0, mHatAccent);
  } else if (hatId === 'crown') {
    add(new THREE.TorusGeometry(0.3, 0.055, 8, 22), 0, 0.42, 0, mHat, Math.PI / 2, 0, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(new THREE.ConeGeometry(0.075, 0.2, 6), Math.cos(a) * 0.3, 0.54, Math.sin(a) * 0.3, mHat);
    }
  } else if (hatId === 'cat') {
    for (const s of [-1, 1]) {
      add(new THREE.ConeGeometry(0.15, 0.3, 4), s * 0.27, 0.42, 0.0, mHood, 0, Math.PI / 4, -s * 0.28);
      add(new THREE.ConeGeometry(0.085, 0.17, 4), s * 0.27, 0.42, 0.03, mHatAccent, 0, Math.PI / 4, -s * 0.28);
    }
  } else if (hatId === 'explorer') {
    add(new THREE.CylinderGeometry(0.4, 0.46, 0.28, 22), 0, 0.34, 0, mHat);
    add(new THREE.CylinderGeometry(0.68, 0.68, 0.05, 28), 0, 0.22, 0, mHat);
    add(new THREE.TorusGeometry(0.44, 0.04, 8, 24), 0, 0.27, 0, mHatAccent, Math.PI / 2, 0, 0);
    add(new THREE.SphereGeometry(0.075, 10, 8), 0, 0.5, 0, mHatAccent);
  }
}

function createAvatarRig() {
  const g = new THREE.Group();
  const mats = {
    skin: new THREE.MeshStandardMaterial({ color: 0xffe0b8, roughness: 0.65 }),
    hood: new THREE.MeshStandardMaterial({ color: 0xffcf3f, roughness: 0.55 }),
    pants: new THREE.MeshStandardMaterial({ color: 0x3f7cf6, roughness: 0.6 }),
    shoe: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
    hair: new THREE.MeshStandardMaterial({ color: 0x3d2a1a, roughness: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1e1a2e, roughness: 0.4 }),
    pack: new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.6 }),
    cheek: new THREE.MeshStandardMaterial({ color: 0xff9db0, roughness: 0.8 }),
    hat: new THREE.MeshStandardMaterial({ color: 0xff5a5f, roughness: 0.5 }),
    hatAccent: new THREE.MeshStandardMaterial({ color: 0xfff3c4, roughness: 0.5 }),
  };

  // 다리
  const legL = new THREE.Group();
  legL.position.set(-0.17, 0.58, 0);
  {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.26, 4, 10), mats.pants);
    m.position.y = -0.2; legL.add(m);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.34), mats.shoe);
    shoe.position.set(0, -0.43, 0.06); legL.add(shoe);
  }
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.17;
  g.add(legR);

  // 몸통
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.33, 0.36, 6, 14), mats.hood);
  torso.position.y = 1.0;
  g.add(torso);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 8, 20), mats.hood);
  collar.position.set(0, 1.36, 0); collar.rotation.x = Math.PI / 2;
  g.add(collar);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.22), mats.pack);
  pack.position.set(0, 1.02, -0.34);
  g.add(pack);

  // 머리
  const head = new THREE.Group();
  head.position.y = 1.74;
  g.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.43, 24, 18), mats.skin);
  skull.scale.set(1, 0.95, 0.96);
  head.add(skull);
  const hairGroup = new THREE.Group();
  head.add(hairGroup);
  const hatGroup = new THREE.Group();
  head.add(hatGroup);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), mats.dark);
    eye.position.set(sx * 0.16, 0.02, 0.385);
    head.add(eye);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), mats.shoe);
    shine.position.set(sx * 0.16 + 0.02, 0.05, 0.43);
    head.add(shine);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), mats.cheek);
    cheek.position.set(sx * 0.27, -0.08, 0.32); cheek.scale.set(1, 0.6, 0.45);
    head.add(cheek);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 8, 16, Math.PI), mats.dark);
  mouth.position.set(0, -0.08, 0.385); mouth.rotation.z = Math.PI;
  head.add(mouth);

  // 팔
  const armL = new THREE.Group();
  armL.position.set(-0.43, 1.28, 0);
  {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.28, 4, 10), mats.hood);
    m.position.y = -0.22; armL.add(m);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), mats.skin);
    hand.position.y = -0.44; armL.add(hand);
  }
  g.add(armL);
  const armR = armL.clone();
  armR.position.x = 0.43;
  g.add(armR);

  return { group: g, legL, legR, armL, armR, head, hairGroup, hatGroup, mats };
}

function applyAvatarLook(rig, cfg) {
  const hood = avOpt(AVATAR_OPTS.hood, cfg.hood);
  const hair = avOpt(AVATAR_OPTS.hair, cfg.hair);
  const hat = avOpt(AVATAR_OPTS.hat, cfg.hat);
  const pack = avOpt(AVATAR_OPTS.pack, cfg.pack);
  rig.mats.hood.color.set(hood.color);
  rig.mats.pack.color.set(pack.color);
  rig.mats.hair.color.set(hair.color);
  if (hat.id === 'crown') { rig.mats.hat.color.set('#ffd24a'); rig.mats.hatAccent.color.set('#fff6c9'); }
  else if (hat.id === 'explorer') { rig.mats.hat.color.set('#c9a86a'); rig.mats.hatAccent.color.set('#7a5a2a'); }
  else if (hat.id === 'cap') { rig.mats.hat.color.set('#ff5a5f'); rig.mats.hatAccent.color.set('#fff3c4'); }
  else { rig.mats.hat.color.set(hood.color); rig.mats.hatAccent.color.set('#ffb3c7'); }
  rig.mats.hat.metalness = hat.id === 'crown' ? 0.55 : 0.0;
  rig.mats.hat.roughness = hat.id === 'crown' ? 0.3 : 0.55;
  rig.mats.hat.emissive.set(hat.id === 'crown' ? 0x5a3a00 : 0x000000);
  rig.mats.hat.emissiveIntensity = hat.id === 'crown' ? 0.4 : 0.0;
  buildHair(rig.hairGroup, hair.style, rig.mats.hair, rig.mats.hatAccent);
  buildHat(rig.hatGroup, hat.id, rig.mats.hat, rig.mats.hatAccent, rig.mats.hood);
}

const avatar = createAvatarRig();
applyAvatarLook(avatar, avatarCfg);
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
  // v2
  topMenus: $('topMenus'), btnAvatar: $('btnAvatar'), btnBroadcast: $('btnBroadcast'), btnRanking: $('btnRanking'),
  avatarOverlay: $('avatarOverlay'), avatarCard: $('avatarCard'), avatarClose: $('avatarClose'), avatarDone: $('avatarDone'), avatarReset: $('avatarReset'),
  avatarPreview: $('avatarPreview'), avatarPreviewHint: $('avatarPreviewHint'),
  rankingOverlay: $('rankingOverlay'), rankingCard: $('rankingCard'), rankingClose: $('rankingClose'), rankingDone: $('rankingDone'), rankRows: $('rankRows'), rankMyBest: $('rankMyBest'),
  broadcastPanel: $('broadcastPanel'), bcStageOverlay: $('bcStageOverlay'), bcTopBug: $('bcTopBug'), bcExitChip: $('bcExitChip'), bcExitArrow: $('bcExitArrow'), bcExitDist: $('bcExitDist'), bcBanner: $('bcBanner'),
  bcDoors: $('bcDoors'), bcTimer: $('bcTimer'), bcCorrect: $('bcCorrect'), bcWrong: $('bcWrong'), bcBarFill: $('bcBarFill'),
  bcCard: $('bcCard'), bcDoorBadge: $('bcDoorBadge'), bcTypeBadge: $('bcTypeBadge'), bcPrompt: $('bcPrompt'), bcInput: $('bcInput'), bcStatus: $('bcStatus'), bcCaption: $('bcCaption'),
  bcMinimap: $('bcMinimap'), bcMapWrap: $('bcMapWrap'),
  btnCaster: $('btnCaster'), casterLabel: $('casterLabel'), btnFullscreen: $('btnFullscreen'), fsLabel: $('fsLabel'),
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
  // v2: 새 UI도 언어에 맞춰 갱신
  updateCasterUi();
  updateFullscreenUi();
  syncAvatarUi();
  if (state.uiModal === 'ranking') renderRanking();
  updateBroadcast();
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
  document.documentElement.classList.add('in-quiz');
  Sfx.click();
  renderQuiz();
  // v2: 중계 캐스터/패널
  bc.liveKind = ''; bc.liveText = '';
  if (state.broadcast) {
    casterSay(door.isBoss ? 'boss' : 'challenge', { n: door.num });
    updateBroadcast(true);
  }
}

function finishQuiz() {
  cancelQuizTimers();
  el.quizOverlay.classList.add('hidden');
  document.documentElement.classList.remove('in-quiz');
  quiz.active = false; quiz.door = null; quiz.busy = false; quiz.final = false;
  el.quizBody.innerHTML = '';
  el.quizPrompt.innerHTML = '';
  el.quizFeedback.textContent = '';
  el.quizFeedback.className = '';
  bc.liveKind = ''; bc.liveText = '';
  updateBroadcast(true);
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
  // v2: 중계 패널 — 빨간 펄스 + 캐스터
  bc.liveKind = ''; bc.liveText = '';
  broadcastBanner('wrong', I18N[state.lang].bcWrongPulse);
  pulseBcCard('wrong');
  casterSay('wrong', { n: quiz.door ? quiz.door.num : '' });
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
  // v2: 중계 패널 — 녹색 펄스 + 캐스터
  bc.liveKind = ''; bc.liveText = '';
  broadcastBanner('correct', L.bcCorrectPulse);
  pulseBcCard('correct');
  casterSay('correct', { n: quiz.door ? quiz.door.num : '' });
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
  updateBroadcast(true);
  if (state.solved >= 10) setTimeout(() => casterSay('allOpen'), 1500);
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
  bc.liveKind = ''; bc.liveText = '';
  updateBroadcast(true);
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
      // v2: 중계 패널에 실시간 선택 표시
      bc.liveKind = isPicture ? 'picture' : 'choice';
      bc.liveText = isPicture ? `${opt.emoji} ${opt.label || ''}` : opt;
      updateBroadcast(true);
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
    // v2: 중계 패널에 조립 중인 문장 실시간 표시
    bc.liveKind = 'order';
    bc.liveText = quiz.orderSel.map((i) => tokens[i]).join(' ');
    updateBroadcast();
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
  // v2: 중계 패널 — 입력 중인 글자를 실시간으로 표시
  input.addEventListener('input', () => {
    bc.liveKind = 'blank';
    bc.liveText = input.value;
    updateBroadcast();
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
        bc.liveKind = 'speak'; bc.liveText = opt; updateBroadcast(true);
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
      bc.liveKind = 'speak'; bc.liveText = L.speakListening; updateBroadcast(true);
      rec.onresult = (ev) => {
        const alts = [];
        for (let i = 0; i < ev.results.length; i++) {
          for (let j = 0; j < ev.results[i].length; j++) {
            const tr = ev.results[i][j].transcript;
            if (tr) alts.push(tr);
          }
        }
        heard.textContent = L.speakHeard + '“' + (alts[0] || '') + '”';
        bc.liveKind = 'speak'; bc.liveText = (alts[0] || ''); updateBroadcast(true);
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
        bc.liveKind = ''; bc.liveText = ''; updateBroadcast(true);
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
  if (state.uiModal) {
    if (e.code === 'Escape') closeUiModal();
    return;
  }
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
  if (!state.running || state.escaped || quiz.active || state.mapOpen || state.uiModal) return;
  if (!player.grounded) return;
  player.grounded = false;
  player.vy = 7.3;
  Sfx.jump();
}

function interact() {
  if (!state.running || state.escaped || quiz.active || state.mapOpen || state.uiModal) return;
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
  if (quiz.active || state.mapOpen || state.escaped || !state.started || state.broadcast || state.uiModal) return;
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
  if (quiz.active || state.mapOpen || state.broadcast || state.uiModal) return;
  e.preventDefault();
  cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 0.6, 5.2, 11);
}, { passive: false });

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function tryTapDoor(cx, cy) {
  if (!state.running || state.escaped || quiz.active || state.mapOpen || state.uiModal) return;
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((cx - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((cy - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  // v2: 벽면 브랜드 배너/포스터 클릭 → 새 탭으로 해당 사이트 열기
  const posterHits = posterHitMeshes.length ? raycaster.intersectObjects(posterHitMeshes, false) : [];
  if (posterHits.length) {
    const ph = posterHits[0];
    const url = ph.object.userData.posterUrl;
    const distP = Math.hypot(player.x - ph.point.x, player.z - ph.point.z);
    // 벽 뒤에 가려진 배너가 잘못 눌리지 않도록 거리·시야 확인
    if (url && distP <= 28 && hasLineOfSight(player.x, player.z, ph.point.x, ph.point.z)) {
      Sfx.click();
      toast(I18N[state.lang].posterOpen);
      try { window.open(url, '_blank', 'noopener'); } catch (err) { try { window.open(url, '_blank'); } catch (err2) {} }
      return;
    }
  }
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
  const vs = getViewSize();
  const sx = (projV.x * 0.5 + 0.5) * vs.w;
  const sy = (-projV.y * 0.5 + 0.5) * vs.h;
  if (sx > -40 && sx < vs.w + 40 && sy > -40 && sy < vs.h + 40) confetti.burst(sx, sy, n);
  else confetti.burst(vs.w / 2, vs.h * 0.4, Math.min(n, 34));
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
  document.documentElement.classList.remove('in-quiz', 'escaped-ui');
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
  bc.liveKind = ''; bc.liveText = ''; bc.captionKey = ''; bc.captionVars = {};
  updateHud();
  updateBroadcast(true);
}

function startGame() {
  ensureAudio();
  Sfx.unlock();
  Sfx.click();
  el.startOverlay.classList.add('hidden');
  document.documentElement.classList.add('started');
  resetRun();
  // v2: 중계 캐스터 시작 멘트
  casterSay('start');
  updateBroadcast(true);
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
  document.documentElement.classList.add('escaped-ui');
  // v2: 가상 랭킹에 내 탈출 기록 저장 + 중계 배너/캐스터
  saveEscapeRecord();
  broadcastBanner('correct', I18N[state.lang].bcSuccessPulse);
  pulseBcCard('correct');
  casterSay('escape', {});
  updateBroadcast(true);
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

/* ══════════════════════ v2: 아바타 꾸미기 · 중계 · 캐스터 · 랭킹 ══════════════════════ */
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// 중계 모드 · 점수판/보드 레이아웃과 같은 화면 크기 계산 (데스크톱: 오른쪽 380px 패널 / 모바일: 아래 46vh 패널)
function getViewSize() {
  const w = window.innerWidth, h = window.innerHeight;
  if (state.broadcast) {
    if (w >= 760) return { w: Math.max(280, w - 380), h };
    const ph = Math.round(h * 0.46);
    return { w, h: Math.max(180, h - ph) };
  }
  return { w, h };
}

/* ───────── 아바타 실시간 3D 미리보기 (별도 렌더러 · 모달 열렸을 때만 렌더) ───────── */
const avatarPreview = (() => {
  const cv = $('avatarPreview');
  let ok = false;
  let rend = null, pscene = null, pcam = null, rig = null;
  try {
    rend = new THREE.WebGLRenderer({ canvas: cv, antialias: !IS_SOFT_GL, alpha: true, powerPreference: 'low-power' });
    rend.outputColorSpace = THREE.SRGBColorSpace;
    rend.setClearColor(0x000000, 0);
    pscene = new THREE.Scene();
    pcam = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
    pcam.position.set(0, 1.5, 4.9);
    pcam.lookAt(0, 1.18, 0);
    pscene.add(new THREE.HemisphereLight(0xffffff, 0xffe6c0, 1.45));
    const d = new THREE.DirectionalLight(0xffffff, 1.35);
    d.position.set(2.5, 4.5, 3.5);
    pscene.add(d);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.12, 36), new THREE.MeshStandardMaterial({ color: 0xffe6a8, roughness: 0.6 }));
    disc.position.y = 0.04;
    pscene.add(disc);
    rig = createAvatarRig();
    applyAvatarLook(rig, avatarCfg);
    pscene.add(rig.group);
    ok = true;
  } catch (e) { ok = false; }
  return {
    ok,
    apply(cfg) { if (ok) applyAvatarLook(rig, cfg); },
    resize() {
      if (!ok) return;
      const r = cv.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      rend.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      rend.setSize(Math.round(r.width), Math.round(r.height), false);
      pcam.aspect = r.width / r.height;
      pcam.updateProjectionMatrix();
    },
    frame() {
      if (!ok) return;
      const t = performance.now();
      rig.group.rotation.y += 0.012;
      rig.group.position.y = Math.abs(Math.sin(t / 520)) * 0.045;
      rig.armR.rotation.set(-0.15, 0, 2.15 + Math.sin(t / 210) * 0.32);
      rend.render(pscene, pcam);
    },
  };
})();

function saveAvatarCfg() {
  try { localStorage.setItem(AVATAR_KEY, JSON.stringify(avatarCfg)); } catch (e) {}
}

function buildAvatarUi() {
  for (const part of ['hood', 'hair', 'hat', 'pack']) {
    const host = $('av' + capitalize(part));
    if (!host) continue;
    host.innerHTML = '';
    for (const opt of AVATAR_OPTS[part]) {
      const b = mk('button');
      b.type = 'button';
      b.dataset.part = part;
      b.dataset.id = opt.id;
      if (part === 'hood' || part === 'pack') {
        b.className = 'avColor';
        b.style.background = opt.color;
      } else {
        b.className = 'avChip';
        if (opt.color) { const dot = mk('span'); dot.className = 'dot'; dot.style.background = opt.color; b.appendChild(dot); }
        if (opt.icon) { const ic = mk('span'); ic.textContent = opt.icon; b.appendChild(ic); }
        const lb = mk('span'); lb.dataset.i18n = `av${capitalize(part)}_${opt.id}`; lb.textContent = ''; b.appendChild(lb);
      }
      b.addEventListener('click', () => setAvatarPart(part, opt.id));
      host.appendChild(b);
    }
  }
  syncAvatarUi();
}

function syncAvatarUi() {
  const L = I18N[state.lang];
  const hint = el.avatarPreviewHint;
  if (hint) hint.textContent = avatarPreview.ok ? L.avatarPreviewHint : L.avatarPreviewUnsupported;
  if (!el.avatarPreview) return;
  el.avatarPreview.style.visibility = avatarPreview.ok ? 'visible' : 'hidden';
  document.querySelectorAll('#avatarOptions [data-part]').forEach((b) => {
    const part = b.dataset.part, id = b.dataset.id;
    b.classList.toggle('selected', avatarCfg[part] === id);
    const label = L[`av${capitalize(part)}_${id}`] || id;
    b.setAttribute('aria-label', label);
    b.title = label;
    const lbl = b.querySelector('[data-i18n]');
    if (lbl) lbl.textContent = L[lbl.dataset.i18n] || label;
  });
}

function setAvatarPart(part, id) {
  if (!AVATAR_OPTS[part]) return;
  avatarCfg[part] = avOpt(AVATAR_OPTS[part], id).id;
  applyAvatarLook(avatar, avatarCfg);
  avatarPreview.apply(avatarCfg);
  saveAvatarCfg();
  syncAvatarUi();
  Sfx.click();
}

/* ───────── UI 모달 (아바타 · 랭킹) ───────── */
function openUiModal(kind) {
  if (state.uiModal) return;
  state.uiModal = kind;
  document.documentElement.classList.add('modal-open');
  keys = {}; resetJoy();
  if (kind === 'avatar') {
    el.avatarOverlay.classList.remove('hidden');
    syncAvatarUi();
    avatarPreview.apply(avatarCfg);
    avatarPreview.resize();
  } else if (kind === 'ranking') {
    renderRanking();
    el.rankingOverlay.classList.remove('hidden');
  }
  Sfx.click();
}
function closeUiModal() {
  if (!state.uiModal) return;
  const kind = state.uiModal;
  state.uiModal = null;
  document.documentElement.classList.remove('modal-open');
  if (kind === 'avatar') {
    el.avatarOverlay.classList.add('hidden');
    saveAvatarCfg();
    toast(I18N[state.lang].avatarSaved);
  } else if (kind === 'ranking') {
    el.rankingOverlay.classList.add('hidden');
  }
  Sfx.click();
  updateBroadcast();
}

/* ───────── v2: 가상 방탈랭킹 (localStorage 전용 · 본 DB 미연동) ───────── */
const RANKING_KEY = 'escape3d_records_v1';
const RANK_SAMPLE = [
  { name: '김하늘', flag: '🇰🇷', emoji: '🦊', time: 72.4, accuracy: 100 },
  { name: 'Minji', flag: '🇰🇷', emoji: '🐰', time: 88.75, accuracy: 91 },
  { name: 'Jun', flag: '🇰🇷', emoji: '🐼', time: 105.1, accuracy: 86 },
  { name: 'Sara', flag: '🇺🇸', emoji: '🐻', time: 123.55, accuracy: 80 },
  { name: '박도윤', flag: '🇰🇷', emoji: '🐯', time: 142.05, accuracy: 75 },
];
function loadEscapeRecords() {
  try {
    const arr = JSON.parse(localStorage.getItem(RANKING_KEY) || '[]');
    if (Array.isArray(arr)) return arr.filter((r) => r && typeof r.time === 'number' && isFinite(r.time) && r.time > 0).slice(-30);
  } catch (e) {}
  return [];
}
function saveEscapeRecord() {
  const attempts = state.correct + state.wrong;
  const rec = {
    time: +state.elapsed.toFixed(2),
    accuracy: attempts ? Math.round((state.correct / attempts) * 100) : 100,
    correct: state.correct, wrong: state.wrong, at: Date.now(),
  };
  const arr = loadEscapeRecords();
  arr.push(rec);
  try { localStorage.setItem(RANKING_KEY, JSON.stringify(arr.slice(-30))); } catch (e) {}
}
function renderRanking() {
  if (!el.rankRows) return;
  const L = I18N[state.lang];
  const mine = loadEscapeRecords().map((r) => ({ name: L.rankMe, tag: L.rankMeTag, emoji: '🎮', time: r.time, accuracy: r.accuracy, me: true }));
  const all = [...RANK_SAMPLE.map((r) => ({ ...r, me: false })), ...mine];
  all.sort((a, b) => a.time - b.time || b.accuracy - a.accuracy);
  el.rankRows.innerHTML = '';
  if (!mine.length) {
    const nr = mk('div'); nr.id = 'rankNoRecord'; nr.textContent = L.rankNoRecord;
    el.rankRows.appendChild(nr);
  }
  const medals = ['🥇', '🥈', '🥉'];
  all.forEach((r, i) => {
    const row = mk('div');
    row.className = 'rankRow' + (r.me ? ' me' : '');
    if (r.me) row.dataset.me = '1';
    const rk = mk('span'); rk.className = 'rk'; rk.textContent = medals[i] || String(i + 1);
    const pl = mk('span'); pl.className = 'pl';
    const em = mk('span'); em.className = 'em'; em.textContent = r.emoji; pl.appendChild(em);
    const nm = mk('span'); nm.className = 'nm'; nm.textContent = r.name; pl.appendChild(nm);
    if (r.me) { const tg = mk('span'); tg.className = 'meTag'; tg.textContent = r.tag; pl.appendChild(tg); }
    const tm = mk('span'); tm.className = 'tm'; tm.textContent = fmtTime(r.time);
    const ac = mk('span'); ac.className = 'ac'; ac.textContent = `${Math.round(r.accuracy)}%`;
    row.append(rk, pl, tm, ac);
    el.rankRows.appendChild(row);
  });
  if (mine.length) {
    const best = mine.reduce((a, b) => (b.time < a.time ? b : a));
    const idx = all.indexOf(best) + 1;
    const place = medals[idx - 1] || (state.lang === 'en' ? '#' + idx : idx + '위');
    el.rankMyBest.textContent = `${L.rankMyBest}: ${fmtTime(best.time)} · ${place} / ${all.length}${state.lang === 'en' ? '' : '명'}`;
  } else {
    el.rankMyBest.textContent = '';
  }
}

/* ───────── v2: 중계 모드 · 드론 카메라 · 캐스터 ───────── */
const bc = {
  liveKind: '', liveText: '', captionKey: '', captionVars: {},
  bannerTimer: null, cardTimer: null, lastLive: 0,
};
const bcCam = { yaw: 0.9, pitch: 0.8, dist: 13.5, cur: new THREE.Vector3(), target: new THREE.Vector3(), init: false };

function updateBroadcastCamera(dt) {
  bcCam.yaw += dt * 0.14; // 드론이 천천히 원을 그리며 돈다
  if (!bcCam.init) {
    bcCam.init = true;
    bcCam.target.set(player.x, 1.0, player.z);
    bcCam.cur.copy(camera.position);
  }
  const kT = 1 - Math.exp(-6 * dt);
  bcCam.target.x = lerp(bcCam.target.x, player.x, kT);
  bcCam.target.y = lerp(bcCam.target.y, 1.0 + player.y * 0.5, kT);
  bcCam.target.z = lerp(bcCam.target.z, player.z, kT);
  const cp = Math.cos(bcCam.pitch), sp = Math.sin(bcCam.pitch);
  const tx = bcCam.target.x + Math.sin(bcCam.yaw) * cp * bcCam.dist;
  const ty = bcCam.target.y + sp * bcCam.dist;
  const tz = bcCam.target.z + Math.cos(bcCam.yaw) * cp * bcCam.dist;
  const kP = 1 - Math.exp(-4.5 * dt);
  bcCam.cur.x = lerp(bcCam.cur.x, tx, kP);
  bcCam.cur.y = lerp(bcCam.cur.y, ty, kP);
  bcCam.cur.z = lerp(bcCam.cur.z, tz, kP);
  camera.position.copy(bcCam.cur);
  camera.lookAt(bcCam.target.x, bcCam.target.y, bcCam.target.z);
}

function setBroadcast(on) {
  on = !!on;
  if (state.broadcast === on) return;
  state.broadcast = on;
  document.documentElement.classList.toggle('broadcast', on);
  el.btnBroadcast.classList.toggle('active', on);
  el.broadcastPanel.classList.toggle('hidden', !on);
  el.bcStageOverlay.classList.toggle('hidden', !on);
  if (on) {
    bcCam.init = false;
    bcCam.yaw = cam.yaw - Math.PI * 0.5;
    keys = {}; resetJoy();
    el.bcBanner.className = 'notranslate';
    el.bcCard.className = 'notranslate';
  } else {
    stopCasterVoice();
    clearTimeout(bc.bannerTimer); clearTimeout(bc.cardTimer);
    el.bcBanner.className = 'notranslate';
    el.bcCard.className = 'notranslate';
    bcCam.init = false;
  }
  Sfx.click();
  onResize();
  updateBroadcast();
  updateBroadcastLive(performance.now(), true);
}

function getFocusDoor() {
  if (quiz.active && quiz.door) return quiz.door;
  if (state.nearDoor) return state.nearDoor;
  return doors.find((d) => !d.open) || null;
}

function updateBroadcast() {
  if (!state.broadcast || !el.broadcastPanel) return;
  const L = I18N[state.lang];
  el.bcDoors.textContent = `${state.solved}/10`;
  el.bcCorrect.textContent = String(state.correct);
  el.bcWrong.textContent = String(state.wrong);
  el.bcBarFill.style.width = `${state.solved * 10}%`;
  // 문제 카드 (선택된 문 — 진행 중인 퀴즈 > 가까운 문 > 다음 문)
  const focus = getFocusDoor();
  const q = focus ? QUESTIONS[focus.num - 1] : null;
  const v = q ? q[state.lang] : null;
  const grid = $('bcDoorsGrid');
  if (grid) {
    for (let i = 0; i < grid.children.length; i++) {
      const it = grid.children[i];
      it.classList.toggle('done', !!(doors[i] && doors[i].open));
      it.classList.toggle('now', !!(focus && focus.num === i + 1 && !doors[i].open));
    }
  }
  if (focus && q && v) {
    el.bcDoorBadge.textContent = tf(focus.isBoss ? L.quizBossBadge : L.quizDoorBadge, { n: focus.num });
    el.bcDoorBadge.classList.toggle('boss', !!focus.isBoss);
    el.bcTypeBadge.textContent = L['type' + q.type.charAt(0).toUpperCase() + q.type.slice(1)] || '';
    el.bcPrompt.innerHTML = '';
    const p = mk('div'); p.textContent = v.prompt; el.bcPrompt.appendChild(p);
    if (q.type === 'order' && v.sub) { const s = mk('div'); s.className = 'bcSub'; s.textContent = v.sub; el.bcPrompt.appendChild(s); }
  } else {
    el.bcDoorBadge.textContent = '—';
    el.bcDoorBadge.classList.remove('boss');
    el.bcTypeBadge.textContent = '';
    el.bcPrompt.textContent = state.escaped ? L.bcStatusSuccess : (state.started ? L.bcStatusIdle : L.bcWaitingStart);
  }
  // 상태 배지
  let stText = '', stCls = '';
  if (!state.started) stText = L.bcWaitingStart;
  else if (state.escaped) { stText = L.bcStatusSuccess; stCls = 'success'; }
  else if (quiz.active) {
    if (quiz.busy && quiz.final) { stText = L.bcStatusCorrect; stCls = 'correct'; }
    else if (quiz.busy) { stText = L.bcStatusWrong; stCls = 'wrong'; }
    else stText = tf(L.bcStatusChallenge, { n: quiz.door ? quiz.door.num : '' });
  } else if (state.nearDoor) stText = tf(L.bcStatusNear, { n: state.nearDoor.num });
  else if (focus) stText = tf(L.bcStatusNext, { n: focus.num });
  else stText = L.bcStatusIdle;
  el.bcStatus.textContent = stText;
  el.bcStatus.className = 'notranslate' + (stCls ? ' ' + stCls : '');
  // 실시간 입력 줄
  let inText = '', inCls = 'empty', typing = false;
  if (quiz.active && quiz.q) {
    const t = quiz.q.type;
    if (t === 'blank') {
      inText = `${L.bcAnswerInput}: ${bc.liveText || L.bcNoInput}`;
      if (bc.liveText) { inCls = ''; typing = true; }
    } else if (t === 'order') {
      inText = `${L.bcStatusOrder}: ${bc.liveText || L.bcNoInput}`;
      if (bc.liveText) inCls = '';
    } else if (t === 'choice' || t === 'picture') {
      inText = bc.liveText ? `👉 ${bc.liveText}` : L.bcStatusChoice;
      if (bc.liveText) inCls = '';
    } else if (t === 'speak') {
      inText = bc.liveText ? `🎤 ${bc.liveText}` : L.bcStatusSpeak;
      if (bc.liveText) inCls = '';
    }
  } else if (state.escaped) {
    inText = `🎉 ${fmtTime(state.elapsed)}`; inCls = '';
  } else if (state.nearDoor) {
    inText = `${tf(L.promptOpen, { n: state.nearDoor.num })} · E / 🔓`;
  } else {
    inText = L.bcNoInput;
  }
  el.bcInput.textContent = inText;
  el.bcInput.className = 'notranslate' + (inCls ? ' ' + inCls : '') + (typing ? ' typing' : '');
  // 캡션
  el.bcCaption.textContent = bc.captionKey ? casterLine(bc.captionKey, bc.captionVars) : '';
}

function updateBroadcastLive(now, force) {
  if (!state.broadcast) return;
  if (!force && now - bc.lastLive < 80) return;
  bc.lastLive = now;
  el.bcTimer.textContent = `${pad2(Math.floor(state.elapsed / 60))}:${pad2(Math.floor(state.elapsed % 60))}`;
  const dx = exitPos.x - player.x, dz = exitPos.z - player.z;
  const dist = Math.hypot(dx, dz);
  el.bcExitDist.textContent = `${Math.max(1, Math.round((dist / CELL) * 2))}m`;
  const fx = -Math.sin(bcCam.yaw), fz = -Math.cos(bcCam.yaw);
  const rx = -fz, rz = fx;
  const up = dx * fx + dz * fz, right = dx * rx + dz * rz;
  const ang = (Math.atan2(right, up) * 180) / Math.PI;
  el.bcExitArrow.style.transform = `rotate(${ang.toFixed(0)}deg)`;
  updateBroadcast();
  // 중계 패널 실시간 미니맵 (데스크톱)
  if (el.bcMinimap && el.bcMapWrap && el.bcMapWrap.offsetParent !== null) {
    try { drawMinimap(el.bcMinimap, false); } catch (e) {}
  }
}

function broadcastBanner(kind, text) {
  if (!el.bcBanner) return;
  el.bcBanner.textContent = text || '';
  el.bcBanner.className = `notranslate show ${kind}`;
  clearTimeout(bc.bannerTimer);
  bc.bannerTimer = setTimeout(() => { el.bcBanner.className = 'notranslate'; bc.bannerTimer = null; }, 1900);
  updateBroadcast();
}
function pulseBcCard(kind) {
  if (!el.bcCard) return;
  el.bcCard.className = `notranslate pulse${kind === 'correct' ? 'Correct' : 'Wrong'}`;
  clearTimeout(bc.cardTimer);
  bc.cardTimer = setTimeout(() => { el.bcCard.className = 'notranslate'; bc.cardTimer = null; }, 950);
}

/* ───────── AI 캐스터 해설 (younggo-voice-api /api/tts 우선 → 실패 시 Web Speech 폴백) ───────── */
const TTS_ENDPOINT = 'https://younggo-voice-api.vercel.app/api/tts';
const casterAudio = { token: 0, audio: null, url: '', source: '' };
function casterLine(key, vars = {}) {
  const tbl = CASTER[state.lang] || CASTER.ko;
  return tf(tbl[key] != null ? tbl[key] : key, vars || {});
}
function setCaption(key, vars = {}) {
  bc.captionKey = key; bc.captionVars = vars || {};
  if (el.bcCaption) el.bcCaption.textContent = key ? casterLine(key, vars) : '';
}
function casterSay(key, vars = {}) {
  setCaption(key, vars);
  if (!state.caster || !state.broadcast) return;
  playCasterVoice(casterLine(key, vars), state.lang);
}
function setCasterSpeaking(on) {
  if (el.btnCaster) el.btnCaster.classList.toggle('speaking', !!on);
}
function stopCasterVoice() {
  casterAudio.token += 1;
  try {
    if (casterAudio.audio) {
      casterAudio.audio.onended = null; casterAudio.audio.onerror = null;
      casterAudio.audio.pause();
    }
  } catch (e) {}
  casterAudio.audio = null;
  if (casterAudio.url) { try { URL.revokeObjectURL(casterAudio.url); } catch (e) {} casterAudio.url = ''; }
  try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
  setCasterSpeaking(false);
}
function webSpeechSay(text, lang) {
  try {
    if (!('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'en' ? 'en-US' : 'ko-KR';
    u.rate = 1.02; u.pitch = 1.0;
    u.onstart = () => setCasterSpeaking(true);
    u.onend = () => setCasterSpeaking(false);
    u.onerror = () => setCasterSpeaking(false);
    synth.speak(u);
  } catch (e) {}
}
async function playCasterVoice(text, lang) {
  stopCasterVoice();
  const my = casterAudio.token;
  setCasterSpeaking(true);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const u = new URL(TTS_ENDPOINT);
    u.searchParams.set('text', text);
    u.searchParams.set('voice', lang === 'en' ? 'en-US-GuyNeural' : 'ko-KR-InJoonNeural');
    u.searchParams.set('rate', '+0%');
    const res = await fetch(u.toString(), { signal: ctrl.signal, mode: 'cors' });
    if (!res.ok) throw new Error('tts ' + res.status);
    const buf = await res.arrayBuffer();
    if (my !== casterAudio.token) return;
    if (!buf || buf.byteLength < 256) throw new Error('tts empty');
    const url = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
    const audio = new Audio(url);
    casterAudio.audio = audio; casterAudio.url = url; casterAudio.source = 'api';
    audio.onended = () => { if (my === casterAudio.token) setCasterSpeaking(false); };
    audio.onerror = () => {
      if (my !== casterAudio.token) return;
      setCasterSpeaking(false);
      casterAudio.source = 'webspeech';
      webSpeechSay(text, lang);
    };
    await audio.play();
  } catch (e) {
    if (my !== casterAudio.token) return;
    casterAudio.source = 'webspeech';
    webSpeechSay(text, lang);
  } finally {
    clearTimeout(timer);
  }
}
function updateCasterUi() {
  if (!el.casterLabel) return;
  const L = I18N[state.lang];
  el.casterLabel.textContent = state.caster ? L.casterOn : L.casterOff;
  el.btnCaster.classList.toggle('on', state.caster);
  el.btnCaster.dataset.on = state.caster ? '1' : '0';
}

/* ───────── 크게 보기 (Fullscreen API → 미지원/거부 시 CSS 100vw×100vh 폴백) ───────── */
function isFullscreenNow() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement || document.documentElement.classList.contains('bc-faux-full'));
}
function updateFullscreenUi() {
  if (!el.fsLabel) return;
  const on = isFullscreenNow();
  const L = I18N[state.lang];
  el.fsLabel.textContent = on ? L.fullscreenExit : L.fullscreen;
  el.btnFullscreen.classList.toggle('on', on);
  el.btnFullscreen.dataset.on = on ? '1' : '0';
}
async function toggleFullscreen() {
  const html = document.documentElement;
  if (isFullscreenNow()) {
    if (document.fullscreenElement && document.exitFullscreen) { try { await document.exitFullscreen(); } catch (e) {} }
    else if (document.webkitFullscreenElement && document.webkitExitFullscreen) { try { document.webkitExitFullscreen(); } catch (e) {} }
    html.classList.remove('bc-faux-full');
  } else {
    let ok = false;
    const req = html.requestFullscreen || html.webkitRequestFullscreen;
    if (req) {
      try { await req.call(html); ok = !!(document.fullscreenElement || document.webkitFullscreenElement); } catch (e) { ok = false; }
    }
    if (!ok) html.classList.add('bc-faux-full');
  }
  updateFullscreenUi();
  onResize();
}
document.addEventListener('fullscreenchange', () => { updateFullscreenUi(); onResize(); });
document.addEventListener('webkitfullscreenchange', () => { updateFullscreenUi(); onResize(); });

/* ───────── v2: 이벤트 연결 ───────── */
buildAvatarUi();
(function buildBcDoorGrid() {
  const grid = $('bcDoorsGrid');
  if (!grid) return;
  grid.innerHTML = '';
  for (let i = 0; i < 10; i++) {
    const d = mk('i');
    d.textContent = String(i + 1);
    if (i === 9) d.classList.add('boss');
    grid.appendChild(d);
  }
})();
el.btnAvatar.addEventListener('click', () => { if (quiz.active || state.mapOpen) return; openUiModal('avatar'); });
el.btnRanking.addEventListener('click', () => { if (quiz.active || state.mapOpen) return; openUiModal('ranking'); });
el.btnBroadcast.addEventListener('click', () => { if (quiz.active || state.mapOpen) return; setBroadcast(!state.broadcast); });
el.avatarClose.addEventListener('click', closeUiModal);
el.avatarDone.addEventListener('click', closeUiModal);
el.avatarOverlay.addEventListener('click', (e) => { if (e.target === el.avatarOverlay) closeUiModal(); });
el.avatarReset.addEventListener('click', () => {
  avatarCfg = { ...AVATAR_DEFAULTS };
  applyAvatarLook(avatar, avatarCfg);
  avatarPreview.apply(avatarCfg);
  saveAvatarCfg();
  syncAvatarUi();
  Sfx.click();
});
el.rankingClose.addEventListener('click', closeUiModal);
el.rankingDone.addEventListener('click', closeUiModal);
el.rankingOverlay.addEventListener('click', (e) => { if (e.target === el.rankingOverlay) closeUiModal(); });
el.btnCaster.addEventListener('click', () => {
  state.caster = !state.caster;
  updateCasterUi();
  if (state.caster) casterSay('casterOn');
  else stopCasterVoice();
  updateBroadcast();
  Sfx.click();
});
el.btnFullscreen.addEventListener('click', () => { Sfx.click(); toggleFullscreen(); });

/* ────────────────────────── 프레임 업데이트 ────────────────────────── */
let clock = 0;
let lastMapDraw = 0;
let lastPromptKey = '';

function updateInput(dt) {
  const blocked = !state.running || state.escaped || quiz.active || state.mapOpen || state.uiModal;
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
  const vs = getViewSize();
  applyPixelRatio();
  renderer.setSize(vs.w, vs.h, false);
  camera.aspect = vs.w / vs.h;
  camera.fov = vs.w / vs.h < 0.75 ? 66 : 57;
  camera.updateProjectionMatrix();
  confetti.resize();
  if (state.mapOpen) sizeBigMap();
  if (state.uiModal === 'avatar') avatarPreview.resize();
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
  if (state.broadcast) updateBroadcastCamera(dt); else updateCamera(dt);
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
  updateBroadcastLive(now);
  if (state.uiModal === 'avatar') avatarPreview.frame(dt);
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
  version: '2.0',
  // v2 검증용 읽기 전용 정보
  getAvatarCfg: () => ({ ...avatarCfg }),
  getBroadcastState: () => ({
    on: state.broadcast,
    caster: state.caster,
    fullscreen: isFullscreenNow(),
    fauxFull: document.documentElement.classList.contains('bc-faux-full'),
    panelVisible: !el.broadcastPanel.classList.contains('hidden'),
    casterSource: casterAudio.source,
    caption: el.bcCaption ? el.bcCaption.textContent : '',
    status: el.bcStatus ? el.bcStatus.textContent : '',
    input: el.bcInput ? el.bcInput.textContent : '',
    view: getViewSize(),
  }),
  getRankingRecords: () => loadEscapeRecords(),
  getCanvasRect: () => { const r = canvas.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; },
  getPosterScreens: () => posterHitMeshes.map((m) => {
    const v = new THREE.Vector3();
    m.getWorldPosition(v);
    v.project(camera);
    return { id: m.userData.posterId, x: (v.x * 0.5 + 0.5) * getViewSize().w, y: (-v.y * 0.5 + 0.5) * getViewSize().h, visible: v.z < 1 };
  }),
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
    broadcast: state.broadcast, caster: state.caster, uiModal: state.uiModal,
  }),
};
window.__escape3dReady = true;

requestAnimationFrame(loop);
