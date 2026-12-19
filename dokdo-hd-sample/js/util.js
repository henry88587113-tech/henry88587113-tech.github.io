// Small shared helpers for the high-detail 3D sample (no external dependencies).
import * as THREE from "../vendor/three.module.min.js";

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, y, seed = 0) {
  const h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// smooth 2D value noise (bilinear, smoothstep faded)
export function valueNoise(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

export function fbm(x, y, octaves = 4, seed = 0) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 17.3);
    norm += amp; amp *= 0.5; freq *= 2.03;
  }
  return sum / norm;
}

export function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

export function canvasTex(canvas, { repeat = [1, 1], srgb = true, aniso = 8, wrap = THREE.RepeatWrapping } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = wrap;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

export function stdMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.0, ...opts });
}

// add a mesh with optional transform; enables shadows by default
export function put(parent, geo, mat, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, cast = true, receive = true, sx = 1, sy = 1, sz = 1, name } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  m.castShadow = cast; m.receiveShadow = receive;
  if (name) m.name = name;
  parent.add(m);
  return m;
}

// Clone a geometry and give it box-projected UVs in world units (u scaled by unitU, v by unitV).
export function boxUV(geo, unitU = 1, unitV = 1) {
  const g = geo.clone();
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    let u, v;
    if (ny >= nx && ny >= nz) { u = x / unitU; v = z / unitU; }
    else if (nx >= nz) { u = z / unitU; v = y / unitV; }
    else { u = x / unitU; v = y / unitV; }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return g;
}

export const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cylGeo = (rt, rb, h, seg = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const sphGeo = (r, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);

// Build a curved hip-roof surface set (tiles mapped eave -> ridge), Korean giwa style.
// Returns a Group whose origin is at the eave-plane center (y = 0 at eave, roof rises to +H).
export function buildHipRoof({
  W = 12, D = 6, RL = 4, H = 3,
  sag = 0.35,       // how concave the slope is (0 = straight)
  lift = 0.5,       // upturned eave corners
  droop = 0.15,     // slight bow of the eave line (center lower)
  tileMat = null,
  subW = 24, subV = 10,
  hipMat = null,
  ridgeMat = null,
  thickness = 0.18,
} = {}) {
  const group = new THREE.Group();
  const materials = [];
  const positions = [], uvs = [], indices = [];
  let vIndex = 0;

  // Front / back slopes: trapezoids from full eave width W to ridge width RL
  function addSlope(sign) { // sign = +1 front(+z), -1 back(-z)
    const start = vIndex;
    for (let iv = 0; iv <= subV; iv++) {
      const v = iv / subV;                 // 0 = eave, 1 = ridge
      const halfW = lerp(W / 2, RL / 2, v);
      for (let iu = 0; iu <= subW; iu++) {
        const u = iu / subW;
        const sx = (u - 0.5) * 2;          // -1..1 across
        const x = sx * halfW;
        const z = sign * (D / 2) * (1 - v);
        // concave slope: starts shallow near eave, steeper near ridge
        let y = H * Math.pow(v, 1 + sag * 1.6);
        // corner upturn (eave corners lift up), decreases toward ridge
        const corner = Math.pow(Math.abs(sx), 4) * (1 - v) * (1 - v);
        y += lift * corner;
        // eave center droop (curved eave line): center slightly lower
        y -= droop * (1 - Math.pow(Math.abs(sx), 2)) * (1 - v) * (1 - v);
        positions.push(x, y, z);
        // UV: u across (repeat handled by texture repeat), v: 0 at eave → 1 at ridge (tiles end at eave)
        uvs.push(u, v);
      }
    }
    for (let iv = 0; iv < subV; iv++) {
      for (let iu = 0; iu < subW; iu++) {
        const a = start + iv * (subW + 1) + iu;
        const b = a + 1;
        const c = a + (subW + 1);
        const d = c + 1;
        if (sign > 0) indices.push(a, b, c, b, d, c);
        else indices.push(a, c, b, b, c, d);
      }
    }
    vIndex = positions.length / 3;
  }
  addSlope(1); addSlope(-1);

  // Hip (side) triangles: from side eave (full depth D) to ridge end point
  function addHip(sign) { // sign = +1 right(+x), -1 left(-x)
    const start = vIndex;
    for (let iv = 0; iv <= subV; iv++) {
      const v = iv / subV;
      const halfD = lerp(D / 2, 0, v);
      for (let iu = 0; iu <= subW; iu++) {
        const u = iu / subW;
        const sz = (u - 0.5) * 2;
        const z = sz * halfD;
        const x = sign * (W / 2) * (1 - v);
        let y = H * Math.pow(v, 1 + sag * 1.6);
        const corner = Math.pow(Math.abs(sz), 4) * (1 - v) * (1 - v);
        y += lift * corner;
        y -= droop * (1 - Math.pow(Math.abs(sz), 2)) * (1 - v) * (1 - v);
        positions.push(x, y, z);
        uvs.push(u * (D / W), v);
      }
    }
    for (let iv = 0; iv < subV; iv++) {
      for (let iu = 0; iu < subW; iu++) {
        const a = start + iv * (subW + 1) + iu;
        const b = a + 1;
        const c = a + (subW + 1);
        const d = c + 1;
        if (sign < 0) indices.push(a, b, c, b, d, c);
        else indices.push(a, c, b, b, c, d);
      }
    }
    vIndex = positions.length / 3;
  }
  addHip(1); addHip(-1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const tiles = new THREE.Mesh(geo, tileMat);
  tiles.castShadow = true; tiles.receiveShadow = true;
  group.add(tiles);

  // underside (soffit) – mirrored copy slightly lower with a flat dark material
  const under = tiles.clone();
  under.material = hipMat;
  under.scale.y = -1; under.position.y = -thickness;
  under.receiveShadow = false; under.castShadow = false;
  group.add(under);

  // main ridge beam (용마루)
  if (RL > 0.1 && ridgeMat) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(RL + 0.5, 0.42, 0.62), ridgeMat);
    ridge.position.set(0, H + 0.12, 0);
    ridge.castShadow = true;
    group.add(ridge);
    // white plaster line under the ridge (as on Gwanghwamun)
    const plaster = new THREE.Mesh(new THREE.BoxGeometry(RL + 0.2, 0.30, 0.70), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.9 }));
    plaster.position.set(0, H - 0.20, 0);
    plaster.castShadow = true;
    group.add(plaster);
    // ridge-end ornaments (치미)
    for (const s of [-1, 1]) {
      const orn = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 5), ridgeMat);
      orn.position.set(s * (RL / 2 + 0.15), H + 0.62, 0);
      orn.rotation.z = s * -0.28;
      orn.castShadow = true;
      group.add(orn);
    }
  }

  // hip ridges (내림마루): follow the 4 diagonal eave→ridge edges
  if (ridgeMat) {
    const hipPts = (sx, sz) => {
      const pts = [];
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const v = i / steps;
        const x = sx * lerp(W / 2, RL / 2, v);
        const z = sz * lerp(D / 2, 0, v);
        let y = H * Math.pow(v, 1 + sag * 1.6);
        y += lift * (1 - v) * (1 - v);
        y -= droop * 0 * (1 - v) * (1 - v);
        pts.push(new THREE.Vector3(x, y + 0.14, z));
      }
      return pts;
    };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      if (RL < 0.2) continue;
      const curve = new THREE.CatmullRomCurve3(hipPts(sx, sz));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.17, 6, false), ridgeMat);
      tube.castShadow = true;
      group.add(tube);
    }
  }
  group.userData.tiles = tiles;
  return group;
}

// Rectangular ring (frustum-like) skirt roof — used for the lower eave tier of a two-tier roof.
export function buildSkirtRoof({
  wOuter = 16, dOuter = 8, wInner = 13, dInner = 4.5,
  H = 1.6, lift = 0.45, droop = 0.12, sag = 0.3,
  tileMat = null, hipMat = null, sub = 20, subV = 5,
} = {}) {
  const group = new THREE.Group();
  const positions = [], uvs = [], indices = [];
  let vIndex = 0;
  const depth = (dOuter - dInner) / 2;

  function addSide(kind) {
    const start = vIndex;
    for (let iv = 0; iv <= subV; iv++) {
      const v = iv / subV;               // 0 = eave edge, 1 = top (against wall)
      for (let iu = 0; iu <= sub; iu++) {
        const u = iu / sub;              // 0..1 along the side
        const s = (u - 0.5) * 2;
        let x, z, halfSpan, innerSpan;
        if (kind === "front" || kind === "back") { halfSpan = wOuter / 2; innerSpan = wInner / 2; }
        else { halfSpan = dOuter / 2; innerSpan = dInner / 2; }
        const outer = s * halfSpan;
        const inner = s * innerSpan;
        const off = lerp(outer, inner, v);
        const y = H * Math.pow(v, 1 + sag * 1.4) + lift * Math.pow(Math.abs(s), 4) * (1 - v) * (1 - v) - droop * (1 - s * s) * (1 - v) * (1 - v);
        if (kind === "front") { x = off; z = lerp(dOuter / 2, dInner / 2, v); }
        else if (kind === "back") { x = off; z = -lerp(dOuter / 2, dInner / 2, v); }
        else if (kind === "right") { z = off; x = lerp(wOuter / 2, wInner / 2, v); }
        else { z = off; x = -lerp(wOuter / 2, wInner / 2, v); }
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
    for (let iv = 0; iv < subV; iv++) for (let iu = 0; iu < sub; iu++) {
      const a = start + iv * (sub + 1) + iu, b = a + 1, c = a + (sub + 1), d = c + 1;
      if (kind === "front") indices.push(a, b, c, b, d, c);
      else if (kind === "back") indices.push(a, c, b, b, c, d);
      else if (kind === "right") indices.push(a, b, c, b, d, c);
      else indices.push(a, c, b, b, c, d);
    }
    vIndex = positions.length / 3;
  }
  addSide("front"); addSide("back"); addSide("right"); addSide("left");
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, tileMat);
  m.castShadow = true; m.receiveShadow = true;
  group.add(m);
  // underside
  const u = new THREE.Mesh(geo, hipMat);
  u.scale.y = -1; u.position.y = -0.12; u.receiveShadow = false;
  group.add(u);
  group.userData.depth = depth;
  return group;
}
