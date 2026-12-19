// KOREA 3D — high-detail Seoul(Gwanghwamun) & Dokdo sample · app bootstrap, input, camera, UI
import * as THREE from "../vendor/three.module.min.js";
import { loadPhotos } from "./textures.js";
import { buildSeoulWorld } from "./scenes/seoul.js";
import { buildDokdoWorld } from "./scenes/dokdo.js";

const $ = (id) => document.getElementById(id);
const raf = () => new Promise((r) => requestAnimationFrame(() => r()));

/* ------------------------------------------------------------------ i18n */
const I18N = {
  ko: {
    brandSub: "고퀄리티 3D 샘플",
    sceneSeoul: "서울 광화문",
    sceneDokdo: "독도",
    placeSeoul: "서울 · 광화문 광장",
    placeDokdo: "독도 · 동도 선착장",
    hintDesktop: "WASD / 방향키로 이동 · 드래그로 시점 회전 · Space 점프 · E 손 흔들기",
    hintTouch: "왼쪽 조이스틱으로 이동 · 화면을 드래그해 시점 회전",
    jump: "점프",
    wave: "손 흔들기",
    credits: "사진 출처",
    creditsTitle: "사진 출처 · 라이선스",
    creditsNote: "모든 사진은 Wikimedia Commons에서 확인한 자유 라이선스(CC0 · 퍼블릭 도메인 · CC BY-SA) 자료이며, 3D 모델·텍스처·아바타는 이 페이지에서 직접 제작했습니다.",
    loadingTitle: "고퀄리티 3D를 준비하고 있어요…",
    langBtn: "EN",
  },
  en: {
    brandSub: "High-detail 3D sample",
    sceneSeoul: "Seoul Gwanghwamun",
    sceneDokdo: "Dokdo",
    placeSeoul: "Seoul · Gwanghwamun Square",
    placeDokdo: "Dokdo · Dongdo Pier",
    hintDesktop: "WASD / Arrows to move · Drag to look · Space to jump · E to wave",
    hintTouch: "Joystick to move · Drag the screen to look around",
    jump: "Jump",
    wave: "Wave",
    credits: "Photo credits",
    creditsTitle: "Photo credits · Licenses",
    creditsNote: "All photos are freely licensed Wikimedia Commons works (CC0 · Public Domain · CC BY-SA); the 3D models, textures and avatar were built for this page.",
    loadingTitle: "Preparing the high-detail 3D…",
    langBtn: "한국어",
  },
};

const params = new URLSearchParams(location.search);
let lang = params.get("lang") === "en" ? "en" : "ko";
const isTouch = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
if (isTouch) document.body.classList.add("touch");

const loadingEl = $("loading"), loadBar = $("loadBar"), fadeEl = $("fade");
window.__HD_PROGRESS__ = (p) => { loadBar.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + "%"; };

/* ------------------------------------------------------------------ renderer / camera */
const canvas = $("stage");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // sun & shadow casters are static: render the shadow map once per scene
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1600);

// portrait phones get a slightly wider lens and pull the camera back so the landmarks still fit
const view = { scale: 1 };
function fitCamera() {
  const a = window.innerWidth / window.innerHeight;
  camera.aspect = a;
  camera.fov = a < 0.8 ? 62 : 50;
  view.scale = a < 0.8 ? 1.5 : (a < 1.15 ? 1.2 : 1);
  camera.updateProjectionMatrix();
}
fitCamera();
window.addEventListener("resize", () => {
  fitCamera();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ------------------------------------------------------------------ app state */
const app = {
  worlds: {},
  world: null,
  camTarget: new THREE.Vector3(),
  yaw: 0, pitch: 0.19, dist: 9.5,          // target orbit values
  camYaw: 0, camPitch: 0.19, camDist: 9.5, // smoothed orbit values
};
const player = { x: 0, z: 0, y: 0, vy: 0, facing: Math.PI, grounded: true, speed: 0, jumpQueued: false };
const keys = Object.create(null);
const joy = { active: false, id: null, x: 0, y: 0 };

const shortAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function resetPlayer() {
  const w = app.world;
  player.x = w.spawn.x; player.z = w.spawn.z;
  player.y = w.groundY(player.x, player.z);
  player.facing = w.spawn.yaw;
  player.vy = 0; player.speed = 0; player.grounded = true; player.jumpQueued = false;
  app.yaw = app.camYaw = w.orbit.yaw;
  app.pitch = app.camPitch = w.orbit.pitch;
  app.dist = app.camDist = w.orbit.dist;
  app.camTarget.set(player.x, player.y + 1.45, player.z);
  if (w.avatar) {
    w.avatar.group.position.set(player.x, player.y, player.z);
    w.avatar.group.rotation.y = player.facing;
  }
}

/* ------------------------------------------------------------------ UI */
const sceneButtons = { seoul: $("btnSeoul"), dokdo: $("btnDokdo") };
const placeName = $("placeName"), hintText = $("hintText"), langBtn = $("langBtn");

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const v = I18N[lang][el.dataset.i18n];
    if (v != null) el.textContent = v;
  });
  langBtn.textContent = I18N[lang].langBtn;
  hintText.textContent = isTouch ? I18N[lang].hintTouch : I18N[lang].hintDesktop;
  updatePlaceLabel();
}
function updatePlaceLabel() {
  if (!app.world) return;
  placeName.textContent = app.world.name === "seoul" ? I18N[lang].placeSeoul : I18N[lang].placeDokdo;
}
langBtn.addEventListener("click", () => { lang = lang === "ko" ? "en" : "ko"; applyLang(); });

$("creditsBtn").addEventListener("click", () => { $("creditsPanel").hidden = false; });
$("creditsClose").addEventListener("click", () => { $("creditsPanel").hidden = true; });
$("creditsPanel").addEventListener("click", (e) => { if (e.target.id === "creditsPanel") $("creditsPanel").hidden = true; });

/* ------------------------------------------------------------------ scene switching */
let switching = false;
function switchScene(name, instant = false) {
  if (switching || !app.worlds[name]) return;
  if (app.world && app.world.name === name) return;
  switching = true;
  fadeEl.classList.add("on");
  const swap = () => {
    app.world = app.worlds[name];
    resetPlayer();
    for (const k of Object.keys(sceneButtons)) {
      sceneButtons[k].classList.toggle("active", k === name);
      sceneButtons[k].setAttribute("aria-selected", k === name ? "true" : "false");
    }
    updatePlaceLabel();
    $("hint").classList.remove("dim");
    renderer.shadowMap.needsUpdate = true;
    fadeEl.classList.remove("on");
    setTimeout(() => { switching = false; }, instant ? 0 : 260);
  };
  if (instant) swap(); else setTimeout(swap, 240);
}
sceneButtons.seoul.addEventListener("click", () => switchScene("seoul"));
sceneButtons.dokdo.addEventListener("click", () => switchScene("dokdo"));

/* ------------------------------------------------------------------ input: keyboard */
window.addEventListener("keydown", (e) => {
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === "Space") player.jumpQueued = true;
  if (e.code === "KeyE") app.world && app.world.avatar.triggerWave();
});
window.addEventListener("keyup", (e) => { keys[e.code] = false; });
window.addEventListener("blur", () => { for (const k of Object.keys(keys)) keys[k] = false; });

/* ------------------------------------------------------------------ input: drag to look */
let dragId = null, lastX = 0, lastY = 0;
canvas.addEventListener("pointerdown", (e) => {
  if (dragId !== null) return;
  dragId = e.pointerId; lastX = e.clientX; lastY = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
});
canvas.addEventListener("pointermove", (e) => {
  if (e.pointerId !== dragId) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  lastX = e.clientX; lastY = e.clientY;
  app.yaw -= dx * 0.0052;
  app.pitch = Math.max(-0.22, Math.min(1.18, app.pitch + dy * 0.0042));
});
const endDrag = (e) => { if (e.pointerId === dragId) dragId = null; };
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  app.dist = Math.max(4.6, Math.min(17, app.dist + e.deltaY * 0.012));
}, { passive: false });

/* ------------------------------------------------------------------ input: touch joystick + buttons */
const joyEl = $("joy"), knob = $("joyKnob");
const JOY_R = 40;
function setKnob(x, y) { knob.style.transform = `translate(${x * JOY_R}px, ${y * JOY_R}px)`; }
joyEl.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  joy.active = true; joy.id = e.pointerId;
  try { joyEl.setPointerCapture(e.pointerId); } catch (_) {}
  moveJoy(e);
});
function moveJoy(e) {
  if (!joy.active || e.pointerId !== joy.id) return;
  const r = joyEl.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = (e.clientX - cx) / (r.width * 0.36), dy = (e.clientY - cy) / (r.height * 0.36);
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  joy.x = dx; joy.y = dy;
  setKnob(dx, dy);
}
joyEl.addEventListener("pointermove", moveJoy);
const endJoy = (e) => {
  if (e.pointerId !== joy.id) return;
  joy.active = false; joy.id = null; joy.x = 0; joy.y = 0; setKnob(0, 0);
};
joyEl.addEventListener("pointerup", endJoy);
joyEl.addEventListener("pointercancel", endJoy);

$("btnJump").addEventListener("pointerdown", (e) => { e.preventDefault(); player.jumpQueued = true; });
$("btnWave").addEventListener("pointerdown", (e) => { e.preventDefault(); app.world && app.world.avatar.triggerWave(); });

/* ------------------------------------------------------------------ simulation */
const RUN_SPEED = 4.9, GRAVITY = 21.5, JUMP_V = 7.6;

function stepPlayer(dt) {
  const w = app.world;
  const fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + (-joy.y);
  const strafe = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x;
  const Fx = -Math.sin(app.camYaw), Fz = -Math.cos(app.camYaw);
  const Rx = Math.cos(app.camYaw), Rz = -Math.sin(app.camYaw);
  let mx = Fx * fwd + Rx * strafe, mz = Fz * fwd + Rz * strafe;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const want = Math.min(1, len);
  const targetSpeed = want * RUN_SPEED;
  player.speed += (targetSpeed - player.speed) * (1 - Math.exp(-dt * 11));

  if (want > 0.04) {
    const step = player.speed * dt;
    const nx = player.x + mx * step, nz = player.z + mz * step;
    if (w.canStand(nx, nz)) { player.x = nx; player.z = nz; }
    else if (w.canStand(nx, player.z)) { player.x = nx; }
    else if (w.canStand(player.x, nz)) { player.z = nz; }
    const targetFacing = Math.atan2(mx, mz);
    player.facing += shortAngle(targetFacing - player.facing) * (1 - Math.exp(-dt * 12));
  }

  // vertical motion
  const gy = w.groundY(player.x, player.z);
  if (player.grounded) {
    if (gy < player.y - 1.1) { player.grounded = false; player.vy = 0; }   // walked off an edge
    else {
      player.y += (gy - player.y) * Math.min(1, dt * 15);
      if (player.jumpQueued) { player.vy = JUMP_V; player.grounded = false; }
    }
  } else {
    player.vy -= GRAVITY * dt;
    player.y += player.vy * dt;
    if (player.y <= gy && player.vy <= 0) { player.y = gy; player.vy = 0; player.grounded = true; }
  }
  player.jumpQueued = false;

  // avatar
  const av = w.avatar;
  av.group.position.set(player.x, player.y, player.z);
  av.group.rotation.y = player.facing;
  av.update(dt, { speed: player.speed, grounded: player.grounded, t: clockT });
}

const tmpTarget = new THREE.Vector3();
function stepCamera(dt) {
  const k = 1 - Math.exp(-dt * 11);
  app.camYaw += shortAngle(app.yaw - app.camYaw) * k;
  app.camPitch += (app.pitch - app.camPitch) * k;
  app.camDist += (app.dist - app.camDist) * k;

  tmpTarget.set(player.x, player.y + 1.42, player.z);
  app.camTarget.lerp(tmpTarget, 1 - Math.exp(-dt * 14));

  const dist = app.camDist * view.scale;
  const cp = Math.cos(app.camPitch) * dist;
  camera.position.set(
    app.camTarget.x + Math.sin(app.camYaw) * cp,
    app.camTarget.y + Math.sin(app.camPitch) * dist + 0.18,
    app.camTarget.z + Math.cos(app.camYaw) * cp
  );
  // don't let the camera sink into the terrain
  const w = app.world;
  const gy = w.groundY(camera.position.x, camera.position.z);
  if (gy > 0.3) camera.position.y = Math.max(camera.position.y, gy + 0.9);
  camera.lookAt(app.camTarget);
}

/* ------------------------------------------------------------------ loop */
let clockT = 0, last = performance.now(), frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now; clockT += dt;
  if (!app.world) return;
  stepPlayer(dt);
  stepCamera(dt);
  app.world.update(clockT, dt, camera);
  renderer.render(app.world.scene, camera);
  frames++;
  if (frames === 4) window.__HD_READY__ = true;
}

/* ------------------------------------------------------------------ boot */
async function boot() {
  applyLang();
  let photos;
  try {
    photos = await loadPhotos("./assets/");
  } catch (err) {
    $("loading").querySelector(".load-sub").textContent = "에셋을 불러오지 못했습니다: " + err.message;
    throw err;
  }
  window.__HD_PROGRESS__(0.56); await raf();
  app.worlds.seoul = buildSeoulWorld(renderer, photos);
  window.__HD_PROGRESS__(0.8); await raf();
  app.worlds.dokdo = buildDokdoWorld(renderer, photos);
  window.__HD_PROGRESS__(0.97); await raf();

  const startScene = params.get("scene") === "dokdo" ? "dokdo" : "seoul";
  app.world = app.worlds[startScene];
  resetPlayer();
  for (const k of Object.keys(sceneButtons)) {
    sceneButtons[k].classList.toggle("active", k === startScene);
    sceneButtons[k].setAttribute("aria-selected", k === startScene ? "true" : "false");
  }
  updatePlaceLabel();
  // warm up one render, then reveal
  renderer.shadowMap.needsUpdate = true;
  app.world.update(0, 0.016, camera);
  stepCamera(0.016);
  renderer.render(app.world.scene, camera);
  window.__HD_PROGRESS__(1);
  await raf();
  last = performance.now();
  requestAnimationFrame(frame);
  setTimeout(() => loadingEl.classList.add("hidden"), 180);
  setTimeout(() => { if (app.world && app.world.name === "seoul") document.getElementById("hint").classList.add("dim"); }, 22000);

  // hooks for automated QA
  window.__HD__ = {
    switchScene,
    scenes: () => Object.keys(app.worlds),
    getState: () => ({
      scene: app.world.name, x: player.x, y: player.y, z: player.z, facing: player.facing,
      camYaw: app.camYaw, camPitch: app.camPitch, camDist: app.camDist,
      speed: player.speed, grounded: player.grounded, lang, frames,
    }),
  };
}

boot().catch((e) => { console.error("[KOREA3D] boot failed", e); });
