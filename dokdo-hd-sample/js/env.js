// Atmosphere helpers: procedural sky dome, photo cloud band, photo horizon backdrop, PMREM environment.
import * as THREE from "../vendor/three.module.min.js";

/* ------------------------------------------------------------------ sky dome */

export function createSkyDome({
  radius = 900, top = [0.16, 0.42, 0.82], mid = [0.42, 0.68, 0.93], horizon = [0.80, 0.90, 0.98],
  ground = [0.55, 0.62, 0.68], sunDir = [0.4, 0.55, -0.35], sunColor = [1.0, 0.93, 0.75],
} = {}) {
  const geo = new THREE.SphereGeometry(radius, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Vector3(...top) },
      uMid: { value: new THREE.Vector3(...mid) },
      uHorizon: { value: new THREE.Vector3(...horizon) },
      uGround: { value: new THREE.Vector3(...ground) },
      uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
      uSunColor: { value: new THREE.Vector3(...sunColor) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uMid, uHorizon, uGround, uSunDir, uSunColor;
      varying vec3 vDir;
      void main(){
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.22, h));
        col = mix(col, uTop, smoothstep(0.20, 0.85, h));
        col = mix(col, uGround, 1.0 - smoothstep(-0.12, 0.0, h));
        float sd = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(sd, 1200.0) * 2.2 + pow(sd, 60.0) * 0.35 + pow(sd, 6.0) * 0.10);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  return mesh;
}

/* ------------------------------------------------------------------ photo cloud band (360°) */

export function createCloudBand({
  texture, radius = 460, height = 300, baseY = 6, opacity = 0.92, repeatX = 2,
  bottomFade = 0.30, topFade = 0.28, tint = [1, 1, 1], speed = 0.0016,
} = {}) {
  texture.wrapS = THREE.MirroredRepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  const geo = new THREE.CylinderGeometry(radius, radius, height, 64, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    uniforms: {
      map: { value: texture },
      uHeight: { value: height },
      uOpacity: { value: opacity },
      uBottomFade: { value: bottomFade },
      uTopFade: { value: topFade },
      uTint: { value: new THREE.Vector3(...tint) },
      uRepeatX: { value: repeatX },
    },
    vertexShader: /* glsl */`
      uniform float uHeight;
      varying vec2 vUv; varying float vY;
      void main(){
        vUv = uv;
        vY = position.y / uHeight + 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float uOpacity, uBottomFade, uTopFade, uRepeatX;
      uniform vec3 uTint;
      varying vec2 vUv; varying float vY;
      void main(){
        vec3 c = texture2D(map, vec2(vUv.x * uRepeatX, vUv.y)).rgb * uTint;
        float a = smoothstep(0.0, uBottomFade, vY) * (1.0 - smoothstep(1.0 - uTopFade, 1.0, vY)) * uOpacity;
        gl_FragColor = vec4(c, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = baseY + height / 2;
  mesh.renderOrder = -90;
  mesh.frustumCulled = false;
  return { mesh, mat, speed };
}

/* ------------------------------------------------------------------ photo horizon backdrop (cylinder segment) */

export function createPhotoBackdrop({
  texture, radius = 120, height = 95, thetaCenterDeg = 180, thetaLenDeg = 100, bottomY = -2,
  opacity = 1.0, haze = [0.80, 0.88, 0.96], hazeAmt = 0.16,
  fadeBottom = 0.10, fadeTop = 0.05, fadeSides = 0.10,
  flipU = true, brightness = 1.0,
} = {}) {
  const thetaLen = THREE.MathUtils.degToRad(thetaLenDeg);
  const thetaStart = THREE.MathUtils.degToRad(thetaCenterDeg) - thetaLen / 2;
  const geo = new THREE.CylinderGeometry(radius, radius, height, 72, 1, true, thetaStart, thetaLen);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    uniforms: {
      map: { value: texture },
      uHaze: { value: new THREE.Vector3(...haze) },
      uHazeAmt: { value: hazeAmt },
      uOpacity: { value: opacity },
      uFadeB: { value: fadeBottom },
      uFadeT: { value: fadeTop },
      uFadeS: { value: fadeSides },
      uFlip: { value: flipU ? 1.0 : 0.0 },
      uBright: { value: brightness },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform vec3 uHaze; uniform float uHazeAmt, uOpacity, uFadeB, uFadeT, uFadeS, uFlip, uBright;
      varying vec2 vUv;
      void main(){
        vec2 uvx = vec2(mix(vUv.x, 1.0 - vUv.x, uFlip), vUv.y);
        vec3 c = texture2D(map, uvx).rgb * uBright;
        c = mix(c, uHaze, uHazeAmt);
        float a = uOpacity;
        a *= smoothstep(0.0, uFadeB, vUv.y);
        a *= 1.0 - smoothstep(1.0 - uFadeT, 1.0, vUv.y);
        a *= smoothstep(0.0, uFadeS, vUv.x) * (1.0 - smoothstep(1.0 - uFadeS, 1.0, vUv.x));
        gl_FragColor = vec4(c, a);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = bottomY + height / 2;
  mesh.renderOrder = -80;
  mesh.frustumCulled = false;
  return { mesh, mat };
}

/* ------------------------------------------------------------------ PMREM environment from the sky */

export function buildEnvironment(renderer, {
  top, mid, horizon, ground = [0.42, 0.45, 0.42], sunDir = [0.4, 0.55, -0.35], sunColor = [1.0, 0.93, 0.75],
  groundColor = 0x8a8f8a,
} = {}) {
  const envScene = new THREE.Scene();
  const sky = createSkyDome({ radius: 50, top, mid, horizon, ground, sunDir, sunColor });
  envScene.add(sky);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(40, 32),
    new THREE.MeshBasicMaterial({ color: groundColor })
  );
  floor.rotation.x = -Math.PI / 2; floor.position.y = -1.2;
  envScene.add(floor);
  // a bright sun blob so glossy surfaces get a crisp highlight
  const sd = new THREE.Vector3(...sunDir).normalize();
  const sun = new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff6dc }));
  sun.position.copy(sd.clone().multiplyScalar(34));
  envScene.add(sun);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  sky.geometry.dispose(); sky.material.dispose();
  return rt.texture;
}

/* ------------------------------------------------------------------ lights */

export function createSunAndHemisphere(scene, {
  sunDir = [0.4, 0.55, -0.35], sunColor = 0xfff1d6, sunIntensity = 2.6,
  hemiSky = 0xbfe0ff, hemiGround = 0x9c8f7a, hemiIntensity = 0.9,
  shadowSize = 2048, shadowRange = 60, shadowFar = 140,
} = {}) {
  const d = new THREE.Vector3(...sunDir).normalize();
  const sun = new THREE.DirectionalLight(sunColor, sunIntensity);
  sun.position.copy(d.clone().multiplyScalar(70));
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const cam = sun.shadow.camera;
  cam.left = -shadowRange; cam.right = shadowRange; cam.top = shadowRange; cam.bottom = -shadowRange;
  cam.near = 1; cam.far = shadowFar;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, hemiIntensity);
  scene.add(hemi);
  return { sun, hemi };
}
