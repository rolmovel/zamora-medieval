import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { crearMateriales } from './materiales.js';
import { construirMundo, AGUA_Y } from './mundo.js';
import { Jugador } from './jugador.js';
import { cargarDatos } from './terreno.js';
import { clamp } from './util.js';

window.__ZAMORA_ERRORS = [];
window.addEventListener('error', (e) => window.__ZAMORA_ERRORS.push(String(e.message || e.error)));
window.addEventListener('unhandledrejection', (e) => window.__ZAMORA_ERRORS.push(String(e.reason)));

const GX = { v: 1 };
const canvas = document.getElementById('juego');
const hudObjetivo = document.getElementById('objetivo');
const hudGX = document.getElementById('estadoGX');
const hudVuelo = document.getElementById('estadoVuelo');
const botonGX = document.getElementById('botonGX');
const botonVuelo = document.getElementById('botonVuelo');
const subirVuelo = document.getElementById('subirVuelo');
const bajarVuelo = document.getElementById('bajarVuelo');
const cargando = document.getElementById('cargando');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9eb0bd, 0.00155);
const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.08, 1800);

const sunDir = new THREE.Vector3(-0.46, 0.62, 0.38).normalize();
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
      vec3 horizon = vec3(0.98, 0.69, 0.43);
      vec3 middle = vec3(0.50, 0.68, 0.86);
      vec3 zenith = vec3(0.13, 0.31, 0.61);
      vec3 col = mix(horizon, middle, smoothstep(0.0, 0.28, h));
      col = mix(col, zenith, smoothstep(0.25, 0.95, h));
      float sun = max(dot(d, normalize(sunDir)), 0.0);
      col += vec3(1.0,0.62,0.28) * pow(sun, 240.0) * 6.0;
      col += vec3(1.0,0.72,0.42) * pow(sun, 8.0) * 0.25;
      gl_FragColor = vec4(col, 1.0);
    }`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 18), skyMat);
sky.frustumCulled = false;
scene.add(sky);

const hemi = new THREE.HemisphereLight(0xc9dcff, 0x58432e, 0.62);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffca8f, 3.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -130;
sun.shadow.camera.right = 130;
sun.shadow.camera.top = 130;
sun.shadow.camera.bottom = -130;
sun.shadow.camera.near = 5;
sun.shadow.camera.far = 310;
sun.shadow.bias = -0.00028;
sun.shadow.normalBias = 0.025;
scene.add(sun, sun.target);

let composer, ssaoPass, bloomPass, gradePass;
let reflector, aguaSimple, rippleMat;
let mundo, jugador, materiales;
let ready = false;
let lastTime = performance.now();

function renderFrame() {
  renderer.info.reset();
  if (GX.v) composer.render();
  else renderer.render(scene, camera);
}

function gpuName() {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  } catch {
    return 'desconocida';
  }
}

function actualizarGX() {
  if (!mundo) return;
  reflector.visible = GX.v === 1;
  aguaSimple.visible = true;
  rippleMat.uniforms.intensidad.value = GX.v ? 1.0 : 0.35;
  sun.castShadow = GX.v === 1;
  scene.fog.density = GX.v ? 0.00155 : 0.00035;
  hudGX.textContent = `GX=${GX.v} · midiendo…`;
  botonGX.textContent = `GX ${GX.v ? 'ON' : 'OFF'} (G)`;
  setTimeout(() => medir(8, 4), 40);
}
function alternarGX() { GX.v = GX.v ? 0 : 1; actualizarGX(); }

function actualizarVuelo() {
  if (!jugador) return;
  const aterrando = !!jugador.landing;
  const activo = jugador.flying;
  hudVuelo.textContent = aterrando
    ? 'ATERRIZANDO · buscando suelo libre'
    : activo
      ? 'VUELO ON · WASD/flechas sigue la mirada · Espacio sube · C o Ctrl baja · Shift boost · F aterriza'
      : 'VUELO OFF · pulsa F para volar';
  botonVuelo.textContent = `${activo || aterrando ? 'VUELO ON' : 'VUELO OFF'} (F)`;
  botonVuelo.classList.toggle('activo', activo || aterrando);
}

function configurarControlesVuelo() {
  document.body.classList.toggle('tactil', jugador.esTactil());
  botonVuelo.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    jugador.toggleFlight();
  });
  const hold = (el, direction) => {
    const start = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.pointerId !== undefined && el.setPointerCapture) el.setPointerCapture(e.pointerId);
      jugador.setVerticalTouch(direction, true);
    };
    const end = (e) => {
      e.preventDefault();
      e.stopPropagation();
      jugador.setVerticalTouch(direction, false);
    };
    el.addEventListener('pointerdown', start);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  hold(subirVuelo, 'up');
  hold(bajarVuelo, 'down');
}

function configurarPostproceso() {
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  ssaoPass = new SSAOPass(scene, camera, window.innerWidth, window.innerHeight, 16);
  ssaoPass.kernelRadius = 0.65;
  ssaoPass.minDistance = 0.0008;
  ssaoPass.maxDistance = 0.07;
  composer.addPass(ssaoPass);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.27, 0.32, 0.9);
  composer.addPass(bloomPass);
  const GradeShader = {
    uniforms: { tDiffuse: { value: null }, saturacion: { value: 1.08 }, calidez: { value: 0.028 }, vineta: { value: 0.17 } },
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
  gradePass = new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());
}

function configurarAgua() {
  reflector = new Reflector(mundo.waterGeometry, {
    textureWidth: 640,
    textureHeight: 360,
    color: 0x87b6c8,
    clipBias: 0.004
  });
  reflector.rotation.x = Math.PI / 2;
  reflector.position.y = AGUA_Y;
  scene.add(reflector);

  aguaSimple = new THREE.Mesh(mundo.waterGeometry.clone(), materiales.aguaSimple);
  aguaSimple.rotation.x = Math.PI / 2;
  aguaSimple.position.y = AGUA_Y + 0.018;
  aguaSimple.receiveShadow = true;
  scene.add(aguaSimple);

  rippleMat = new THREE.ShaderMaterial({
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
        p.z += sin(uv.y*95.0 + time*1.8) * 0.018 + sin(uv.x*35.0 - time*1.2) * 0.012;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float time;
      uniform float intensidad;
      void main(){
        float a = sin(vUv.y*150.0 + time*2.1 + sin(vUv.x*35.0)) * sin(vUv.x*80.0 - time*1.55);
        float glint = smoothstep(0.78, 1.0, a) * 0.28 + 0.035;
        gl_FragColor = vec4(0.62, 0.86, 0.92, glint * intensidad);
      }`
  });
  const ripples = new THREE.Mesh(mundo.waterGeometry.clone(), rippleMat);
  ripples.rotation.x = Math.PI / 2;
  ripples.position.y = AGUA_Y + 0.035;
  scene.add(ripples);
}

function updateSun() {
  const p = jugador ? jugador.pos : camera.position;
  sun.target.position.set(p.x, p.y - 1.5, p.z);
  sun.position.copy(sun.target.position).addScaledVector(sunDir, 145);
  sun.target.updateMatrixWorld();
}

function medir(frames = 12, warmup = 5) {
  const gl = renderer.getContext();
  const px = new Uint8Array(4);
  for (let i = 0; i < warmup; i++) renderFrame();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) {
    renderFrame();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }
  const total = performance.now() - t0;
  const avgMs = Number((total / frames).toFixed(2));
  const drawCalls = renderer.info.render.calls;
  hudGX.textContent = `GX=${GX.v} · ${avgMs.toFixed(2)} ms · ${drawCalls} llamadas`;
  return {
    avgMs,
    frames,
    warmup,
    drawCalls,
    triangles: renderer.info.render.triangles,
    width: canvas.width,
    height: canvas.height,
    gx: GX.v
  };
}

async function init() {
  cargando.textContent = 'Descargando y montando Zamora real…';
  const { mapa, terreno } = await cargarDatos();
  materiales = crearMateriales();
  cargando.textContent = 'Extruyendo casas catastrales y trazando calles…';
  await new Promise((r) => setTimeout(r, 20));
  mundo = construirMundo(scene, materiales, mapa, terreno);
  configurarAgua();
  configurarPostproceso();
  jugador = new Jugador(camera, canvas, mundo.collision, terreno, mundo.bridge);
  jugador.onFlightChange = actualizarVuelo;
  const s0 = mundo.sitios.puente_catedral;
  jugador.teleport(s0.x, s0.z, 0, 0.08);
  updateSun();

  botonGX.addEventListener('click', (e) => { e.stopPropagation(); alternarGX(); });
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyG') alternarGX(); });
  configurarControlesVuelo();
  actualizarVuelo();
  actualizarGX();

  hudObjetivo.textContent = 'Zamora real: cruza el Puente de Piedra hacia la catedral y el castillo · WASD/ratón · F vuelo · G alterna GX';
  cargando.style.display = 'none';
  ready = true;
  window.ZAMORA_LOADED = true;

  window.ZAMORA = {
    sitios: Object.keys(mundo.sitios),
    stats: mundo.stats,
    setGX(v) { GX.v = v ? 1 : 0; actualizarGX(); },
    teleportSitio(nombre) {
      const s = mundo.sitios[nombre];
      if (!s) return false;
      jugador.teleport(s.x, s.z, s.yaw, s.pitch);
      updateSun();
      return true;
    },
    teleport(x, z, yaw = 0, pitch = 0) { jugador.teleport(x, z, yaw, pitch); updateSun(); },
    setView(yaw, pitch) { jugador.yaw = yaw; jugador.pitch = clamp(pitch, -1.35, 1.35); },
    setFlight(v) { jugador.toggleFlight(v); updateSun(); },
    toggleFlight() { jugador.toggleFlight(); updateSun(); },
    measureFrames: medir,
    info() {
      return {
        ready,
        errors: window.__ZAMORA_ERRORS,
        gpu: gpuName(),
        gx: GX.v,
        player: { x: jugador.pos.x, y: jugador.pos.y, z: jugador.pos.z, yaw: jugador.yaw, pitch: jugador.pitch, flying: jugador.flying, landing: !!jugador.landing },
        resolution: { width: canvas.width, height: canvas.height },
        stats: mundo.stats,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles
      };
    },
    simularRecorrido(wps) {
      const result = [];
      let success = true;
      for (const [x, z] of wps) {
        const blocked = jugador.bloqueado(x, z);
        result.push({ x, z, blocked });
        if (blocked) success = false;
      }
      return { success, result };
    }
  };

  requestAnimationFrame(frame);
}

function frame(t) {
  const dt = Math.min(0.05, (t - lastTime) / 1000 || 0.016);
  lastTime = t;
  if (jugador) jugador.update(dt);
  if (rippleMat) rippleMat.uniforms.time.value = t / 1000;
  sky.position.copy(camera.position);
  updateSun();
  renderFrame();
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  if (ssaoPass) ssaoPass.setSize(window.innerWidth, window.innerHeight);
});

init().catch((e) => {
  console.error(e);
  window.__ZAMORA_ERRORS.push(String(e && e.stack || e));
  cargando.textContent = 'No se pudo cargar Zamora: ' + (e && e.message || e);
  hudObjetivo.textContent = 'Error de carga. Revisa la consola y la conexión con el CDN o los datos.';
});
