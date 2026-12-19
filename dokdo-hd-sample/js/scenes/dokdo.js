// Scene ② — Dokdo (high-detail 3D island, live wave/reflection ocean shader, real-photo horizon)
import * as THREE from "../../vendor/three.module.min.js";
import {
  stdMat, put, boxUV, mulberry32, lerp, clamp, smoothstep, fbm, makeCanvas, canvasTex,
} from "../util.js";
import { createSkyDome, createCloudBand, createPhotoBackdrop, buildEnvironment, createSunAndHemisphere } from "../env.js";
import { makeGrassTexture, makeTaegeukgiTexture, makeDokdoMarkerTexture, makeWoodTexture, makeGlowTexture, makeFoamTexture } from "../textures.js";
import { createAvatar } from "../avatar.js";

/* ------------------------------------------------------------------ ocean shader */

function createOcean({ islands, sunDir, fogColor, fogDensity, skyHorizon, skyTop }) {
  const SIZE = 1600, SEG = 190;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const uniforms = {
    uTime: { value: 0 },
    uIslA: { value: new THREE.Vector4(...islands[0]) },   // cx, cz, a, b (hero Dongdo)
    uIslB: { value: new THREE.Vector4(...islands[1]) },   // cx, cz, a, b (Seodo)
    uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
    uSunColor: { value: new THREE.Vector3(1.0, 0.96, 0.84) },
    uFogColor: { value: new THREE.Vector3(...fogColor) },
    uFogDensity: { value: fogDensity },
    uHorizon: { value: new THREE.Vector3(...skyHorizon) },
    uSky: { value: new THREE.Vector3(...skyTop) },
    uDeep: { value: new THREE.Vector3(0.008, 0.115, 0.255) },
    uMid: { value: new THREE.Vector3(0.012, 0.215, 0.415) },
    uShallow: { value: new THREE.Vector3(0.055, 0.47, 0.55) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, fog: false,
    vertexShader: /* glsl */`
      uniform float uTime;
      uniform vec4 uIslA, uIslB;
      varying vec3 vWorld; varying vec3 vN; varying float vH;
      float waveH(vec2 p, float t){
        float h = sin(p.x*0.075 + t*1.05) * 0.42;
        h += sin(p.y*0.105 - t*1.25 + p.x*0.028) * 0.30;
        h += sin((p.x + p.y)*0.17 + t*1.75) * 0.13;
        h += sin((p.x*0.55 - p.y)*0.41 + t*2.4) * 0.05;
        return h;
      }
      float islD(vec2 p){
        float d1 = length((p - uIslA.xy) / uIslA.zw);
        float d2 = length((p - uIslB.xy) / uIslB.zw);
        return min(d1, d2);
      }
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float t = uTime;
        float ed = islD(wp.xz);
        float att = smoothstep(0.92, 1.32, ed);
        float e = 0.9;
        float h  = waveH(wp.xz, t);
        float hx = waveH(wp.xz + vec2(e, 0.0), t);
        float hz = waveH(wp.xz + vec2(0.0, e), t);
        wp.y += h * att;
        vWorld = wp.xyz;
        vH = h * att;
        vN = normalize(vec3(-(hx - h) / e * att * 0.65, 1.0, -(hz - h) / e * att * 0.65));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uFogDensity;
      uniform vec4 uIslA, uIslB;
      uniform vec3 uSunDir, uSunColor, uFogColor, uHorizon, uSky, uDeep, uMid, uShallow;
      varying vec3 vWorld; varying vec3 vN; varying float vH;
      float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float islD(vec2 p){
        float d1 = length((p - uIslA.xy) / uIslA.zw);
        float d2 = length((p - uIslB.xy) / uIslB.zw);
        return min(d1, d2);
      }
      void main(){
        vec2 p = vWorld.xz;
        float tt = uTime;
        vec3 N = normalize(vN);
        float camDist0 = distance(cameraPosition, vWorld);
        float detailK = 1.0 - smoothstep(18.0, 120.0, camDist0);
        // finely detailed ripples (procedural normals for a crisp sun glitter) — fade with distance to avoid shimmer
        float a1 = p.x * 0.85 + tt * 2.1 + sin(p.y * 0.6) * 0.7;
        float a2 = p.y * 0.95 - tt * 1.7 + sin(p.x * 0.5) * 0.6;
        float a3 = (p.x + p.y) * 1.35 + tt * 2.8;
        N.x += (0.075 * cos(a1) + 0.035 * cos(a3)) * detailK;
        N.z += (0.075 * cos(a2) + 0.035 * cos(a3)) * detailK;
        N = normalize(N);

        vec3 V = normalize(cameraPosition - vWorld);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fres = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);

        vec3 R = reflect(-V, N);
        float ry = clamp(R.y, 0.0, 1.0);
        vec3 skyCol = mix(uHorizon * vec3(0.80, 0.89, 0.98), uSky * vec3(0.62, 0.80, 0.98), smoothstep(0.0, 0.55, ry));

        float ed = islD(p);
        float shallow = 1.0 - smoothstep(0.96, 1.62, ed);
        float camDist = distance(cameraPosition.xz, p);
        vec3 body = mix(uMid, uDeep, smoothstep(30.0, 150.0, camDist));
        body = mix(body, uShallow, shallow * 0.9);
        body += vec3(0.0, 0.045, 0.055) * smoothstep(0.05, 0.62, vH);

        float fresK = mix(0.55, 0.92, detailK);
        vec3 col = mix(body, skyCol, clamp(fres, 0.0, 0.78) * fresK);

        // sun glitter
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);
        float nh = max(dot(N, H), 0.0);
        float nearK = smoothstep(9.0, 26.0, camDist0);   // no big specular blob right under the camera
        col += uSunColor * (pow(nh, 700.0) * 2.2 * mix(0.35, 1.0, detailK) * nearK + pow(nh, 58.0) * 0.09 * nearK + pow(nh, 8.0) * 0.012);

        // rolling sparkle glints (small star points near the camera only)
        vec2 sp2 = p * 3.6 + vec2(tt * 0.6, -tt * 0.45);
        vec2 cell = floor(sp2);
        float rnd = hash21(cell);
        float dcell = length(fract(sp2) - 0.5);
        float tw = 0.5 + 0.5 * sin(tt * 3.6 + rnd * 6.2831);
        float star2 = (1.0 - smoothstep(0.0, 0.20, dcell)) * step(0.93, rnd) * smoothstep(0.5, 1.0, tw);
        col += vec3(1.0, 0.99, 0.93) * star2 * 0.55 * detailK;

        // shoreline foam (pulsing band around the islands)
        float wv = 0.5 + 0.5 * sin(ed * 78.0 - tt * 2.6 + sin(p.x * 0.2) * 1.5);
        float foam = 1.0 - smoothstep(0.018, 0.085, abs(ed - 1.005 - 0.012 * sin(tt * 1.1 + p.x * 0.15)));
        foam *= 0.45 + 0.55 * wv;
        float foam2 = (1.0 - smoothstep(0.012, 0.05, abs(ed - 1.10 - 0.03 * sin(tt * 0.9 + p.y * 0.1)))) * smoothstep(0.35, 0.95, wv) * 0.55;
        col = mix(col, vec3(0.95, 0.99, 1.0), clamp(foam * 0.92 + foam2, 0.0, 1.0));

        // distance haze (matches scene FogExp2)
        float dist = distance(cameraPosition, vWorld);
        float f = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, f);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(-6, 0, -28);
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/* ------------------------------------------------------------------ island terrain */

function makeIslandTools({ cx, cz, a, b, seed = 5, H = 11, peaks = [], path = null }) {
  function raw(x, z) {
    const dx = x - cx, dz = z - cz;
    let d = Math.sqrt((dx / a) ** 2 + (dz / b) ** 2);
    const ang = Math.atan2(dz / b, dx / a);
    d += (fbm(Math.cos(ang) * 2.3 + 10.5, Math.sin(ang) * 2.3 + 4.2, 3, seed) - 0.5) * 0.19 * smoothstep(0.45, 1.0, d);
    if (d >= 1.08) return 0;
    const cliff = smoothstep(1.03, 0.74, d);
    const plateau = 0.82 + (fbm(dx * 0.10 + 3.1, dz * 0.10 + 7.7, 4, seed + 3) - 0.5) * 0.24;
    const ridges = 1 + 0.13 * Math.sin(ang * 11 + fbm(dx * 0.05, dz * 0.05, 2, seed + 9) * 8) * smoothstep(0.55, 0.95, d);
    const crag = 1 + (fbm(x * 0.42 + 2.2, z * 0.42 + 6.6, 3, seed + 41) - 0.5) * 0.30 * smoothstep(0.45, 0.9, d);
    let h = H * Math.pow(cliff, 0.82) * plateau * ridges * crag;
    for (const pk of peaks) {
      const dd = (dx - pk[0]) ** 2 + (dz - pk[1]) ** 2;
      h += pk[2] * Math.exp(-dd / (2 * pk[3] * pk[3]));
    }
    h += (fbm(x * 0.27 + 5, z * 0.27 + 9, 4, seed + 17) - 0.5) * 2.4 * smoothstep(0.5, 3.0, h);
    return Math.max(0, h);
  }
  function height(x, z) {
    let h = raw(x, z);
    if (path) {
      const { x0, x1, z0, z1, y0, y1, half } = path;   // z0 (shore) → z1 (plateau top)
      if (z <= z0 + 1.0 && z >= z1 - 2.0) {
        const t = clamp((z0 - z) / (z0 - z1), 0, 1);
        const px = lerp(x0, x1, smoothstep(0.15, 0.9, t));
        const dxp = Math.abs(x - px);
        const w = smoothstep(half + 2.4, half * 0.55, dxp);
        const ramp = lerp(y0, y1, smoothstep(0, 1, t));
        h = lerp(h, Math.max(0, ramp), w * smoothstep(z1 - 2.0, z1 - 0.2, z) * 1.0);
      }
    }
    return h;
  }
  return { raw, height };
}

function buildTerrainMesh(terrain, { x0, x1, z0, z1, nx, nz, rockTex, grassTex, rockScale = 0.115, grassScale = 0.21 }) {
  const vertsX = nx + 1, vertsZ = nz + 1;
  const pos = new Float32Array(vertsX * vertsZ * 3);
  let k = 0;
  for (let j = 0; j < vertsZ; j++) {
    const z = lerp(z0, z1, j / nz);
    for (let i = 0; i < vertsX; i++) {
      const x = lerp(x0, x1, i / nx);
      let h = terrain.height(x, z);
      if (h < 0.04) h = -1.6;                    // submerged skirt under the sea
      pos[k++] = x; pos[k++] = h; pos[k++] = z;
    }
  }
  const indices = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * vertsX + i, b = a + 1, c = a + vertsX, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const full = new THREE.BufferGeometry();
  full.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  full.setIndex(indices);
  full.computeVertexNormals();
  const nrm = full.attributes.normal;

  // box-projected UVs (rock), planar UVs (grass)
  const uvRock = new Float32Array(vertsX * vertsZ * 2);
  const uvGrass = new Float32Array(vertsX * vertsZ * 2);
  for (let i = 0; i < vertsX * vertsZ; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const nxv = Math.abs(nrm.getX(i)), nzv = Math.abs(nrm.getZ(i));
    const u = (nxv >= nzv ? z : x) * rockScale;
    uvRock[i * 2] = u; uvRock[i * 2 + 1] = y * rockScale;
    uvGrass[i * 2] = x * grassScale; uvGrass[i * 2 + 1] = z * grassScale;
  }

  // split triangles into steep rock faces vs grassy tops
  const idxRock = [], idxGrass = [];
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const ny = (nrm.getY(a) + nrm.getY(b) + nrm.getY(c)) / 3;
    const py = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3;
    if (ny > 0.885 && py > 5.4) idxGrass.push(a, b, c); else idxRock.push(a, b, c);
  }
  const mkPart = (idx, uv, material) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", full.attributes.position);
    g.setAttribute("normal", full.attributes.normal);
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, material);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };

  const rTex = rockTex.clone(); rTex.wrapS = rTex.wrapT = THREE.MirroredRepeatWrapping; rTex.repeat.set(1, 1); rTex.needsUpdate = true;
  const rockMat = new THREE.MeshStandardMaterial({ map: rTex, roughness: 0.95, metalness: 0.0, color: 0xd8c4a6 });
  const gTex = grassTex.clone(); gTex.wrapS = gTex.wrapT = THREE.RepeatWrapping; gTex.repeat.set(1, 1); gTex.needsUpdate = true;
  const grassMat = new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.97, color: 0x74895a });

  const group = new THREE.Group();
  group.add(mkPart(idxRock, uvRock, rockMat));
  if (idxGrass.length) group.add(mkPart(idxGrass, uvGrass, grassMat));
  return group;
}

/* ================================================================== world builder */

export function buildDokdoWorld(renderer, photos) {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);

  /* ---------- atmosphere: bright East-Sea day */
  const skyCfg = {
    top: [0.10, 0.33, 0.73], mid: [0.38, 0.63, 0.91], horizon: [0.82, 0.91, 0.98],
    ground: [0.20, 0.42, 0.58], sunDir: [-0.42, 0.60, -0.66], sunColor: [1.0, 0.95, 0.82],
  };
  const sky = createSkyDome(skyCfg);
  scene.add(sky);

  const cloudBand = createCloudBand({
    texture: photos.cloudSky, radius: 520, height: 412, baseY: 4, opacity: 0.72,
    repeatX: 4, bottomFade: 0.26, topFade: 0.08, tint: [1.06, 1.06, 1.06], speed: 0.0010,
  });
  scene.add(cloudBand.mesh);

  const FOG = [0.80, 0.89, 0.97];
  scene.fog = new THREE.FogExp2(0xcce2f5, 0.0021);
  scene.environment = buildEnvironment(renderer, { ...skyCfg, groundColor: 0x35566b });
  createSunAndHemisphere(scene, {
    sunDir: skyCfg.sunDir, sunColor: 0xfff3de, sunIntensity: 3.0,
    hemiSky: 0xcfe8ff, hemiGround: 0x5c7f8f, hemiIntensity: 0.95,
    shadowSize: 2048, shadowRange: 52, shadowFar: 180,
  });

  // real photo horizon: Dokdo Dongdo vista (CC BY-SA 2.0 — Korea.net) far to the right (east)
  const backdrop = createPhotoBackdrop({
    texture: photos.dokdoBackdrop, radius: 210, height: 35.5, thetaCenterDeg: 138, thetaLenDeg: 25,
    bottomY: -1.4, haze: FOG, hazeAmt: 0.30, fadeBottom: 0.02, fadeTop: 0.22, fadeSides: 0.22, brightness: 1.0,
  });
  scene.add(backdrop.mesh);

  /* ---------- terrain functions */
  const DONG = { cx: -5, cz: -20, a: 24, b: 16 };
  const SEO = { cx: -50, cz: -58, a: 15, b: 10.5 };

  const dong = makeIslandTools({
    cx: DONG.cx, cz: DONG.cz, a: DONG.a, b: DONG.b, seed: 5, H: 11.8,
    peaks: [[-3.5, -2.5, 7.2, 4.8], [11.0, 4.5, 4.6, 4.2]],
    path: { x0: 3.0, x1: 1.4, z0: 1.2, z1: -12.0, y0: 1.05, y1: 8.3, half: 2.1 },
  });
  const seodo = makeIslandTools({
    cx: SEO.cx, cz: SEO.cz, a: SEO.a, b: SEO.b, seed: 14, H: 13.5,
    peaks: [[-3.0, -1.0, 8.8, 3.6], [4.5, 1.5, 6.2, 3.2]],
  });

  /* ---------- ocean */
  const ocean = createOcean({
    islands: [[DONG.cx, DONG.cz, DONG.a * 1.0, DONG.b * 1.0], [SEO.cx, SEO.cz, SEO.a * 1.0, SEO.b * 1.0]],
    sunDir: skyCfg.sunDir, fogColor: FOG, fogDensity: 0.0021, skyHorizon: skyCfg.horizon, skyTop: skyCfg.mid,
  });
  root.add(ocean.mesh);

  /* ---------- terrain meshes */
  const grassTex = makeGrassTexture();
  const dongMesh = buildTerrainMesh(dong, {
    x0: DONG.cx - DONG.a - 6, x1: DONG.cx + DONG.a + 6, z0: DONG.cz - DONG.b - 6, z1: DONG.cz + DONG.b + 6,
    nx: 150, nz: 110, rockTex: photos.dokdoRock, grassTex, rockScale: 0.115,
  });
  root.add(dongMesh);
  const seoMesh = buildTerrainMesh(seodo, {
    x0: SEO.cx - SEO.a - 5, x1: SEO.cx + SEO.a + 5, z0: SEO.cz - SEO.b - 5, z1: SEO.cz + SEO.b + 5,
    nx: 84, nz: 64, rockTex: photos.dokdoRock, grassTex, rockScale: 0.10,
  });
  root.add(seoMesh);

  /* ---------- foam rings + sea stacks */
  const foamTex = makeFoamTexture();
  {
    const ringMat = new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    for (const isl of [DONG, SEO]) {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(isl.a * 2.28, isl.b * 2.28), ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.set(isl.cx, 0.12, isl.cz);
      root.add(ring);
    }
    // sea stacks (rock pillars) in the strait
    const stackTex = photos.dokdoRock.clone(); stackTex.needsUpdate = true;
    const stackMat = new THREE.MeshStandardMaterial({ map: stackTex, roughness: 0.95, color: 0xcfc7b8 });
    const stacks = [
      [-31, -41, 5.5, 2.4], [-36, -35, 3.2, 1.3], [21, -35, 4.6, 1.7], [-27, -47, 3.6, 1.2],
      [24, -9, 3.0, 1.1], [-28, -62, 4.4, 1.5],
    ];
    for (const [sx, sz, h, r] of stacks) {
      const g = new THREE.ConeGeometry(r, h, 8, 3);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const yy = p.getY(i);
        const k = 1 + (fbm(p.getX(i) * 0.7 + sx, p.getZ(i) * 0.7 + sz + yy, 2, 3) - 0.5) * 0.5;
        p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
      }
      g.computeVertexNormals();
      const m = put(root, g, stackMat, sx, h / 2 - 0.6, sz, { ry: sx * 1.7 });
      m.receiveShadow = true;
    }
  }

  /* ---------- lighthouse on Dongdo */
  const whiteMat = stdMat(0xf6f6f2, { roughness: 0.55 });
  const redMat = stdMat(0xd53a2e, { roughness: 0.55 });
  const darkMat = stdMat(0x2e3640, { roughness: 0.5, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xfff6c8, emissive: 0xffdf88, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.1 });
  {
    const lx = -2.0, lz = -27.5;
    const ly = dong.height(lx, lz);
    const g = new THREE.Group(); g.position.set(lx, ly - 0.6, lz);
    put(g, new THREE.CylinderGeometry(1.9, 2.25, 1.4, 20), stdMat(0xc9c2b2, { roughness: 0.85 }), 0, 0.7, 0);
    put(g, new THREE.CylinderGeometry(1.05, 1.35, 2.2, 22), whiteMat, 0, 2.5, 0);
    put(g, new THREE.CylinderGeometry(0.92, 1.05, 1.1, 22), redMat, 0, 4.15, 0);
    put(g, new THREE.CylinderGeometry(0.84, 0.92, 1.9, 22), whiteMat, 0, 5.65, 0);
    put(g, new THREE.CylinderGeometry(1.22, 1.22, 0.16, 24), darkMat, 0, 6.68, 0);
    // railing posts
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      put(g, new THREE.CylinderGeometry(0.035, 0.035, 0.55, 6), darkMat, Math.cos(a) * 1.12, 7.0, Math.sin(a) * 1.12, { cast: false });
    }
    put(g, new THREE.TorusGeometry(1.12, 0.045, 6, 28), darkMat, 0, 7.28, 0, { rx: Math.PI / 2, cast: false });
    put(g, new THREE.CylinderGeometry(0.68, 0.72, 1.05, 18), glassMat, 0, 7.28, 0, { cast: false });
    // lantern mullions
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; put(g, new THREE.BoxGeometry(0.06, 1.05, 0.06), darkMat, Math.cos(a) * 0.7, 7.28, Math.sin(a) * 0.7, { cast: false }); }
    put(g, new THREE.ConeGeometry(0.95, 0.85, 18), redMat, 0, 8.25, 0);
    put(g, new THREE.SphereGeometry(0.14, 10, 8), darkMat, 0, 8.72, 0);
    put(g, new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), darkMat, 0, 9.2, 0, { cast: false });
    // door + windows
    put(g, new THREE.BoxGeometry(0.62, 1.15, 0.16), darkMat, 0, 0.75, 2.05, { rx: -0.08 });
    for (const [wy, wr] of [[3.0, 0.22], [5.2, 0.2]]) put(g, new THREE.BoxGeometry(0.34, 0.5, 0.12), darkMat, 0, wy, 1.2 - (wy > 4 ? 0.18 : 0));
    // warm lamp glow sprite
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture("rgba(255,240,170,1)", "rgba(255,240,170,0)"), transparent: true, depthWrite: false, opacity: 0.85 }));
    glow.scale.set(5.5, 5.5, 1); glow.position.set(0, 7.3, 0);
    g.add(glow);
    root.add(g);
  }

  /* ---------- Taegeukgi flagpole on the highest peak (waving shader) */
  let flagMat = null;
  {
    const fx = DONG.cx + (-3.5), fz = DONG.cz + (-2.5);
    const fy = dong.height(fx, fz) - 0.4;
    const g = new THREE.Group(); g.position.set(fx, fy, fz);
    // stone cairn base
    put(g, new THREE.DodecahedronGeometry(1.1, 0), stdMat(0xb9b1a0, { roughness: 0.95 }), 0, 0.3, 0, { sy: 0.55 });
    const poleH = 10.5;
    put(g, new THREE.CylinderGeometry(0.085, 0.13, poleH, 12), stdMat(0xdfe3e6, { roughness: 0.35, metalness: 0.6 }), 0, poleH / 2, 0);
    put(g, new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshStandardMaterial({ color: 0xe6b94a, metalness: 0.85, roughness: 0.25 }), 0, poleH + 0.1, 0);
    // flag (waving)
    const fTex = makeTaegeukgiTexture();
    fTex.wrapS = fTex.wrapT = THREE.ClampToEdgeWrapping;
    const W = 4.2, H = 2.8;
    const geo = new THREE.PlaneGeometry(W, H, 28, 10);
    geo.translate(W / 2, 0, 0);           // hoist edge at x = 0
    flagMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: false,
      uniforms: { map: { value: fTex }, uTime: { value: 0 }, uW: { value: W } },
      vertexShader: /* glsl */`
        uniform float uTime, uW;
        varying vec2 vUv; varying float vShade;
        void main(){
          vUv = uv;
          float k = clamp(position.x / uW, 0.0, 1.0);
          vec3 p = position;
          float wave = sin(position.x * 2.3 - uTime * 4.6) * 0.34 + sin(position.x * 4.7 - uTime * 7.1 + position.y * 1.4) * 0.09;
          p.z += wave * k * (0.55 + 0.45 * k);
          p.y += sin(position.x * 1.9 - uTime * 3.4) * 0.12 * k - k * k * 0.35;
          vShade = 0.72 + 0.28 * cos(position.x * 2.3 - uTime * 4.6);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map;
        varying vec2 vUv; varying float vShade;
        void main(){
          vec3 c = texture2D(map, vUv).rgb;
          gl_FragColor = vec4(c * vShade, 1.0);
        }`,
    });
    // flag texture is sRGB-flagged (decoded to linear by the GPU) → re-encode to sRGB for display
    flagMat.fragmentShader = flagMat.fragmentShader.replace("gl_FragColor = vec4(c * vShade, 1.0);", "vec3 s = pow(c, vec3(1.0/2.2)) * vShade; gl_FragColor = vec4(s, 1.0);");
    const flag = new THREE.Mesh(geo, flagMat);
    flag.position.set(0.1, poleH - 1.65, 0);
    g.add(flag);
    root.add(g);
  }

  /* ---------- guard post (white hut with blue roof) + 독도 stone marker */
  {
    const gx = 5.6, gz = -12.6;
    const gy = dong.height(gx, gz);
    const g = new THREE.Group(); g.position.set(gx, gy - 0.3, gz); g.rotation.y = -0.5;
    put(g, boxUV(new THREE.BoxGeometry(4.2, 2.7, 3.2), 3, 3), stdMat(0xf3f1ea, { roughness: 0.8 }), 0, 1.35, 0);
    put(g, new THREE.BoxGeometry(4.6, 0.22, 3.6), stdMat(0x35587f, { roughness: 0.7 }), 0, 2.8, 0);
    // blue gable roofs (two slanted slabs)
    for (const s of [-1, 1]) put(g, new THREE.BoxGeometry(4.7, 0.16, 2.5), stdMat(0x2f6fb8, { roughness: 0.55 }), 0, 3.4, s * 1.02, { rx: s * 0.62 });
    put(g, new THREE.BoxGeometry(4.7, 0.2, 0.25), stdMat(0x24558f, { roughness: 0.6 }), 0, 4.02, 0);
    // door & windows
    put(g, new THREE.BoxGeometry(0.95, 1.75, 0.1), stdMat(0x4b6a86, { roughness: 0.4 }), -1.0, 0.9, 1.62, { cast: false });
    put(g, new THREE.BoxGeometry(0.95, 0.75, 0.1), stdMat(0x8ec3e8, { roughness: 0.2, metalness: 0.2 }), 0.7, 1.65, 1.62, { cast: false });
    put(g, new THREE.BoxGeometry(1.2, 0.12, 0.14), stdMat(0x35587f, { roughness: 0.7 }), 0.7, 1.2, 1.64, { cast: false });
    root.add(g);

    // 독도 stone marker beside the path
    const mx = 6.7, mz = -8.6, my = dong.height(mx, mz);
    const mg = new THREE.Group(); mg.position.set(mx, my - 0.25, mz); mg.rotation.y = -0.35;
    put(mg, boxUV(new THREE.BoxGeometry(2.9, 0.5, 1.1), 2, 2), stdMat(0xb8b0a0, { roughness: 0.9 }), 0, 0.25, 0);
    const markerTex = makeDokdoMarkerTexture();
    const mMat = new THREE.MeshStandardMaterial({ map: markerTex, roughness: 0.75 });
    const stoneSide = stdMat(0xd8cfba, { roughness: 0.9 });
    const board = put(mg, new THREE.BoxGeometry(2.5, 1.25, 0.34), [stoneSide, stoneSide, stoneSide, stoneSide, mMat, mMat], 0, 1.12, 0);
    put(mg, new THREE.BoxGeometry(2.7, 0.14, 0.46), stdMat(0x9c9484, { roughness: 0.85 }), 0, 1.81, 0);
    root.add(mg);
  }

  /* ---------- wooden pier (dock) with posts, rails, life ring */
  const DOCK = { x: 3.0, halfW: 2.1, z0: 1.4, z1: 19.6, y: 1.05 };
  {
    const woodTex = makeWoodTexture({ seed: 17, hue: 32, sat: 32, light: 42 });
    const deckMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.82 });
    const deckLen = DOCK.z1 - DOCK.z0, deckCz = (DOCK.z0 + DOCK.z1) / 2;
    const deckGeo = boxUV(new THREE.BoxGeometry(DOCK.halfW * 2, 0.22, deckLen), 2.2, 1.1);
    put(root, deckGeo, deckMat, DOCK.x, DOCK.y - 0.11, deckCz, {});
    // plank seams: add thin darker boards
    const seamMat = stdMat(0x6d5133, { roughness: 0.9 });
    for (let i = 0; i < 9; i++) put(root, new THREE.BoxGeometry(DOCK.halfW * 2 + 0.04, 0.06, 0.12), seamMat, DOCK.x, DOCK.y + 0.005, DOCK.z0 + (i + 0.5) * deckLen / 9, { cast: false });
    // posts down into the water
    const postMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85, color: 0x9c8567 });
    for (let i = 0; i <= 6; i++) {
      const z = DOCK.z0 + 0.4 + i * (deckLen - 0.8) / 6;
      for (const s of [-1, 1]) {
        put(root, new THREE.CylinderGeometry(0.16, 0.18, 3.0, 10), postMat, DOCK.x + s * (DOCK.halfW - 0.14), 0.35, z, {});
        if (i % 2 === 0) put(root, new THREE.CylinderGeometry(0.07, 0.07, 1.05, 8), postMat, DOCK.x + s * (DOCK.halfW - 0.14), DOCK.y + 0.52, z, {});
      }
    }
    // rope rails (thin horizontal cylinders)
    const ropeMat = stdMat(0xe9dfc6, { roughness: 0.9 });
    for (const s of [-1, 1]) for (const i of [0, 2, 4, 6]) {
      const zA = DOCK.z0 + 0.4 + i * (deckLen - 0.8) / 6, zB = DOCK.z0 + 0.4 + Math.min(6, i + 2) * (deckLen - 0.8) / 6;
      put(root, new THREE.CylinderGeometry(0.035, 0.035, zB - zA, 6), ropeMat, DOCK.x + s * (DOCK.halfW - 0.14), DOCK.y + 0.98, (zA + zB) / 2, { rx: Math.PI / 2, cast: false });
    }
    // life ring on the left rail
    const ring = put(root, new THREE.TorusGeometry(0.42, 0.13, 10, 20), stdMat(0xe9562f, { roughness: 0.6 }), DOCK.x - DOCK.halfW + 0.05, DOCK.y + 0.78, 8.5, { ry: Math.PI / 2 });
    put(root, new THREE.TorusGeometry(0.42, 0.14, 10, 20, Math.PI / 2), stdMat(0xf6f4ee, { roughness: 0.6 }), DOCK.x - DOCK.halfW + 0.05, DOCK.y + 0.78, 8.5, { ry: Math.PI / 2, rz: 0.5, cast: false });
    // dock welcome sign
    const sg = new THREE.Group(); sg.position.set(DOCK.x + DOCK.halfW - 0.2, DOCK.y, 15.5); sg.rotation.y = -Math.PI / 2;
    put(sg, new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), postMat, 0, 1.2, 0);
    const signC = makeCanvas(512, 192), sctx = signC.getContext("2d");
    sctx.fillStyle = "#f6f0df"; sctx.fillRect(0, 0, 512, 192);
    sctx.strokeStyle = "#1f4f8f"; sctx.lineWidth = 10; sctx.strokeRect(8, 8, 496, 176);
    sctx.fillStyle = "#123a70"; sctx.textAlign = "center"; sctx.textBaseline = "middle";
    sctx.font = '800 74px "Noto Sans CJK KR", "Noto Sans KR", "Malgun Gothic", sans-serif';
    sctx.fillText("독도 선착장", 256, 74);
    sctx.font = '700 40px "Baloo 2", "Noto Sans CJK KR", sans-serif';
    sctx.fillText("DOKDO PIER", 256, 142);
    const signMat = new THREE.MeshStandardMaterial({ map: canvasTex(signC), roughness: 0.8, side: THREE.DoubleSide });
    put(sg, new THREE.BoxGeometry(1.5, 0.56, 0.06), [postMat, postMat, postMat, postMat, signMat, signMat], 0, 2.05, 0);
    root.add(sg);
  }

  /* ---------- seagulls (animated) */
  const gulls = [];
  {
    const white = stdMat(0xffffff, { roughness: 0.7 });
    const tipMat = stdMat(0x4a5058, { roughness: 0.7 });
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const body = put(g, new THREE.SphereGeometry(0.22, 10, 8), white, 0, 0, 0, { sx: 0.8, sy: 0.7, sz: 1.9 });
      put(g, new THREE.ConeGeometry(0.07, 0.2, 6), stdMat(0xf0a33a, { roughness: 0.6 }), 0, 0, 0.44, { rx: Math.PI / 2 });
      const wingGeo = new THREE.PlaneGeometry(1.25, 0.42);
      wingGeo.translate(0.625, 0, 0);
      wingGeo.rotateX(-Math.PI / 2);
      const wl = new THREE.Group(), wr = new THREE.Group();
      const wlm = put(wl, wingGeo, white, 0, 0, 0, { cast: false });
      const wrm = put(wr, wingGeo, white, 0, 0, 0, { cast: false });
      wr.rotation.y = Math.PI;
      wlm.material = white; wrm.material = white;
      put(wl, new THREE.PlaneGeometry(0.3, 0.4).rotateX(-Math.PI / 2), tipMat, 0.96, 0, 0, { cast: false });
      put(wr, new THREE.PlaneGeometry(0.3, 0.4).rotateX(-Math.PI / 2), tipMat, 0.96, 0, 0, { cast: false });
      g.add(wl, wr);
      const R = 16 + (i % 4) * 7, h = 13 + (i * 2.3) % 11, ph = i * 0.71;
      g.userData = { wl, wr, R, h, ph, speed: 0.16 + (i % 3) * 0.05, cx: DONG.cx, cz: DONG.cz };
      g.scale.setScalar(0.9 + (i % 3) * 0.25);
      root.add(g);
      gulls.push(g);
    }
  }

  /* ------------------------------------------------------------------ avatar & walkable area */
  const avatar = createAvatar();
  const SPAWN = { x: 3.0, z: 14.2, yaw: Math.PI };
  avatar.group.position.set(SPAWN.x, DOCK.y, SPAWN.z);
  avatar.group.rotation.y = SPAWN.yaw;
  root.add(avatar.group);

  function onDock(x, z) { return Math.abs(x - DOCK.x) <= DOCK.halfW - 0.15 && z >= DOCK.z0 && z <= DOCK.z1 - 0.2; }
  function groundY(x, z) {
    if (onDock(x, z)) return DOCK.y;
    const h = dong.height(x, z);
    return h < 0.2 ? 0 : h;
  }
  function canStand(x, z) {
    if (z > DOCK.z1 - 0.2 || z < -46 || x < -36 || x > 24) return false;
    if (z >= DOCK.z0 && Math.abs(x - DOCK.x) <= DOCK.halfW - 0.15 && z <= DOCK.z1 - 0.2) return true;
    const h = dong.height(x, z);
    if (h < 0.45) return false;          // sea
    if (h > 9.4) return false;           // keep to the plateau & path (no climbing the peaks)
    return true;
  }

  function update(t, dt, camera) {
    sky.position.copy(camera.position);
    cloudBand.mesh.position.x = camera.position.x;
    cloudBand.mesh.position.z = camera.position.z;
    cloudBand.mesh.rotation.y += dt * cloudBand.speed;
    ocean.uniforms.uTime.value = t;
    if (flagMat) flagMat.uniforms.uTime.value = t;
    for (const g of gulls) {
      const u = g.userData;
      const a = t * u.speed + u.ph;
      g.position.set(u.cx + Math.cos(a) * u.R, u.h + Math.sin(t * 0.6 + u.ph) * 1.4, u.cz + Math.sin(a) * u.R * 0.8);
      g.rotation.y = -a + Math.PI / 2;
      g.rotation.z = Math.cos(a) * 0.25;
      const flap = Math.sin(t * 6.5 + u.ph) * 0.55;
      u.wl.rotation.z = flap; u.wr.rotation.z = -flap;
    }
  }

  return {
    name: "dokdo", scene, avatar, spawn: SPAWN, canStand, groundY, update,
    orbit: { yaw: 0.05, pitch: 0.075, dist: 10.6 },
    focus: new THREE.Vector3(DONG.cx, 6, DONG.cz),
  };
}
