// Scene ① — Seoul · Gwanghwamun (high-detail hybrid: photo skyline backdrop + detailed 3D gate & plaza)
import * as THREE from "../../vendor/three.module.min.js";
import {
  stdMat, put, boxGeo, cylGeo, sphGeo, buildHipRoof, buildSkirtRoof, boxUV,
  mulberry32, lerp, smoothstep, makeCanvas, canvasTex,
} from "../util.js";
import { createSkyDome, createCloudBand, createPhotoBackdrop, buildEnvironment, createSunAndHemisphere } from "../env.js";
import {
  makePavingTexture, makeGraniteBlockTexture, makeWoodTexture, makeGrassTexture,
  makeTaegeukgiTexture, makeWindowTexture, makeDoorTexture,
} from "../textures.js";
import { createAvatar } from "../avatar.js";

function tclone(tex, rx = 1, ry = 1) {
  const t = tex.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

export function buildSeoulWorld(renderer, photos) {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);

  /* ------------------------------------------------------------------ atmosphere */
  const skyCfg = {
    top: [0.13, 0.38, 0.78], mid: [0.40, 0.65, 0.92], horizon: [0.83, 0.91, 0.98],
    ground: [0.60, 0.66, 0.70], sunDir: [0.46, 0.62, 0.55], sunColor: [1.0, 0.94, 0.78],
  };
  const sky = createSkyDome(skyCfg);
  scene.add(sky);

  const cloudBand = createCloudBand({
    texture: photos.cloudSky, radius: 470, height: 373, baseY: 2, opacity: 0.86,
    repeatX: 4, bottomFade: 0.26, topFade: 0.08, tint: [1.05, 1.05, 1.05], speed: 0.0012,
  });
  scene.add(cloudBand.mesh);

  // real photo horizon: Bugaksan + Gyeongbokgung wall (CC0 — Wikimedia Commons)
  const backdrop = createPhotoBackdrop({
    texture: photos.seoulBackdrop, radius: 118, height: 100.5, thetaCenterDeg: 180, thetaLenDeg: 118,
    bottomY: 3.5, haze: [0.78, 0.87, 0.96], hazeAmt: 0.20, fadeBottom: 0.09, fadeSides: 0.14, fadeTop: 0.20, brightness: 1.04,
  });
  scene.add(backdrop.mesh);

  scene.fog = new THREE.FogExp2(0xd4e4f3, 0.0040);
  scene.environment = buildEnvironment(renderer, { ...skyCfg, groundColor: 0x9a958a });
  const { sun } = createSunAndHemisphere(scene, {
    sunDir: skyCfg.sunDir, sunColor: 0xfff1dc, sunIntensity: 2.15,
    hemiSky: 0xcfe6ff, hemiGround: 0xa79982, hemiIntensity: 0.6,
    shadowSize: 2048, shadowRange: 58, shadowFar: 190,
  });
  sun.target.position.set(0, 0, -6);
  sun.position.copy(new THREE.Vector3(...skyCfg.sunDir).normalize().multiplyScalar(90)).add(new THREE.Vector3(0, 0, -6));

  /* ------------------------------------------------------------------ materials */
  const pavingTex = makePavingTexture();
  pavingTex.anisotropy = 8;
  const graniteTex = makeGraniteBlockTexture({ seed: 11, cols: 5, rows: 8, baseL: 71, warm: 33, sat: 11 });
  const graniteLight = makeGraniteBlockTexture({ seed: 21, cols: 4, rows: 3, baseL: 75, warm: 35, sat: 10 });
  const woodRed = makeWoodTexture({ seed: 4, hue: 7, sat: 62, light: 27 });
  const roofPhoto = photos.roof, eavePhoto = photos.eave, latticePhoto = photos.lattice;
  const dancheongPhoto = photos.dancheong, lotusPhoto = photos.lotus, brickPhoto = photos.wallBrick;
  const signPhoto = photos.sign;

  const roofMat = (rx = 2.4) => new THREE.MeshStandardMaterial({ map: tclone(roofPhoto, rx, 1), roughness: 0.78, metalness: 0.02 });
  const soffitMat = (rx = 5, ry = 1) => new THREE.MeshStandardMaterial({ map: tclone(dancheongPhoto, rx, ry), roughness: 0.88, side: THREE.DoubleSide });
  const ridgeMat = stdMat(0x3c454f, { roughness: 0.66 });
  const plasterMat = stdMat(0xf3efe4, { roughness: 0.9 });

  /* ------------------------------------------------------------------ ground & plaza */
  const groundMat = new THREE.MeshStandardMaterial({ map: tclone(pavingTex, 240 / 8, 300 / 8), roughness: 0.92, metalness: 0 });
  const ground = put(root, new THREE.PlaneGeometry(240, 300), groundMat, 0, 0, 10, { rx: -Math.PI / 2, cast: false, receive: true });

  // central royal walkway (darker granite strip with gold inlay lines)
  const walkMat = new THREE.MeshStandardMaterial({ map: tclone(pavingTex, 8 / 8, 62 / 8), color: 0xb9b0a1, roughness: 0.9 });
  put(root, new THREE.PlaneGeometry(8, 62), walkMat, 0, 0.02, 24, { rx: -Math.PI / 2, cast: false });
  const goldLineMat = stdMat(0xd9b866, { roughness: 0.5, metalness: 0.5 });
  for (const s of [-1, 1]) put(root, new THREE.PlaneGeometry(0.18, 62), goldLineMat, s * 3.55, 0.03, 24, { rx: -Math.PI / 2, cast: false });

  // lawns with curb
  const grassTex = makeGrassTexture();
  const lawnMat = new THREE.MeshStandardMaterial({ map: tclone(grassTex, 4, 10), roughness: 0.95 });
  const curbMat = stdMat(0xd8d4ca, { roughness: 0.85 });
  for (const s of [-1, 1]) {
    const lx = s * 13.0, lz = 24;
    put(root, new THREE.BoxGeometry(13, 0.24, 33), lawnMat, lx, 0.10, lz, { cast: false });
    put(root, new THREE.BoxGeometry(13.6, 0.28, 0.4), curbMat, lx, 0.13, lz - 16.8, { cast: false });
    put(root, new THREE.BoxGeometry(13.6, 0.28, 0.4), curbMat, lx, 0.13, lz + 16.8, { cast: false });
    put(root, new THREE.BoxGeometry(0.4, 0.28, 33.6), curbMat, lx - s * 6.8, 0.13, lz, { cast: false });
    put(root, new THREE.BoxGeometry(0.4, 0.28, 33.6), curbMat, lx + s * 6.8, 0.13, lz, { cast: false });
  }

  /* ---------- flowers (instanced) along lawn edges */
  {
    const rng = mulberry32(2024);
    const palette = [0xff5d73, 0xffd23f, 0xff8fb1, 0xffffff, 0xff8c42, 0xb388ff];
    const N = 420;
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), N);
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    let i = 0;
    for (const s of [-1, 1]) {
      for (let k = 0; k < N / 4; k++) {
        const x = s * 13 + (rng() - 0.5) * 11.6;
        const z = 8 + rng() * 32;
        const onEdge = rng() > 0.55;
        if (onEdge) {
          // keep flowers near the lawn rim
        }
        dummy.position.set(onEdge ? (s * 13 + (rng() > 0.5 ? 5.6 : -5.6) + (rng() - 0.5) * 0.8) : x, 0.30 + rng() * 0.1, z);
        dummy.scale.setScalar(0.42 + rng() * 0.5);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, col.setHex(palette[Math.floor(rng() * palette.length)]));
        i++;
      }
    }
    inst.count = i;
    inst.castShadow = false; inst.receiveShadow = false;
    root.add(inst);
  }

  /* ---------- trees (instanced foliage + trunks) */
  {
    const rng = mulberry32(808);
    const fol = [], trk = [];
    const addTree = (x, z, h, r, palette) => {
      trk.push({ x, z, h: h * 0.55, r: 0.22 + h * 0.012 });
      const n = 4 + Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const a = rng() * Math.PI * 2, rad = rng() * r * 0.5;
        fol.push({
          x: x + Math.cos(a) * rad, y: h * 0.62 + rng() * h * 0.3, z: z + Math.sin(a) * rad,
          s: r * (0.55 + rng() * 0.5), c: palette[Math.floor(rng() * palette.length)],
        });
      }
    };
    const greens = [0x4f8f3f, 0x63a34b, 0x3f7a39, 0x77b256, 0x56984a];
    const pine = [0x2f6b45, 0x3a7a4f, 0x2a5e3e];
    const cherry = [0xffc1d1, 0xffb0c6, 0xffd3de, 0xf9a8c0];
    // palace forest behind the wall (dense, tall)
    for (let i = 0; i < 46; i++) {
      const x = -78 + rng() * 156, z = -24 - rng() * 34;
      addTree(x, z, 11 + rng() * 8, 4.5 + rng() * 3.0, rng() > 0.5 ? greens : pine);
    }
    // behind gate, peeking above wall
    for (let i = 0; i < 16; i++) addTree(-40 + rng() * 80, -21 - rng() * 10, 12 + rng() * 6, 4.2 + rng() * 2.2, greens);
    // cherry trees on the plaza lawns (smaller & tucked to the lawn edges so the gate stays visible)
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) addTree(s * (9.2 + (k % 2) * 0.9), 9 + k * 8.2, 4.0 + rng() * 0.8, 1.5 + rng() * 0.35, cherry);
      for (let k = 0; k < 3; k++) addTree(s * (17.4 + (k % 2) * 0.8), 12 + k * 8.2, 4.6 + rng() * 1.0, 1.75 + rng() * 0.4, greens);
    }
    // side / far trees
    for (let k = 0; k < 12; k++) { addTree(-44 - rng() * 8, -6 + k * 5.5, 6 + rng() * 2, 3, greens); addTree(44 + rng() * 8, -6 + k * 5.5, 6 + rng() * 2, 3, greens); }

    const folGeo = new THREE.SphereGeometry(1, 10, 8);
    const folMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
    const folInst = new THREE.InstancedMesh(folGeo, folMat, fol.length);
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    fol.forEach((f, i) => {
      dummy.position.set(f.x, f.y, f.z);
      dummy.scale.set(f.s, f.s * (0.78 + rng() * 0.2), f.s);
      dummy.rotation.set(0, rng() * 6.28, 0);
      dummy.updateMatrix();
      folInst.setMatrixAt(i, dummy.matrix);
      const c = col.setHex(f.c); c.offsetHSL((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * 0.08);
      folInst.setColorAt(i, c);
    });
    folInst.castShadow = true; folInst.receiveShadow = true;
    root.add(folInst);

    const trkGeo = new THREE.CylinderGeometry(0.16, 0.3, 1, 8);
    const trkMat = stdMat(0x5a4130, { roughness: 0.95 });
    const trkInst = new THREE.InstancedMesh(trkGeo, trkMat, trk.length);
    trk.forEach((t, i) => {
      dummy.position.set(t.x, t.h / 2, t.z);
      dummy.scale.set(t.r / 0.23, t.h, t.r / 0.23);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      trkInst.setMatrixAt(i, dummy.matrix);
    });
    trkInst.castShadow = true; trkInst.receiveShadow = true;
    root.add(trkInst);
  }

  /* ---------- lamp posts & benches */
  {
    const poleMat = stdMat(0x24282e, { roughness: 0.5, metalness: 0.5 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffdd88, emissiveIntensity: 1.2, roughness: 0.4 });
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
      const x = s * 21.5, z = 6 + k * 8.5;
      const g = new THREE.Group(); g.position.set(x, 0, z);
      put(g, new THREE.CylinderGeometry(0.09, 0.13, 4.6, 12), poleMat, 0, 2.3, 0);
      put(g, new THREE.CylinderGeometry(0.22, 0.28, 0.35, 12), poleMat, 0, 0.17, 0);
      put(g, new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), poleMat, -s * 0.4, 4.55, 0, { rz: Math.PI / 2 });
      put(g, new THREE.SphereGeometry(0.26, 14, 10), glowMat, -s * 0.86, 4.36, 0, { cast: false });
      put(g, new THREE.ConeGeometry(0.36, 0.25, 12), poleMat, -s * 0.86, 4.66, 0);
      root.add(g);
    }
    const woodMat = stdMat(0x9a6a3f, { roughness: 0.8 });
    const legMat = stdMat(0x2d3238, { roughness: 0.5, metalness: 0.4 });
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      const g = new THREE.Group(); g.position.set(s * 5.6, 0, 12 + k * 8.5); g.rotation.y = Math.PI / 2;
      put(g, new THREE.BoxGeometry(1.9, 0.12, 0.55), woodMat, 0, 0.52, 0);
      put(g, new THREE.BoxGeometry(1.9, 0.5, 0.1), woodMat, 0, 0.8, -0.26, { rx: -0.18 });
      for (const e of [-0.75, 0.75]) put(g, new THREE.BoxGeometry(0.1, 0.5, 0.5), legMat, e, 0.25, 0);
      root.add(g);
    }
  }

  /* ================================================================== GWANGHWAMUN GATE */
  const gate = new THREE.Group();
  gate.position.z = -5;          // gate pushed back so the whole 3D gate fits the plaza view
  root.add(gate);
  const GZ = -14;             // gate center z
  const TERR_Y = 1.8;         // top of two-tier stone terrace (woldae)
  const BASE_TOP = 10.0;      // top of stone base (world y)

  /* ---------- woldae terrace (two granite tiers) */
  {
    const matLow = new THREE.MeshStandardMaterial({ map: tclone(graniteLight, 1 / 4.5, 1 / 4.5), color: 0xdccfb8, roughness: 0.86 });
    const t1 = put(gate, boxUV(new THREE.BoxGeometry(47, 1.0, 13.4), 4.2, 4.2), matLow, 0, 0.5, GZ + 0.5, { cast: true });
    const t2 = put(gate, boxUV(new THREE.BoxGeometry(40, 0.8, 10.4), 4.2, 4.2), matLow, 0, 1.4, GZ + 0.1, { cast: true });
    // terrace top surface
    put(gate, new THREE.PlaneGeometry(40, 10.4), matLow, 0, 1.805, GZ + 0.1, { rx: -Math.PI / 2, cast: false });
    // central staircase (6 steps) up to the terrace
    const stepMat = matLow;
    for (let i = 0; i < 6; i++) {
      const h = 0.3 * (i + 1);
      put(gate, boxUV(new THREE.BoxGeometry(8.4, h, 0.32), 3, 3), stepMat, 0, h / 2, -6.7 - i * 0.32 - 0.16, {});
    }
    // stair cheek walls
    for (const s of [-1, 1]) put(gate, boxUV(new THREE.BoxGeometry(0.5, 1.3, 2.4), 3, 3), matLow, s * 4.45, 0.65, -7.6, {});
  }

  /* ---------- stone base with three arches */
  {
    const W = 32, H = 8.2; // local shape height (world 1.8 → 10.0)
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, H); shape.lineTo(-W / 2, H); shape.closePath();

    const arches = [
      { cx: 0, r: 2.05, spring: 4.35 },
      { cx: -8.4, r: 1.55, spring: 3.65 },
      { cx: 8.4, r: 1.55, spring: 3.65 },
    ];
    for (const a of arches) {
      const hole = new THREE.Path();
      hole.moveTo(a.cx - a.r, 0);
      hole.lineTo(a.cx - a.r, a.spring);
      hole.absarc(a.cx, a.spring, a.r, Math.PI, 0, true);
      hole.lineTo(a.cx + a.r, 0);
      hole.lineTo(a.cx - a.r, 0);
      shape.holes.push(hole);
    }
    const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.85, bevelEnabled: false, curveSegments: 22 });
    const slabMat = new THREE.MeshStandardMaterial({ map: tclone(graniteTex, 1 / 5.2, 1 / 4.2), color: 0xd9ccb4, roughness: 0.82 });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.set(0, TERR_Y, -12.15);
    slab.castShadow = true; slab.receiveShadow = true;
    gate.add(slab);

    // solid core behind the facade
    const coreMat = new THREE.MeshStandardMaterial({ map: tclone(graniteTex, 1 / 5.2, 1 / 4.2), color: 0xd2c4ab, roughness: 0.85 });
    put(gate, boxUV(new THREE.BoxGeometry(31.6, H, 3.7), 5.2, 4.2), coreMat, 0, TERR_Y + H / 2, -14.75, { cast: true });
    // top cap of the base
    put(gate, boxUV(new THREE.BoxGeometry(32.6, 0.22, 5.5), 4.2, 4.2), coreMat, 0, BASE_TOP + 0.11, GZ, { cast: true });

    // arch ring stones (홍예) + jambs
    const ringMat = stdMat(0xded5c0, { roughness: 0.78 });
    const doorTex = makeDoorTexture();
    for (const a of arches) {
      const ring = put(gate, new THREE.TorusGeometry(a.r + 0.2, 0.24, 8, 24, Math.PI), ringMat, a.cx, TERR_Y + a.spring, -11.28, { cast: false });
      for (const s of [-1, 1]) put(gate, new THREE.BoxGeometry(0.48, a.spring, 0.48), ringMat, a.cx + s * (a.r + 0.2), TERR_Y + a.spring / 2, -11.28, { cast: false });
      // recessed wooden doors
      const doorMat = new THREE.MeshStandardMaterial({ map: tclone(doorTex, Math.max(1, Math.round(a.r)), 1), roughness: 0.7 });
      const door = put(gate, new THREE.PlaneGeometry(a.r * 2, a.spring + a.r), doorMat, a.cx, TERR_Y + (a.spring + a.r) / 2, -11.7, { cast: false });
      door.receiveShadow = true;
      // dark reveal around the opening (depth illusion)
      put(gate, new THREE.PlaneGeometry(a.r * 2 + 0.6, a.spring + a.r + 0.3), stdMat(0x1c1a16, { roughness: 1 }), a.cx, TERR_Y + (a.spring + a.r) / 2, -11.74, { cast: false });
    }

    // Taegeukgi flags hanging on the wall front
    const flagTex = makeTaegeukgiTexture();
    const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.75, side: THREE.DoubleSide });
    const poleMat = stdMat(0x3a3f45, { roughness: 0.5, metalness: 0.5 });
    for (const fx of [-12.1, -4.9, 4.9, 12.1]) {
      const fl = put(gate, new THREE.PlaneGeometry(2.1, 1.4), flagMat, fx, 6.85, -11.24, { cast: true });
      fl.rotation.z = (fx > 0 ? 1 : -1) * 0.02;
      put(gate, new THREE.CylinderGeometry(0.045, 0.045, 2.5, 8), poleMat, fx, 7.62, -11.3, { rz: Math.PI / 2, cast: false });
      // little golden finial
      put(gate, new THREE.SphereGeometry(0.09, 10, 8), stdMat(0xd7b257, { metalness: 0.7, roughness: 0.3 }), fx + (fx > 0 ? 1.28 : -1.28), 7.62, -11.3, { cast: false });
    }

    // patterned parapet band on the wall top (photo brick/pattern texture)
    const parMat = new THREE.MeshStandardMaterial({ map: tclone(brickPhoto, 4.6, 1), roughness: 0.85 });
    put(gate, new THREE.BoxGeometry(32.4, 1.28, 0.42), parMat, 0, BASE_TOP + 0.22 + 0.64, -11.42, { cast: true });
    // parapet top cap
    put(gate, new THREE.BoxGeometry(32.8, 0.16, 0.62), stdMat(0x596270, { roughness: 0.7 }), 0, BASE_TOP + 0.22 + 1.28 + 0.08, -11.42, { cast: true });
  }

  /* ---------- pavilion (루): columns, lattice windows, dancheong beams */
  const PAV_FZ = -12.2, PAV_BZ = -15.6, PAV_FLOOR = BASE_TOP + 0.22; // 10.22
  {
    // floor deck
    put(gate, boxUV(new THREE.BoxGeometry(28.4, 0.32, 4.4), 2, 2), stdMat(0x6f2a20, { roughness: 0.65 }), 0, PAV_FLOOR + 0.16, -13.9, { cast: true });
    const colMat = new THREE.MeshStandardMaterial({ map: tclone(woodRed, 1, 2), roughness: 0.5, metalness: 0.02 });
    const colXs = [-13.8, -9.86, -5.92, -1.98, 1.98, 5.92, 9.86, 13.8];
    const colH = 4.5, colBottom = PAV_FLOOR + 0.32;
    for (const zz of [PAV_FZ, PAV_BZ]) {
      for (const cx of colXs) {
        put(gate, new THREE.CylinderGeometry(0.30, 0.33, colH, 18), colMat, cx, colBottom + colH / 2, zz, {});
        put(gate, new THREE.CylinderGeometry(0.46, 0.5, 0.28, 18), stdMat(0xd2c9b4, { roughness: 0.8 }), cx, colBottom + 0.14, zz, {});
      }
    }
    // side columns (one bay deep on left & right, plus middle row)
    for (const cx of [-13.8, 13.8]) for (const zz of [-13.9]) {
      put(gate, new THREE.CylinderGeometry(0.30, 0.33, colH, 18), colMat, cx, colBottom + colH / 2, zz, {});
    }

    // lattice windows + red panels between the front columns
    const latMat = new THREE.MeshStandardMaterial({ map: tclone(latticePhoto, 1, 1), roughness: 0.8 });
    const redPanel = new THREE.MeshStandardMaterial({ map: tclone(woodRed, 1, 1), roughness: 0.6 });
    for (let i = 0; i < 7; i++) {
      const cx = (colXs[i] + colXs[i + 1]) / 2, bay = colXs[i + 1] - colXs[i];
      put(gate, new THREE.PlaneGeometry(bay - 0.55, 1.95), latMat, cx, colBottom + 1.35 + 0.975, PAV_FZ + 0.04, { cast: false });
      put(gate, new THREE.BoxGeometry(bay - 0.5, 1.28, 0.12), redPanel, cx, colBottom + 0.64, PAV_FZ, { cast: false });
      // window frame
      put(gate, new THREE.BoxGeometry(bay - 0.42, 0.14, 0.16), redPanel, cx, colBottom + 1.35, PAV_FZ + 0.05, { cast: false });
      put(gate, new THREE.BoxGeometry(bay - 0.42, 0.14, 0.16), redPanel, cx, colBottom + 3.30, PAV_FZ + 0.05, { cast: false });
    }

    // beams: changbang (dancheong photo) + pyeongbang (lotus photo)
    const beamY = colBottom + colH - 0.42; // 14.3
    const danMat = new THREE.MeshStandardMaterial({ map: tclone(dancheongPhoto, 6, 1), roughness: 0.82 });
    const lotusMat = new THREE.MeshStandardMaterial({ map: tclone(lotusPhoto, 8, 1), roughness: 0.82 });
    put(gate, new THREE.BoxGeometry(29.0, 0.62, 0.5), danMat, 0, beamY - 0.72, PAV_FZ, { cast: false });
    put(gate, new THREE.BoxGeometry(29.6, 0.56, 0.56), lotusMat, 0, beamY - 0.08, PAV_FZ, { cast: false });
    put(gate, new THREE.BoxGeometry(29.2, 0.62, 0.5), danMat, 0, beamY - 0.72, PAV_BZ, { cast: false });

    // bracket sets (공포) along the top
    const brkA = stdMat(0x2f5d4b, { roughness: 0.8 });
    const brkB = stdMat(0xa8412f, { roughness: 0.75 });
    const brkC = stdMat(0x2f5f8a, { roughness: 0.75 });
    for (let i = 0; i < 15; i++) {
      const bx = -13.8 + i * (27.6 / 14);
      put(gate, new THREE.BoxGeometry(0.72, 0.34, 0.62), brkA, bx, beamY + 0.42, PAV_FZ, { cast: false });
      put(gate, new THREE.BoxGeometry(0.5, 0.24, 0.7), brkB, bx, beamY + 0.2, PAV_FZ, { cast: false });
      put(gate, new THREE.BoxGeometry(0.26, 0.16, 0.76), brkC, bx, beamY + 0.56, PAV_FZ, { cast: false });
    }
    // rafter ends line under the lower eave
    put(gate, new THREE.BoxGeometry(30.0, 0.20, 0.34), stdMat(0x24443a, { roughness: 0.8 }), 0, beamY + 0.72, PAV_FZ, { cast: false });
  }

  /* ---------- lower skirt roof (부연 처마) */
  const SKIRT_Y = 14.78, ROOF_Z = -13.9;
  {
    const skirt = buildSkirtRoof({
      wOuter: 33.4, dOuter: 9.4, wInner: 26.6, dInner: 2.5, H: 1.75, lift: 0.55, droop: 0.16, sag: 0.32,
      tileMat: roofMat(2.35), hipMat: soffitMat(4, 1), sub: 26, subV: 5,
    });
    skirt.position.set(0, SKIRT_Y, ROOF_Z);
    gate.add(skirt);
    // eave fascia band (photo of round tile-ends + rafter ends)
    const eaveMat = new THREE.MeshStandardMaterial({ map: tclone(eavePhoto, 1, 1), roughness: 0.8, side: THREE.DoubleSide });
    const eaveBox = (w, t, ry, x, z) => {
      const geo = new THREE.PlaneGeometry(w, 0.66);
      const m = new THREE.Mesh(geo, eaveMat.clone());
      m.material.map = tclone(eavePhoto, Math.max(1, Math.round(w / 9.5)), 1);
      m.position.set(x, SKIRT_Y - 0.30, z); m.rotation.y = ry;
      gate.add(m);
    };
    eaveBox(33.4, 0, 0, 0, ROOF_Z + 4.7);
    eaveBox(33.4, 0, Math.PI, 0, ROOF_Z - 4.7);
    eaveBox(9.4, 0, Math.PI / 2, 16.7, ROOF_Z);
    eaveBox(9.4, 0, -Math.PI / 2, -16.7, ROOF_Z);
    // green soffit board under the eave (hides the hollow between wall and eave)
    put(gate, new THREE.BoxGeometry(27.6, 0.12, 4.2), stdMat(0x2c5245, { roughness: 0.9 }), 0, SKIRT_Y + 0.05, ROOF_Z, { cast: false });
  }

  /* ---------- upper storey + signboard 光化門 */
  const UP_BASE = SKIRT_Y + 1.72; // 16.5
  {
    const coreMat = stdMat(0x285444, { roughness: 0.85 });
    put(gate, new THREE.BoxGeometry(26.4, 2.05, 3.0), coreMat, 0, UP_BASE + 1.02, ROOF_Z, { cast: true });
    const colMat = new THREE.MeshStandardMaterial({ map: tclone(woodRed, 1, 2), roughness: 0.5 });
    for (const cx of [-12.6, -9.0, -5.4, -1.8, 1.8, 5.4, 9.0, 12.6]) {
      put(gate, new THREE.CylinderGeometry(0.24, 0.26, 2.25, 16), colMat, cx, UP_BASE + 1.05, ROOF_Z + 1.62, {});
    }
    // colourful frieze band
    const dan2 = new THREE.MeshStandardMaterial({ map: tclone(dancheongPhoto, 5.5, 1), roughness: 0.82 });
    put(gate, new THREE.BoxGeometry(26.6, 1.28, 0.26), dan2, 0, UP_BASE + 1.02, ROOF_Z + 1.5, { cast: false });
    // lattice strip below the frieze
    const latStrip = new THREE.MeshStandardMaterial({ map: tclone(latticePhoto, 7, 1), roughness: 0.8 });
    put(gate, new THREE.PlaneGeometry(26.2, 0.62), latStrip, 0, UP_BASE + 0.12, ROOF_Z + 1.66, { cast: false });

    // 光化門 signboard (photo crop — CC0)
    const signMat = new THREE.MeshStandardMaterial({ map: tclone(signPhoto, 1, 1), roughness: 0.55, metalness: 0.05 });
    const sign = put(gate, new THREE.PlaneGeometry(4.9, 1.38), signMat, 0, UP_BASE + 1.10, ROOF_Z + 1.80, { cast: false });
    // signboard frame
    put(gate, new THREE.BoxGeometry(5.05, 1.52, 0.08), stdMat(0x5a2318, { roughness: 0.6 }), 0, UP_BASE + 1.10, ROOF_Z + 1.76, { cast: false });
  }

  /* ---------- upper hip roof (main) */
  {
    const roof = buildHipRoof({
      W: 29.9, D: 8.9, RL: 15.6, H: 4.25, sag: 0.42, lift: 0.95, droop: 0.22,
      tileMat: roofMat(2.2), hipMat: soffitMat(4, 1), ridgeMat, subW: 28, subV: 12, thickness: 0.2,
    });
    roof.position.set(0, UP_BASE + 2.05, ROOF_Z); // 18.55
    gate.add(roof);
    // eave fascia band
    const eY = UP_BASE + 2.05 - 0.30, eZ = ROOF_Z;
    const mkEave = (w, ry, x, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.62), new THREE.MeshStandardMaterial({ map: tclone(eavePhoto, Math.max(1, Math.round(w / 9.5)), 1), roughness: 0.8, side: THREE.DoubleSide }));
      m.position.set(x, eY, z); m.rotation.y = ry; gate.add(m);
    };
    mkEave(29.9, 0, 0, eZ + 4.45);
    mkEave(29.9, Math.PI, 0, eZ - 4.45);
    mkEave(8.9, Math.PI / 2, 14.95, eZ);
    mkEave(8.9, -Math.PI / 2, -14.95, eZ);
    // final ridge ornaments
    for (const s of [-1, 1]) {
      const fin = put(gate, new THREE.ConeGeometry(0.28, 0.9, 5), ridgeMat, s * (15.6 / 2 + 0.55), UP_BASE + 2.05 + 4.25 + 0.62, eZ, { cast: true });
      fin.rotation.z = s * -0.5;
    }
    // closing gable board under upper eave
    put(gate, new THREE.BoxGeometry(27.2, 0.16, 3.2), stdMat(0x2c5245, { roughness: 0.9 }), 0, UP_BASE + 2.05 + 0.06, eZ, { cast: false });
  }

  /* ---------- palace wall wings (left & right of gate) */
  {
    const wallStone = new THREE.MeshStandardMaterial({ map: tclone(graniteTex, 1 / 5.2, 1 / 4.2), color: 0xd6c9b1, roughness: 0.85 });
    const wallBrick = new THREE.MeshStandardMaterial({ map: tclone(brickPhoto, 1, 1), roughness: 0.86 });
    for (const s of [-1, 1]) {
      const cx = s * (16 + 29);           // wings 58 long, from x=16 → 74
      const len = 58;
      // stone base
      const baseGeo = boxUV(new THREE.BoxGeometry(len, 4.5, 1.5), 5.2, 4.2);
      put(gate, baseGeo, wallStone, cx, 2.25, GZ, { cast: true });
      // brick / patterned band with world-scaled UV
      const bandGeo = boxUV(new THREE.BoxGeometry(len, 1.45, 1.36), 6.2, 1.45);
      put(gate, bandGeo, wallBrick, cx, 4.5 + 0.725, GZ, { cast: true });
      // tiled coping roof
      const cop = buildHipRoof({
        W: len + 0.6, D: 2.7, RL: len - 2.2, H: 0.85, sag: 0.12, lift: 0.05, droop: 0.05,
        tileMat: roofMat(len / 12), hipMat: stdMat(0x333c48, { roughness: 0.9, side: THREE.DoubleSide }), ridgeMat,
        subW: 44, subV: 3, thickness: 0.1,
      });
      cop.position.set(cx, 5.98, GZ);
      gate.add(cop);
      // pillars
      for (let k = 0; k <= 4; k++) {
        put(gate, boxUV(new THREE.BoxGeometry(1.1, 5.6, 1.7), 5.2, 4.2), wallStone, s * (16 + 8 + k * 12.2), 2.8, GZ, { cast: true });
      }
    }
  }

  /* ================================================================== STATUES */
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe0a93a, metalness: 0.88, roughness: 0.28, envMapIntensity: 1.1 });
  const goldDark = new THREE.MeshStandardMaterial({ color: 0xb9862a, metalness: 0.85, roughness: 0.35 });
  const stonePlinth = new THREE.MeshStandardMaterial({ map: tclone(graniteLight, 1 / 3.4, 1 / 3.4), roughness: 0.82 });

  // King Sejong the Great — golden seated statue on a granite pedestal
  const SEJONG = { x: -10.6, z: -1.5 };
  {
    const g = new THREE.Group(); g.position.set(SEJONG.x, 0, SEJONG.z);
    put(g, boxUV(new THREE.BoxGeometry(5.2, 0.5, 5.2), 3.4, 3.4), stonePlinth, 0, 0.25, 0);
    put(g, boxUV(new THREE.BoxGeometry(4.4, 2.2, 4.4), 3.4, 3.4), stonePlinth, 0, 1.6, 0);
    put(g, boxUV(new THREE.BoxGeometry(4.7, 0.25, 4.7), 3.4, 3.4), stonePlinth, 0, 2.8, 0);
    const sg = new THREE.Group(); sg.position.set(0, 2.92, 0); g.add(sg);
    // throne
    put(sg, new THREE.BoxGeometry(2.9, 1.15, 2.3), goldDark, 0, 0.58, -0.5);
    put(sg, new THREE.BoxGeometry(2.9, 1.5, 0.35), goldMat, 0, 1.45, -1.55);
    put(sg, new THREE.BoxGeometry(0.35, 0.9, 2.2), goldMat, -1.35, 1.35, -0.5);
    put(sg, new THREE.BoxGeometry(0.35, 0.9, 2.2), goldMat, 1.35, 1.35, -0.5);
    // robe / body (lathe silhouette, softer than a box)
    const robePts = [
      new THREE.Vector2(1.32, 0.0), new THREE.Vector2(1.26, 0.35), new THREE.Vector2(1.05, 0.85),
      new THREE.Vector2(0.86, 1.35), new THREE.Vector2(0.78, 1.75), new THREE.Vector2(0.72, 2.0),
    ];
    const robe = put(sg, new THREE.LatheGeometry(robePts, 24), goldMat, 0, 0.45, 0.05, { sx: 1.05, sz: 0.82 });
    // sleeves + hands holding a book
    put(sg, new THREE.CapsuleGeometry(0.30, 0.55, 8, 16), goldMat, -0.78, 1.55, 0.42, { rz: 0.55, rx: 0.5 });
    put(sg, new THREE.CapsuleGeometry(0.30, 0.55, 8, 16), goldMat, 0.78, 1.55, 0.42, { rz: -0.55, rx: 0.5 });
    put(sg, new THREE.BoxGeometry(1.0, 0.16, 0.62), goldMat, 0, 1.28, 0.82, { rx: 0.28 });
    put(sg, new THREE.BoxGeometry(0.46, 0.07, 0.6), goldDark, -0.02, 1.38, 0.80, { rx: 0.28 });
    // head + 익선관 (royal hat)
    put(sg, new THREE.SphereGeometry(0.42, 24, 18), goldMat, 0, 2.55, 0.1, { scale: [1, 1.08, 0.98] });
    put(sg, new THREE.SphereGeometry(0.2, 16, 12), goldMat, 0, 2.36, 0.44, { scale: [1.1, 0.8, 0.7] }); // beard
    put(sg, new THREE.CylinderGeometry(0.40, 0.44, 0.34, 20), goldMat, 0, 2.92, 0.05);
    put(sg, new THREE.SphereGeometry(0.33, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), goldMat, 0, 3.05, -0.02);
    put(sg, new THREE.BoxGeometry(0.5, 0.62, 0.26), goldMat, 0, 3.02, -0.44, { rx: 0.3 });
    for (const s of [-1, 1]) put(sg, new THREE.SphereGeometry(0.09, 10, 8), goldDark, s * 0.5, 2.94, 0.05);
    root.add(g);
  }

  // Admiral Yi Sun-sin — standing bronze figure with long sword
  const YI = { x: 10.8, z: -6.0 };
  {
    const bronze = new THREE.MeshStandardMaterial({ color: 0x4a4034, metalness: 0.72, roughness: 0.42 });
    const g = new THREE.Group(); g.position.set(YI.x, 0, YI.z);
    put(g, boxUV(new THREE.BoxGeometry(4.0, 0.5, 4.0), 3.4, 3.4), stonePlinth, 0, 0.25, 0);
    put(g, boxUV(new THREE.BoxGeometry(3.3, 2.9, 3.3), 3.4, 3.4), stonePlinth, 0, 1.95, 0);
    put(g, boxUV(new THREE.BoxGeometry(3.6, 0.25, 3.6), 3.4, 3.4), stonePlinth, 0, 3.52, 0);
    const sg = new THREE.Group(); sg.position.set(0, 3.64, 0); g.add(sg);
    // armored legs
    for (const s of [-1, 1]) {
      put(sg, new THREE.CapsuleGeometry(0.24, 1.15, 8, 14), bronze, s * 0.33, 0.85, 0, { rz: s * 0.06 });
      put(sg, new THREE.BoxGeometry(0.42, 0.2, 0.8), bronze, s * 0.36, 0.1, 0.12);
    }
    // armour skirt + torso
    put(sg, new THREE.CylinderGeometry(0.62, 0.86, 0.9, 20), bronze, 0, 1.5, 0, { sz: 0.8 });
    put(sg, new THREE.CapsuleGeometry(0.52, 0.75, 8, 18), bronze, 0, 2.42, 0, { sx: 1.08, sz: 0.82 });
    // shoulder guards
    for (const s of [-1, 1]) put(sg, new THREE.SphereGeometry(0.33, 16, 12), bronze, s * 0.66, 2.72, 0, { scale: [1, 0.7, 1] });
    // arms; right hand grips the sword
    put(sg, new THREE.CapsuleGeometry(0.19, 0.72, 8, 14), bronze, -0.76, 2.3, 0.05, { rz: -0.16 });
    put(sg, new THREE.CapsuleGeometry(0.19, 0.7, 8, 14), bronze, 0.70, 2.25, 0.16, { rz: 0.42, rx: -0.35 });
    // head + helmet
    put(sg, new THREE.SphereGeometry(0.36, 20, 16), bronze, 0, 3.25, 0.02, { scale: [1, 1.08, 0.98] });
    put(sg, new THREE.SphereGeometry(0.17, 14, 10), bronze, 0, 3.06, 0.3, { scale: [1.05, 0.75, 0.6] });
    put(sg, new THREE.CylinderGeometry(0.37, 0.42, 0.28, 20), bronze, 0, 3.56, 0);
    put(sg, new THREE.ConeGeometry(0.34, 0.42, 20), bronze, 0, 3.86, 0);
    put(sg, new THREE.SphereGeometry(0.1, 10, 8), bronze, 0, 4.1, 0);
    // long sword, point down
    put(sg, new THREE.BoxGeometry(0.15, 3.3, 0.06), bronze, 0.82, 1.55, 0.46, { rz: 0.02 });
    put(sg, new THREE.BoxGeometry(0.44, 0.1, 0.14), bronze, 0.82, 3.24, 0.46);
    put(sg, new THREE.CylinderGeometry(0.07, 0.07, 0.5, 10), bronze, 0.82, 3.52, 0.46);
    root.add(g);
  }

  /* ================================================================== MODERN CITY BACKDROP (left & right, hazy) */
  {
    const rng = mulberry32(5511);
    const winTex = [0xdfe4ea, 0xd4dbe4, 0xe2dccf, 0xcfd9e3].map((c, i) =>
      new THREE.MeshStandardMaterial({ map: makeWindowTexture({ seed: 31 + i, hue: 208 + i * 4 }), roughness: 0.55, metalness: 0.12, color: c }));
    const roofTop = stdMat(0x8f96a0, { roughness: 0.85 });
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const w = 12 + rng() * 9, d = 11 + rng() * 8, h = 13 + rng() * 13;
        const x = s * (66 + rng() * 16), z = -14 + k * 12 + rng() * 5;
        const t = winTex[Math.floor(rng() * winTex.length)].clone();
        t.map = t.map.clone(); t.map.wrapS = t.map.wrapT = THREE.RepeatWrapping;
        t.map.repeat.set(Math.max(1, Math.round(w / 4.6)), Math.max(2, Math.round(h / 10)));
        t.map.needsUpdate = true;
        const sideMat = t;
        put(root, new THREE.BoxGeometry(w, h, d), [sideMat, sideMat, roofTop, roofTop, sideMat, sideMat], x, h / 2, z, { cast: false });
        put(root, new THREE.BoxGeometry(w * 0.45, 1.1, d * 0.45), roofTop, x, h + 0.55, z, { cast: false });
      }
    }
  }

  /* ------------------------------------------------------------------ avatar */
  const avatar = createAvatar();
  const SPAWN = { x: 0, z: 30, yaw: Math.PI };
  avatar.group.position.set(SPAWN.x, 0, SPAWN.z);
  avatar.group.rotation.y = SPAWN.yaw;
  root.add(avatar.group);

  /* ------------------------------------------------------------------ world interface */
  function canStand(x, z) {
    if (x < -44 || x > 44 || z < -10.2 || z > 52) return false;
    if (Math.hypot(x - SEJONG.x, z - SEJONG.z) < 3.4) return false;
    if (Math.hypot(x - YI.x, z - YI.z) < 2.7) return false;
    return true;
  }
  function groundY() { return 0; }

  function update(t, dt, camera) {
    sky.position.copy(camera.position);
    cloudBand.mesh.position.x = camera.position.x;
    cloudBand.mesh.position.z = camera.position.z;
    cloudBand.mesh.rotation.y += dt * cloudBand.speed;
  }

  return {
    name: "seoul", scene, avatar, spawn: SPAWN, canStand, groundY, update,
    orbit: { yaw: 0.0, pitch: 0.05, dist: 11.5 },
    focus: new THREE.Vector3(0, 7.5, -14),
  };
}
