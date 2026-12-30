import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { crearMateriales } from './materiales.js';
import { construirMundo } from './mundo.js';
import { Jugador } from './jugador.js';
import { AGUA_Y, PUENTE_Y, SEMILLA, mulberry32, clamp } from './util.js';

window.__ZAMORA_ERRORS = [];
window.addEventListener('error', (e) => window.__ZAMORA_ERRORS.push(String(e.message || e.error)));
window.addEventListener('unhandledrejection', (e) => window.__ZAMORA_ERRORS.push(String(e.reason)));

const GX = { v: 1 };
const canvas = document.getElementById('juego');
const hudObjetivo = document.getElementById('objetivo');
const hudGX = document.getElementById('estadoGX');
const botonGX = document.getElementById('botonGX');
const ayuda = document.getElementById('ayuda');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x91a8bb, 0.0065);

const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.08, 520);
camera.position.set(0, PUENTE_Y + 1.62, 79);

// Cielo procedural visible y entorno PMREM horneado al arrancar.
const sunDir = new THREE.Vector3(-0.48, 0.62, 0.34).normalize();
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: { sunDir: { value: sunDir } },
  vertexShader: `
    varying vec3 vWorld;
    void main(){
      vec4 w = modelMatrix * vec4(position,1.0);
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `
    varying vec3 vWorld;
    uniform vec3 sunDir;
    void main(){
      vec3 d = normalize(vWorld);
      float h = clamp(d.y, -0.08, 1.0);
      vec3 horizon = vec3(1.00, 0.67, 0.38);
      vec3 middle = vec3(0.48, 0.68, 0.88);
      vec3 zenith = vec3(0.12, 0.30, 0.62);
      vec3 col = mix(horizon, middle, smoothstep(0.0, 0.28, h));
      col = mix(col, zenith, smoothstep(0.25, 0.95, h));
      float sun = max(dot(d, normalize(sunDir)), 0.0);
      col += vec3(1.0,0.62,0.28) * pow(sun, 220.0) * 7.0;
      col += vec3(1.0,0.72,0.42) * pow(sun, 9.0) * 0.28;
      gl_FragColor = vec4(col, 1.0);
    }`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(430, 32, 18), skyMat);
sky.frustumCulled = false;
scene.add(sky);

const pmrem = new THREE.PMREMGenerator(renderer);
const skyScene = new THREE.Scene();
skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat));
scene.environment = pmrem.fromScene(skyScene, 0).texture;
pmrem.dispose();

// Luz principal y ambiente: tarde cálida, sombra fría.
const hemi = new THREE.HemisphereLight(0xc7dcff, 0x5b412b, 0.58);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc98c, 3.35);
sun.position.copy(sunDir).multiplyScalar(120);
sun.target.position.set(0, 5, -18);
scene.add(sun, sun.target);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -105;
sun.shadow.camera.right = 105;
sun.shadow.camera.top = 105;
sun.shadow.camera.bottom = -105;
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 230;
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.025;

const materiales = crearMateriales();
const mundo = construirMundo(scene, materiales);
const jugador = new Jugador(camera, canvas, mundo.colliders);

// Duero: reflejo planar real con GX=1, lámina simple con GX=0, y ondas procedurales encima.
const waterGeo = new THREE.PlaneGeometry(260, 43, 32, 8);
const reflector = new Reflector(waterGeo, {
  textureWidth: 480,
  textureHeight: 270,
  color: 0x769ca8,
  clipBias: 0.004
});
reflector.rotation.x = -Math.PI / 2;
reflector.position.set(0, AGUA_Y, 47);
scene.add(reflector);

const aguaSimple = new THREE.Mesh(waterGeo.clone(), materiales.aguaSimple);
aguaSimple.rotation.x = -Math.PI / 2;
aguaSimple.position.set(0, AGUA_Y, 47);
aguaSimple.receiveShadow = true;
scene.add(aguaSimple);

const rippleMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { time: { value: 0 }, intensidad: { value: 1 } },
  vertexShader: `
    varying vec2 vUv;
    uniform float time;
    void main(){
      vUv = uv;
      vec3 p = position;
      p.z += sin(uv.x*70.0 + time*1.8) * 0.025 + sin(uv.y*45.0 - time*1.25) * 0.018;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
    }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform float time;
    uniform float intensidad;
    void main(){
      float a = sin(vUv.x*95.0 + time*2.0 + sin(vUv.y*28.0)) * sin(vUv.y*70.0 - time*1.6);
      float glint = smoothstep(0.82, 1.0, a) * 0.32 + 0.045;
      gl_FragColor = vec4(0.62, 0.86, 0.92, glint * intensidad);
    }`
});
const ripples = new THREE.Mesh(new THREE.PlaneGeometry(260, 43, 96, 20), rippleMat);
ripples.rotation.x = -Math.PI / 2;
ripples.position.set(0, AGUA_Y + 0.025, 47);
scene.add(ripples);

// Haces volumétricos sencillos y polvo cerca del recorrido: solo GX=1.
const volumetricGroup = new THREE.Group();
function gradientTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255,220,155,0.34)');
  g.addColorStop(0.45, 'rgba(255,205,135,0.12)');
  g.addColorStop(1, 'rgba(255,205,135,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  ctx.globalCompositeOperation = 'destination-in';
  const side = ctx.createLinearGradient(0, 0, 64, 0);
  side.addColorStop(0, 'rgba(0,0,0,0)');
  side.addColorStop(0.25, 'rgba(0,0,0,1)');
  side.addColorStop(0.75, 'rgba(0,0,0,1)');
  side.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, 64, 256);
  ctx.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const beamTex = gradientTexture();
function addBeam(x, y, z, w, h, ry, rz) {
  const mat = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0.32 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(0.18, ry, rz);
  volumetricGroup.add(m);
}
addBeam(0, 9, 2.2, 8, 16, 0.45, -0.45);
addBeam(11, 12, -45, 10, 20, -0.35, -0.55);
addBeam(-4, 9, -26, 7, 16, 0.15, -0.5);
const dustGeo = new THREE.BufferGeometry();
const dustPos = [];
const dustRand = mulberry32(SEMILLA + 1777);
for (let i = 0; i < 180; i++) {
  const zone = i % 3;
  const cx = zone === 0 ? 0 : (zone === 1 ? 10 : -3);
  const cz = zone === 0 ? 1 : (zone === 1 ? -45 : -27);
  dustPos.push(cx + (dustRand() - 0.5) * 8, 4 + dustRand() * 7, cz + (dustRand() - 0.5) * 10);
}
dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffd9a0, size: 0.055, transparent: true, opacity: 0.42, depthWrite: false }));
volumetricGroup.add(dust);
scene.add(volumetricGroup);

// Postprocesado GX: SSAO + bloom + gradación/viñeta. GX=0 evita el composer por completo.
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType }));
composer.addPass(new RenderPass(scene, camera));
const ssaoPass = new SSAOPass(scene, camera, window.innerWidth, window.innerHeight, 16);
ssaoPass.kernelRadius = 0.72;
ssaoPass.minDistance = 0.0008;
ssaoPass.maxDistance = 0.075;
composer.addPass(ssaoPass);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.38, 0.34, 0.86);
composer.addPass(bloomPass);
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    saturacion: { value: 1.1 },
    calidez: { value: 0.035 },
    vineta: { value: 0.22 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float saturacion;
    uniform float calidez;
    uniform float vineta;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float lum = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      c.rgb = mix(vec3(lum), c.rgb, saturacion);
      c.rgb += vec3(calidez, calidez*0.35, -calidez*0.55) * (1.0-lum);
      vec2 q = vUv - 0.5;
      c.rgb *= 1.0 - vineta * smoothstep(0.28, 0.72, dot(q,q)*1.7);
      gl_FragColor = c;
    }`
};
const gradePass = new ShaderPass(GradeShader);
composer.addPass(gradePass);
composer.addPass(new OutputPass());

function actualizarGX() {
  reflector.visible = GX.v === 1;
  aguaSimple.visible = GX.v === 0;
  volumetricGroup.visible = GX.v === 1;
  rippleMat.uniforms.intensidad.value = GX.v ? 1.0 : 0.42;
  hudGX.textContent = `GX=${GX.v} · ${GX.v ? 'SSAO+bloom+reflejo+volumétrica' : 'imagen base directa'}`;
  botonGX.textContent = `GX ${GX.v ? 'ON' : 'OFF'} (G)`;
}
function alternarGX() { GX.v = GX.v ? 0 : 1; actualizarGX(); }
botonGX.addEventListener('click', (e) => { e.stopPropagation(); alternarGX(); });
window.addEventListener('keydown', (e) => { if (e.code === 'KeyG') alternarGX(); });
actualizarGX();

// Objetivo lineal siempre visible.
let objetivoIndex = 0;
function actualizarObjetivo() {
  if (objetivoIndex >= mundo.objetivos.length) {
    hudObjetivo.textContent = 'Recorrido completado: explora libremente Zamora';
    return;
  }
  const o = mundo.objetivos[objetivoIndex];
  const d = Math.hypot(jugador.pos.x - o.x, jugador.pos.z - o.z);
  if (d < o.r) {
    objetivoIndex++;
    actualizarObjetivo();
  } else {
    hudObjetivo.textContent = `${objetivoIndex + 1}/${mundo.objetivos.length} · ${o.texto}`;
  }
}
actualizarObjetivo();

function renderFrame() {
  renderer.info.reset();
  if (GX.v === 1) composer.render();
  else renderer.render(scene, camera);
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
}
window.addEventListener('resize', resize);

const clock = new THREE.Clock();
let framesPresented = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  jugador.update(dt);
  actualizarObjetivo();
  rippleMat.uniforms.time.value += dt;
  dust.rotation.y += dt * 0.012;
  renderFrame();
  framesPresented++;
}
animate();

function gpuName() {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  if (ext) return gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
  return gl.getParameter(gl.RENDERER) || 'desconocida';
}

function measureFrames(count = 12, warmup = 4) {
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  for (let i = 0; i < warmup; i++) {
    renderFrame();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }
  const times = [];
  for (let i = 0; i < count; i++) {
    const t0 = performance.now();
    renderFrame();
    // Fuerza la espera a la GPU/cola de comandos; no es un framerate de VSYNC.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    times.push(performance.now() - t0);
  }
  const sorted = [...times].sort((a, b) => a - b);
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  return {
    avgMs: Number(avg.toFixed(2)),
    medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(2)),
    minMs: Number(sorted[0].toFixed(2)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(2)),
    frames: count,
    warmup,
    method: 'media de renders consecutivos; tras cada render se ejecuta gl.readPixels(1x1) para esperar a la GPU/cola WebGL. Incluye CPU JS + serialización GPU, no compositor ni VSYNC.',
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    gx: GX.v,
    width: renderer.domElement.width,
    height: renderer.domElement.height,
    gpu: gpuName()
  };
}

const sitios = {
  puente_catedral: { pos: [0, 64], target: [18, 18, -62], label: 'Puente mirando a la catedral' },
  calle_casco: { pos: [0, -16], target: [4, 8, -42], label: 'Calle empedrada del casco' },
  puerta_muralla: { pos: [0, 24], target: [0, 9, 2], label: 'Puerta de la muralla' },
  castillo: { pos: [24, -36], target: [-49, 9, -58], lift: 18, label: 'Castillo romboidal desde vista elevada de la muralla' },
  plaza_catedral: { pos: [18, -25], target: [18, 15, -59], label: 'Plaza y catedral' },
  rio_duero: { pos: [-18, 66], target: [5, 3, 38], label: 'Vista del Duero y arcos' }
};

function teleportSitio(nombre) {
  const s = sitios[nombre];
  if (!s) throw new Error(`Sitio desconocido: ${nombre}`);
  const [x, z] = s.pos;
  jugador.teleport(x, z, 0, 0, 0);
  const eyeY = jugador.pos.y;
  const dx = s.target[0] - x;
  const dz = s.target[2] - z;
  const dy = s.target[1] - eyeY;
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));
  jugador.teleport(x, z, yaw, clamp(pitch, -1.2, 1.2), s.lift || 0);
  return { nombre, label: s.label, x, z, yaw, pitch };
}


function simularRecorrido(waypoints, maxSecondsPerLeg = 35) {
  jugador.teleport(0, 79, 0, 0);
  jugador.keys.add('KeyW');
  const legs = [];
  let success = true;
  for (const [tx, tz] of waypoints) {
    let reached = false;
    let lastD = Infinity;
    let still = 0;
    const maxSteps = Math.round(maxSecondsPerLeg * 60);
    let steps = 0;
    for (; steps < maxSteps; steps++) {
      const dx = tx - jugador.pos.x;
      const dz = tz - jugador.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.15) { reached = true; break; }
      jugador.yaw = Math.atan2(-dx, -dz);
      jugador.update(1 / 60);
      if (lastD - d < 0.003) still++;
      else still = 0;
      lastD = d;
      if (still > 180) break;
    }
    const d = Math.hypot(tx - jugador.pos.x, tz - jugador.pos.z);
    legs.push({ target: [tx, tz], reached, distance: Number(d.toFixed(2)), seconds: Number((steps / 60).toFixed(2)), position: [Number(jugador.pos.x.toFixed(2)), Number(jugador.pos.z.toFixed(2))] });
    if (!reached) { success = false; break; }
  }
  jugador.keys.delete('KeyW');
  return { success, legs, final: { x: jugador.pos.x, y: jugador.pos.y, z: jugador.pos.z }, method: 'simulación síncrona a 60 pasos/s usando exactamente Jugador.update, su cápsula y los mismos colisionadores' };
}

window.ZAMORA = {
  GX,
  sitios: Object.keys(sitios),
  teleportSitio,
  setGX(v) { GX.v = v ? 1 : 0; actualizarGX(); },
  toggleGX: alternarGX,
  measureFrames,
  simularRecorrido,
  info() {
    return {
      ready: framesPresented > 4,
      framesPresented,
      gpu: gpuName(),
      errors: window.__ZAMORA_ERRORS,
      player: { x: jugador.pos.x, y: jugador.pos.y, z: jugador.pos.z },
      renderer: {
        width: renderer.domElement.width,
        height: renderer.domElement.height,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles
      }
    };
  }
};

if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
  ayuda.textContent = 'Táctil: arrastra a la izquierda para andar y a la derecha para mirar · G alterna GX';
}
