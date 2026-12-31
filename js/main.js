import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { crearMateriales } from './materiales.js?v=acuarela5';
import { construirMundo, AGUA_Y } from './mundo.js?v=acuarela5';
import { Jugador } from './jugador.js?v=acuarela5';
import { Personaje } from './personaje.js?v=acuarela5';
import { cargarDatos, ZONA_CATEDRAL } from './terreno.js?v=acuarela5';
import { clamp } from './util.js?v=acuarela5';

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
renderer.toneMappingExposure = 1.12;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd8c9ad, 0.00072);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.08, 850);

const sunDir = new THREE.Vector3(-0.58, 0.34, 0.34).normalize();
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
    float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
    float noise2(vec2 p){
      vec2 i=floor(p), f=fract(p);
      vec2 u=f*f*(3.0-2.0*f);
      return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),u.x),u.y);
    }
    float fbm(vec2 p){
      float v=0.0,a=0.5;
      for(int i=0;i<4;i++){ v+=noise2(p)*a; p*=2.03; a*=0.5; }
      return v;
    }
    void main(){
      vec3 d = normalize(vWorld);
      float h = clamp(d.y, -0.08, 1.0);
      vec3 horizon = vec3(0.91, 0.75, 0.55);
      vec3 middle = vec3(0.66, 0.75, 0.78);
      vec3 zenith = vec3(0.43, 0.57, 0.69);
      vec3 col = mix(horizon, middle, smoothstep(0.0, 0.24, h));
      col = mix(col, zenith, smoothstep(0.22, 0.95, h));
      float sun = max(dot(d, normalize(sunDir)), 0.0);
      col += vec3(0.95,0.55,0.25) * pow(sun, 180.0) * 1.15;
      col += vec3(0.9,0.58,0.3) * pow(sun, 6.0) * 0.16;
      vec2 cuv = d.xz / max(0.18, d.y + 0.24);
      float cirrus = fbm(cuv * 1.75 + vec2(4.0, 1.3));
      float cloudMask = smoothstep(0.56, 0.76, cirrus) * smoothstep(0.06, 0.22, h) * (1.0 - smoothstep(0.55, 0.9, h));
      col = mix(col, vec3(0.9,0.82,0.68), cloudMask * 0.34);
      float wash = fbm(cuv * 3.2 + vec2(1.7, 8.1));
      col = mix(col, col * vec3(0.94,0.9,0.84), smoothstep(0.48, 0.82, wash) * 0.18);
      float papel = hash21(floor((d.xz + d.y) * 260.0));
      col += (papel - 0.5) * 0.018;
      col = mix(col, horizon, (1.0 - smoothstep(-0.02, 0.2, h)) * 0.28);
      gl_FragColor = vec4(col, 1.0);
    }`
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(720, 32, 18), skyMat);
sky.frustumCulled = false;
scene.add(sky);

const hemi = new THREE.HemisphereLight(0xe5edf0, 0x89745a, 1.14);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffd6a6, 1.78);
sun.castShadow = true;
sun.shadow.mapSize.set(3072, 3072);
sun.shadow.camera.left = -95;
sun.shadow.camera.right = 95;
sun.shadow.camera.top = 95;
sun.shadow.camera.bottom = -95;
sun.shadow.camera.near = 5;
sun.shadow.camera.far = 310;
sun.shadow.bias = -0.00022;
sun.shadow.normalBias = 0.034;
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
  if (aguaSimple) aguaSimple.visible = true;
  if (rippleMat) rippleMat.uniforms.intensidad.value = GX.v ? 1.0 : 0.35;
  sun.castShadow = GX.v === 1;
  scene.fog.density = GX.v ? 0.00072 : 0.00018;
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
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  ssaoPass = new SSAOPass(scene, camera, window.innerWidth, window.innerHeight, 16);
  ssaoPass.kernelRadius = 0.48;
  ssaoPass.minDistance = 0.00055;
  ssaoPass.maxDistance = 0.095;
  composer.addPass(ssaoPass);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.22, 0.28, 0.88);
  composer.addPass(bloomPass);
  const GradeShader = {
    uniforms: {
      tDiffuse: { value: null },
      resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      saturacion: { value: 0.84 },
      calidez: { value: 0.018 },
      vineta: { value: 0.14 }
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform vec2 resolution;
      uniform float saturacion;
      uniform float calidez;
      uniform float vineta;
      float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
      float noise2(vec2 p){
        vec2 i=floor(p), f=fract(p);
        vec2 u=f*f*(3.0-2.0*f);
        return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x),mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),u.x),u.y);
      }
      float lum(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
      void main(){
        vec2 px = 1.0 / resolution;
        vec4 c = texture2D(tDiffuse, vUv);
        float l0 = lum(c.rgb);
        float lx = lum(texture2D(tDiffuse, vUv + vec2(px.x,0.0)).rgb);
        float ly = lum(texture2D(tDiffuse, vUv + vec2(0.0,px.y)).rgb);
        float lx2 = lum(texture2D(tDiffuse, vUv - vec2(px.x,0.0)).rgb);
        float ly2 = lum(texture2D(tDiffuse, vUv - vec2(0.0,px.y)).rgb);
        float borde = smoothstep(0.11, 0.32, abs(l0-lx)+abs(l0-ly)+abs(l0-lx2)*0.55+abs(l0-ly2)*0.55);
        float papel1 = hash21(floor(vUv * resolution * 0.72));
        float papel2 = noise2(vUv * resolution / 7.0);
        float fibra = sin((vUv.x * resolution.x + papel2 * 18.0) * 0.42) * 0.012;
        float luma = lum(c.rgb);
        c.rgb = mix(vec3(luma), c.rgb, saturacion);
        c.rgb = c.rgb * vec3(1.045, 0.995, 0.91) + vec3(0.028, 0.021, 0.012);
        c.rgb += (papel1 - 0.5) * 0.022 + (papel2 - 0.5) * 0.018 + fibra;
        float floritura = noise2(vUv * 17.0 + vec2(3.1, 8.7));
        c.rgb = mix(c.rgb, c.rgb * vec3(0.91,0.84,0.74), smoothstep(0.57,0.82,floritura)*0.13);
        vec3 tinta = vec3(0.18,0.115,0.075);
        c.rgb = mix(c.rgb, tinta, borde * 0.16);
        c.rgb += vec3(calidez, calidez*0.35, -calidez*0.55) * (1.0-luma);
        vec2 q = vUv - 0.5;
        float irregular = noise2(vUv*9.0)*0.08;
        c.rgb *= 1.0 - vineta * smoothstep(0.27, 0.73, dot(q,q)*1.7+irregular);
        gl_FragColor = c;
      }`
  };
  gradePass = new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());
}

function configurarAgua() {
  reflector = null;
  rippleMat = null;
  aguaSimple = null;
  if (!mundo.waterGeometry) return;

  aguaSimple = new THREE.Mesh(mundo.waterGeometry.clone(), materiales.aguaSimple);
  aguaSimple.rotation.x = Math.PI / 2;
  aguaSimple.position.y = AGUA_Y;
  aguaSimple.receiveShadow = true;
  scene.add(aguaSimple);

  rippleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, intensidad: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      uniform float time;
      void main(){
        vUv = uv;
        vec3 p = position;
        p.z += sin(uv.y*42.0 + time*0.8) * 0.012 + sin(uv.x*19.0 - time*0.55) * 0.01;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float time;
      uniform float intensidad;
      float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
      void main(){
        float pincel = sin(vUv.y*62.0 + sin(vUv.x*13.0 + time*0.25)*1.8);
        float seca = smoothstep(0.56, 0.95, pincel) * 0.18;
        float borde = smoothstep(0.92, 1.0, sin(vUv.x*35.0 + time*0.18)) * 0.08;
        float grano = (hash21(floor(vUv*vec2(180.0,80.0)))-0.5)*0.04;
        vec3 col = vec3(0.48,0.61,0.59) + grano;
        col = mix(col, vec3(0.75,0.78,0.68), seca);
        gl_FragColor = vec4(col, (0.34 + seca + borde) * intensidad);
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
  cargando.textContent = 'Preparando pigmentos, papel y contornos de tinta…';
  materiales = await crearMateriales();
  cargando.textContent = 'Recortando el entorno de la catedral y levantando sus calles…';
  await new Promise((r) => setTimeout(r, 20));
  mundo = construirMundo(scene, materiales, mapa, terreno);
  configurarAgua();
  configurarPostproceso();
  const personaje = new Personaje(materiales);
  scene.add(personaje.group);
  jugador = new Jugador(camera, canvas, mundo.collision, terreno, mundo.bridge, personaje);
  jugador.onFlightChange = actualizarVuelo;
  const s0 = mundo.sitios.salida_catedral;
  jugador.teleport(s0.x, s0.z, s0.yaw, s0.pitch);
  updateSun();

  botonGX.addEventListener('click', (e) => { e.stopPropagation(); alternarGX(); });
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyG') alternarGX(); });
  configurarControlesVuelo();
  actualizarVuelo();
  actualizarGX();

  hudObjetivo.textContent = 'Salida de la catedral: recorre la plaza, Troncoso, muralla y castillo en acuarela · tercera persona · F vuelo · G GX';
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
    vistaGeneral() {
      jugador.teleport(-224.5, 329.5, 1.08, -0.18);
      jugador.toggleFlight(true);
      jugador.pos.y = jugador.groundHeightAt(jugador.pos.x, jugador.pos.z) + 31;
      jugador.vel.set(0, 0, 0);
      jugador.cameraInicializada = false;
      jugador.actualizarCamara(0);
      updateSun();
    },
    measureFrames: medir,
    info() {
      return {
        ready,
        errors: window.__ZAMORA_ERRORS,
        gpu: gpuName(),
        gx: GX.v,
        player: { x: jugador.pos.x, y: jugador.pos.y, z: jugador.pos.z, yaw: jugador.yaw, pitch: jugador.pitch, flying: jugador.flying, landing: !!jugador.landing },
        camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z, blocked: mundo.collision.blocked(camera.position.x, camera.position.z, 0.2) },
        resolution: { width: canvas.width, height: canvas.height },
        stats: mundo.stats,
        zona: ZONA_CATEDRAL,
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
  if (gradePass) gradePass.uniforms.resolution.value.set(window.innerWidth, window.innerHeight);
});

init().catch((e) => {
  console.error(e);
  window.__ZAMORA_ERRORS.push(String(e && e.stack || e));
  cargando.textContent = 'No se pudo cargar Zamora: ' + (e && e.message || e);
  hudObjetivo.textContent = 'Error de carga. Revisa la consola y la conexión con el CDN o los datos.';
});
