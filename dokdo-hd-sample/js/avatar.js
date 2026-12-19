// Cute high-detail 3D tour-guide avatar: rounded body, face with blinking eyes, walk / jump / wave.
import * as THREE from "../vendor/three.module.min.js";

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...opts });
}

function mk(geo, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = false;
  if (opts.rot) m.rotation.set(...opts.rot);
  if (opts.scale) m.scale.set(...opts.scale);
  return m;
}

export function createAvatar() {
  const root = new THREE.Group();
  const body = new THREE.Group();   // everything that bobs/leans
  root.add(body);

  const skin = mat(0xffd3ae, { roughness: 0.62 });
  const skinShade = mat(0xf3bd95, { roughness: 0.66 });
  const shirt = mat(0xff6f4e, { roughness: 0.7 });
  const shirtLight = mat(0xfff3e0, { roughness: 0.8 });
  const pants = mat(0x2f4f8f, { roughness: 0.8 });
  const shoe = mat(0x222c3c, { roughness: 0.55 });
  const shoeSole = mat(0xf4f1e8, { roughness: 0.7 });
  const hair = mat(0x35241c, { roughness: 0.55 });
  const pack = mat(0xf4b63f, { roughness: 0.7 });
  const packDark = mat(0xc9892a, { roughness: 0.7 });
  const hat = mat(0xf7d46a, { roughness: 0.82 });
  const hatBand = mat(0xe2553d, { roughness: 0.7 });
  const white = mat(0xffffff, { roughness: 0.35 });
  const pupil = mat(0x241a16, { roughness: 0.25 });
  const brow = mat(0x4a3327, { roughness: 0.6 });
  const blush = new THREE.MeshStandardMaterial({ color: 0xff9d8f, roughness: 0.9, transparent: true, opacity: 0.62 });
  const mouthMat = mat(0x7c332c, { roughness: 0.6 });
  const metal = mat(0x39414f, { roughness: 0.35, metalness: 0.6 });

  /* ---------------- legs */
  const makeLeg = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.86, 0);
    pivot.add(mk(new THREE.CapsuleGeometry(0.125, 0.36, 8, 16), pants, 0, -0.29, 0));
    pivot.add(mk(new THREE.SphereGeometry(0.135, 18, 12), shoe, 0, -0.70, 0.085, { scale: [1.08, 0.72, 1.5] }));
    pivot.add(mk(new THREE.BoxGeometry(0.24, 0.035, 0.4), shoeSole, 0, -0.795, 0.075, {}));
    return pivot;
  };
  const legL = makeLeg(-0.155), legR = makeLeg(0.155);
  body.add(legL, legR);

  /* ---------------- torso */
  const torso = mk(new THREE.CapsuleGeometry(0.275, 0.33, 10, 24), shirt, 0, 1.13, 0, { scale: [1, 1, 0.88] });
  body.add(torso);
  // light chest panel (t-shirt print)
  body.add(mk(new THREE.SphereGeometry(0.2, 18, 12), shirtLight, 0, 1.16, 0.115, { scale: [1, 1.05, 0.55] }));
  // belt
  body.add(mk(new THREE.CylinderGeometry(0.272, 0.28, 0.07, 24), mat(0x3a2a22, { roughness: 0.6 }), 0, 0.93, 0, { scale: [1, 1, 0.9] }));

  /* ---------------- backpack + camera */
  const bp = mk(new THREE.BoxGeometry(0.40, 0.42, 0.18), pack, 0, 1.16, -0.30);
  body.add(bp);
  body.add(mk(new THREE.BoxGeometry(0.28, 0.16, 0.06), packDark, 0, 1.03, -0.40));
  body.add(mk(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 14), packDark, 0, 1.41, -0.29, { rot: [0, 0, Math.PI / 2] }));
  // straps over the shoulders
  for (const s of [-1, 1]) {
    body.add(mk(new THREE.BoxGeometry(0.055, 0.4, 0.03), packDark, s * 0.16, 1.30, 0.235, { rot: [0.18, 0, 0] }));
    body.add(mk(new THREE.BoxGeometry(0.055, 0.42, 0.03), packDark, s * 0.16, 1.30, -0.23, { rot: [-0.2, 0, 0] }));
  }
  // little camera on the chest
  const cam = new THREE.Group(); cam.position.set(0, 1.13, 0.285);
  cam.add(mk(new THREE.BoxGeometry(0.17, 0.11, 0.07), metal, 0, 0, 0));
  cam.add(mk(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 18), mat(0x1c2029, { roughness: 0.25 }), 0, 0, 0.055, { rot: [Math.PI / 2, 0, 0] }));
  cam.add(mk(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 16), mat(0x9fd8ff, { roughness: 0.1, metalness: 0.3 }), 0, 0, 0.083, { rot: [Math.PI / 2, 0, 0] }));
  body.add(cam);
  // neck strap
  body.add(mk(new THREE.TorusGeometry(0.19, 0.016, 6, 24, Math.PI), mat(0x2a2f3a, { roughness: 0.6 }), 0, 1.36, 0.12, { rot: [0.55, 0, Math.PI] }));

  /* ---------------- arms */
  const makeArm = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.32, 0);
    pivot.add(mk(new THREE.SphereGeometry(0.105, 16, 12), shirt, 0, -0.02, 0)); // shoulder cap
    pivot.add(mk(new THREE.CapsuleGeometry(0.088, 0.27, 6, 14), shirt, 0, -0.20, 0));
    pivot.add(mk(new THREE.SphereGeometry(0.098, 16, 12), skin, 0, -0.42, 0.005));
    // cuff
    pivot.add(mk(new THREE.CylinderGeometry(0.092, 0.092, 0.045, 16), shirtLight, 0, -0.33, 0));
    return pivot;
  };
  const armL = makeArm(-0.325), armR = makeArm(0.325);
  body.add(armL, armR);

  /* ---------------- head */
  const head = new THREE.Group();
  head.position.set(0, 1.45, 0);
  body.add(head);

  const headMesh = mk(new THREE.SphereGeometry(0.30, 36, 24), skin, 0, 0.14, 0, { scale: [1, 0.97, 0.95] });
  head.add(headMesh);
  // ears
  for (const s of [-1, 1]) head.add(mk(new THREE.SphereGeometry(0.062, 14, 10), skinShade, s * 0.295, 0.13, 0, { scale: [0.55, 1, 0.8] }));

  // eyes (with blink)
  const eyes = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(s * 0.108, 0.175, 0.238);
    // white (scaled sphere sitting on the face curve)
    eg.add(mk(new THREE.SphereGeometry(0.062, 20, 14), white, 0, 0, 0, { scale: [1, 1.18, 0.5] }));
    const pu = mk(new THREE.SphereGeometry(0.042, 16, 12), pupil, 0.0, -0.004, 0.032, { scale: [1, 1.12, 0.5] });
    eg.add(pu);
    eg.add(mk(new THREE.SphereGeometry(0.016, 10, 8), white, -0.018, 0.022, 0.05));
    eg.add(mk(new THREE.SphereGeometry(0.009, 8, 6), white, 0.016, -0.016, 0.052));
    head.add(eg);
    eyes.push(eg);
    // brow
    head.add(mk(new THREE.BoxGeometry(0.085, 0.017, 0.02), brow, s * 0.11, 0.262, 0.235, { rot: [0.12, 0, s * -0.14] }));
    // blush
    head.add(mk(new THREE.SphereGeometry(0.052, 14, 10), blush, s * 0.178, 0.072, 0.188, { scale: [1.05, 0.62, 0.3] }));
  }
  // nose
  head.add(mk(new THREE.SphereGeometry(0.026, 12, 10), skinShade, 0, 0.108, 0.288, { scale: [1, 0.85, 1] }));
  // mouth (smile)
  const mouth = mk(new THREE.SphereGeometry(0.05, 16, 10), mouthMat, 0, 0.052, 0.262, { scale: [1.05, 0.42, 0.35] });
  head.add(mouth);

  // hair
  const hairCap = mk(new THREE.SphereGeometry(0.312, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, 0, 0.155, -0.012, { scale: [1, 1.0, 0.97] });
  head.add(hairCap);
  head.add(mk(new THREE.SphereGeometry(0.10, 16, 12), hair, -0.16, 0.245, 0.205, { scale: [1.25, 0.62, 0.7], rot: [0, 0, 0.35] }));
  head.add(mk(new THREE.SphereGeometry(0.11, 16, 12), hair, 0.02, 0.27, 0.215, { scale: [1.4, 0.58, 0.68], rot: [0, 0, -0.2] }));
  head.add(mk(new THREE.SphereGeometry(0.10, 16, 12), hair, 0.185, 0.235, 0.19, { scale: [1.05, 0.6, 0.66], rot: [0, 0, -0.5] }));
  for (const s of [-1, 1]) head.add(mk(new THREE.SphereGeometry(0.085, 14, 10), hair, s * 0.285, 0.10, -0.02, { scale: [0.5, 1.1, 0.9] }));

  // explorer bucket hat
  const hatG = new THREE.Group(); hatG.position.set(0, 0.365, 0); hatG.rotation.x = -0.06;
  hatG.add(mk(new THREE.SphereGeometry(0.315, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), hat, 0, 0.075, 0, { scale: [1, 0.86, 1] }));
  hatG.add(mk(new THREE.CylinderGeometry(0.315, 0.43, 0.036, 30, 1, true), hat, 0, 0.03, 0));
  hatG.add(mk(new THREE.CylinderGeometry(0.312, 0.318, 0.05, 28), hatBand, 0, 0.075, 0));
  head.add(hatG);

  /* ---------------- animation state */
  let phase = 0, blinkT = 2 + Math.random() * 2, blink = 0, waveT = 0;
  let lean = 0, bob = 0;
  root.userData.eyeRestY = 1;

  function update(dt, s) {
    const { speed = 0, grounded = true, t = 0 } = s;
    const k = Math.min(1, speed / 4.4);
    // walk cycle
    if (grounded && k > 0.02) phase += dt * (7.4 + k * 5.2);
    const sw = Math.sin(phase), cw = Math.cos(phase);

    // smooth lean + bob
    const targetLean = grounded ? 0.10 * k : -0.06;
    lean += (targetLean - lean) * Math.min(1, dt * 10);
    body.rotation.x = lean;
    bob += ((grounded ? Math.abs(cw) * 0.045 * k : 0) - bob) * Math.min(1, dt * 14);

    if (grounded) {
      legL.rotation.x = sw * 0.72 * k;
      legR.rotation.x = -sw * 0.72 * k;
      armL.rotation.x = -sw * 0.62 * k;
      armR.rotation.x = sw * 0.62 * k;
      armL.rotation.z = -0.07 - 0.02 * Math.sin(t * 2.1);
      armR.rotation.z = 0.07 + 0.02 * Math.sin(t * 2.1);
      body.position.y = bob;
      head.rotation.x = 0.03 * k;
      head.rotation.y = Math.sin(phase) * 0.04 * k;
    } else {
      // airborne pose
      legL.rotation.x += (-0.55 - legL.rotation.x) * Math.min(1, dt * 10);
      legR.rotation.x += (0.35 - legR.rotation.x) * Math.min(1, dt * 10);
      armL.rotation.x += (0 - armL.rotation.x) * Math.min(1, dt * 10);
      armR.rotation.x += (0 - armR.rotation.x) * Math.min(1, dt * 10);
      armL.rotation.z += (-1.25 - armL.rotation.z) * Math.min(1, dt * 10);
      armR.rotation.z += (1.25 - armR.rotation.z) * Math.min(1, dt * 10);
      body.position.y += (0 - body.position.y) * Math.min(1, dt * 12);
      head.rotation.x = -0.1;
      head.rotation.y = 0;
    }

    // wave (right arm)
    if (waveT > 0) {
      waveT -= dt;
      const w = Math.min(1, (2.4 - waveT) * 6) * Math.min(1, waveT * 6);
      armR.rotation.x = 0;
      armR.rotation.z = 0.07 + (2.25 + Math.sin(t * 11) * 0.32 - 0.07) * w;
      armL.rotation.z = -0.07 - 0.25 * w;
      head.rotation.z = 0.08 * w;
    } else {
      head.rotation.z += (0 - head.rotation.z) * Math.min(1, dt * 8);
    }

    // idle breathing
    const breathe = 1 + Math.sin(t * 2.2) * 0.012 * (1 - k);
    torso.scale.y = breathe;
    torso.scale.z = 0.88 * breathe;

    // blink
    blinkT -= dt;
    if (blinkT <= 0) { blink = 1; blinkT = 2.2 + Math.random() * 3.0; }
    if (blink > 0) blink = Math.max(0, blink - dt * 8.5);
    const eyeScale = 1 - Math.sin(Math.min(1, blink) * Math.PI) * 0.92;
    for (const eg of eyes) eg.scale.y = eyeScale;

    // happy mouth when waving/moving
    mouth.scale.y = 0.42 + (waveT > 0 ? 0.22 : 0) + k * 0.06;
  }

  function triggerWave() { waveT = 2.4; }
  function jumpPose() { /* handled by airborne state */ }

  return { group: root, update, triggerWave, jumpPose };
}
