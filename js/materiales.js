import * as THREE from 'three';
import { SEMILLA, hash2i, clamp, lerp } from './util.js?v=62680b4';

function fract(v) { return v - Math.floor(v); }
function fade(t) { return t * t * (3 - 2 * t); }

function periodicNoise(u, v, cells, seed) {
  const x = u * cells, y = v * cells;
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fade(fx), uy = fade(fy);
  const h = (ox, oy) => hash2i((ix + ox + cells) % cells, (iy + oy + cells) % cells, seed);
  const a = h(0, 0), b = h(1, 0), c = h(0, 1), d = h(1, 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function periodicFbm(u, v, cells, octaves, seed) {
  let sum = 0, amp = 0.5, norm = 0, c = cells;
  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise(u, v, c, seed + i * 977) * amp;
    norm += amp;
    amp *= 0.5;
    c = Math.max(1, Math.round(c * 2));
  }
  return sum / norm;
}

function cobbleHeight(u, v, seed) {
  // Losetones irregulares tipo canto/lossa: Voronoi envuelto, junta estrecha y cúpula suave por piedra.
  const cells = 8;
  const x = u * cells, y = v * cells;
  const ix = Math.floor(x), iy = Math.floor(y);
  let f1 = 10, f2 = 10, id = 0;
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const cx = ix + ox, cy = iy + oy;
    const wx = ((cx % cells) + cells) % cells;
    const wy = ((cy % cells) + cells) % cells;
    const jx = hash2i(wx, wy, seed);
    const jy = hash2i(wx + 19, wy - 7, seed);
    let dx = x - (cx + jx);
    let dy = y - (cy + jy);
    if (dx > cells / 2) dx -= cells;
    if (dx < -cells / 2) dx += cells;
    if (dy > cells / 2) dy -= cells;
    if (dy < -cells / 2) dy += cells;
    const d = dx * dx + dy * dy;
    if (d < f1) { f2 = f1; f1 = d; id = hash2i(wx + 3, wy + 11, seed); }
    else if (d < f2) f2 = d;
  }
  const dj = Math.sqrt(f2) - Math.sqrt(f1);
  const interior = clamp((dj - 0.025) / 0.09, 0, 1);
  const dome = clamp(1 - f1 * 2.0, 0, 1);
  const grain = periodicNoise(u, v, 42, seed + 71) * 0.07;
  return clamp(interior * (0.35 + dome * 0.58 + id * 0.12) + grain, 0, 1);
}

function hexRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
function shade(rgb, mul) { return [clamp(rgb[0] * mul, 0, 255), clamp(rgb[1] * mul, 0, 255), clamp(rgb[2] * mul, 0, 255)]; }

function bakePBR({ size = 256, seed, heightAt, colorAt, roughAt, normalStrength = 2.2 }) {
  const heights = new Float32Array(size * size);
  const colorCanvas = document.createElement('canvas');
  const normalCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  for (const c of [colorCanvas, normalCanvas, roughCanvas]) { c.width = size; c.height = size; }
  const ci = colorCanvas.getContext('2d').createImageData(size, size);
  const ni = normalCanvas.getContext('2d').createImageData(size, size);
  const ri = roughCanvas.getContext('2d').createImageData(size, size);

  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    heights[y * size + x] = heightAt(x / size, y / size);
  }

  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    const id = (y * size + x) * 4;
    const h = heights[y * size + x];
    const col = colorAt(u, v, h);
    ci.data[id] = col[0]; ci.data[id + 1] = col[1]; ci.data[id + 2] = col[2]; ci.data[id + 3] = 255;

    const xm = heights[y * size + ((x - 1 + size) % size)];
    const xp = heights[y * size + ((x + 1) % size)];
    const ym = heights[((y - 1 + size) % size) * size + x];
    const yp = heights[((y + 1) % size) * size + x];
    let nx = (xm - xp) * normalStrength;
    let ny = (ym - yp) * normalStrength;
    let nz = 1;
    const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx *= inv; ny *= inv; nz *= inv;
    ni.data[id] = (nx * 0.5 + 0.5) * 255;
    ni.data[id + 1] = (ny * 0.5 + 0.5) * 255;
    ni.data[id + 2] = (nz * 0.5 + 0.5) * 255;
    ni.data[id + 3] = 255;

    const rough = clamp(roughAt(u, v, h), 0, 1) * 255;
    ri.data[id] = rough; ri.data[id + 1] = rough; ri.data[id + 2] = rough; ri.data[id + 3] = 255;
  }

  colorCanvas.getContext('2d').putImageData(ci, 0, 0);
  normalCanvas.getContext('2d').putImageData(ni, 0, 0);
  roughCanvas.getContext('2d').putImageData(ri, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, normalMap, roughnessMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
  }
  return { map, normalMap, roughnessMap };
}

function makeHeightKind(kind, seed) {
  if (kind === 'cobble') return (u, v) => {
    const base = cobbleHeight(u, v, seed);
    const fine = periodicFbm(u, v, 32, 2, seed + 41) * 0.12;
    return clamp(base * 0.88 + fine, 0, 1);
  };
  if (kind === 'teja') return (u, v) => {
    const col = fract(u * 8 + (Math.floor(v * 7) % 2) * 0.5);
    const row = fract(v * 7);
    const curve = Math.sin(col * Math.PI);
    const lip = row < 0.12 ? 0.12 : 0;
    const grain = periodicFbm(u, v, 48, 2, seed) * 0.1;
    return clamp(curve * 0.58 + (1 - row) * 0.18 + lip + grain, 0, 1);
  };
  if (kind === 'madera') return (u, v) => {
    const rings = Math.sin((u * 8 + periodicFbm(u, v, 8, 3, seed) * 3) * Math.PI * 2) * 0.5 + 0.5;
    const grain = periodicFbm(u, v, 42, 3, seed + 9);
    return clamp(rings * 0.45 + grain * 0.55, 0, 1);
  };
  if (kind === 'escamas') return (u, v) => {
    const row = Math.floor(v * 11);
    const x = fract(u * 9 + (row % 2) * 0.5);
    const y = fract(v * 11);
    const dx = (x - 0.5) * 1.6;
    const arc = Math.sqrt(Math.max(0, 1 - dx * dx));
    const shell = clamp(arc - y * 0.72, 0, 1);
    const grain = periodicFbm(u, v, 36, 2, seed) * 0.13;
    return clamp(shell * 0.78 + y * 0.12 + grain, 0, 1);
  };
  // Piedra, tierra o hierba: dos escalas mezcladas más juntas discretas.
  return (u, v) => {
    const grande = periodicFbm(u, v, 5, 4, seed);
    const fina = periodicFbm(u, v, 34, 3, seed + 31);
    let h = grande * 0.58 + fina * 0.42;
    if (kind === 'piedra' || kind === 'silleria') {
      const jx = Math.min(fract(u * 4), 1 - fract(u * 4));
      const jy = Math.min(fract(v * 5), 1 - fract(v * 5));
      const joint = Math.min(jx, jy);
      h -= (1 - smoothstepLocal(0.008, 0.035, joint)) * 0.16;
    }
    return clamp(h, 0, 1);
  };
}
function smoothstepLocal(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function makeMaterialSet(name, kind, baseA, baseB, seed, roughBase = 0.82) {
  const heightAt = makeHeightKind(kind, seed);
  const A = hexRgb(baseA), B = hexRgb(baseB);
  const maps = bakePBR({
    seed,
    heightAt,
    normalStrength: kind === 'escamas' ? 3.2 : (kind === 'cobble' ? 0.9 : 2.1),
    colorAt: (u, v, h) => {
      let rgb = mixRgb(A, B, clamp(h * 1.15, 0, 1));
      if (kind === 'teja') {
        const rowShade = 0.86 + hash2i(Math.floor(u * 8), Math.floor(v * 7), seed) * 0.25;
        rgb = shade(rgb, rowShade);
      } else if (kind === 'cobble') {
        rgb = shade(rgb, 0.88 + h * 0.08);
      } else {
        rgb = shade(rgb, 0.82 + h * 0.34);
      }
      return rgb;
    },
    roughAt: (u, v, h) => roughBase + (periodicFbm(u, v, 22, 2, seed + 77) - 0.5) * 0.18 - h * 0.06
  });
  const material = new THREE.MeshStandardMaterial({
    name,
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    roughness: 1,
    metalness: 0,
    normalScale: new THREE.Vector2(kind === 'cobble' ? 0.55 : 0.8, kind === 'cobble' ? 0.55 : 0.8)
  });
  return material;
}

function crearMaterialesBase() {
  const piedra = makeMaterialSet('arenisca_dorada', 'piedra', '#8f6a3e', '#d0aa6d', SEMILLA + 1, 0.84);
  const silleria = makeMaterialSet('silleria_defensiva', 'silleria', '#66543d', '#aa8757', SEMILLA + 2, 0.88);
  const teja = makeMaterialSet('teja_zamorana', 'teja', '#74301f', '#c86643', SEMILLA + 3, 0.72);
  const madera = makeMaterialSet('madera_vieja', 'madera', '#3a2114', '#835637', SEMILLA + 4, 0.76);
  const empedrado = makeMaterialSet('empedrado_irregular', 'cobble', '#4d493f', '#8f8676', SEMILLA + 5, 0.9);
  const tierra = makeMaterialSet('tierra_ribera', 'tierra', '#4d3b27', '#8a6f47', SEMILLA + 6, 0.93);
  const hierba = makeMaterialSet('hierba_ribera', 'hierba', '#2d4a25', '#809047', SEMILLA + 7, 0.9);
  const escamas = makeMaterialSet('escamas_cimborrio', 'escamas', '#7c603f', '#d3ad70', SEMILLA + 8, 0.82);
  const yeso = makeMaterialSet('yeso_calido', 'piedra', '#9b805e', '#d9bf8d', SEMILLA + 9, 0.86);

  const ce = document.createElement('canvas');
  ce.width = ce.height = 256;
  const xe = ce.getContext('2d');
  xe.fillStyle = '#d0bd96';
  xe.fillRect(0, 0, 256, 256);
  const im = xe.getImageData(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 4;
    const n = 0.88 + periodicFbm(x / 256, y / 256, 32, 2, SEMILLA + 91) * 0.20;
    im.data[i] *= n; im.data[i + 1] *= n; im.data[i + 2] *= n;
  }
  xe.putImageData(im, 0, 0);
  for (const x of [0, 122, 244]) {
    const grad = xe.createLinearGradient(x, 0, x + 12, 0);
    grad.addColorStop(0, '#4c2f1d');
    grad.addColorStop(0.52, '#70462c');
    grad.addColorStop(1, '#3d2416');
    xe.fillStyle = grad;
    xe.fillRect(x, 0, 12, 256);
  }
  for (const y of [0, 122, 246]) {
    const grad = xe.createLinearGradient(0, y, 0, y + 10);
    grad.addColorStop(0, '#69412a');
    grad.addColorStop(0.55, '#4d2f1e');
    grad.addColorStop(1, '#2f1c12');
    xe.fillStyle = grad;
    xe.fillRect(0, y, 256, 10);
  }
  xe.fillStyle = 'rgba(38,22,12,.28)';
  for (let x = 8; x < 250; x += 22) xe.fillRect(x, 0, 1.5, 256);
  const texEnt = new THREE.CanvasTexture(ce);
  texEnt.colorSpace = THREE.SRGBColorSpace;
  texEnt.wrapS = texEnt.wrapT = THREE.RepeatWrapping;
  texEnt.anisotropy = 8;
  const entramado = new THREE.MeshStandardMaterial({ name: 'entramado_yeso_madera', map: texEnt, roughness: 0.88, metalness: 0 });

  const oscuro = new THREE.MeshStandardMaterial({ color: 0x17120d, roughness: 0.95, metalness: 0 });
  const vidrio = new THREE.MeshStandardMaterial({ color: 0x283139, emissive: 0x060a0d, roughness: 0.72, metalness: 0 });
  const hierbaSimple = new THREE.MeshStandardMaterial({ color: 0x4f6f2d, roughness: 0.95, metalness: 0 });
  const tronco = new THREE.MeshStandardMaterial({ color: 0x4a2e1d, roughness: 0.9, metalness: 0 });
  const hoja = new THREE.MeshStandardMaterial({ color: 0x4d682e, roughness: 0.88, metalness: 0 });
  const aguaSimple = new THREE.MeshStandardMaterial({ color: 0x2f6f80, emissive: 0x06242a, roughness: 0.34, metalness: 0, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const farol = new THREE.MeshStandardMaterial({ color: 0xffc77a, emissive: 0xff8c2e, emissiveIntensity: 1.15, roughness: 0.42, metalness: 0 });
  const hierro = new THREE.MeshStandardMaterial({ color: 0x1d1914, roughness: 0.72, metalness: 0.35 });
  for (const m of [piedra, silleria, teja, madera, yeso, entramado, empedrado, escamas]) m.side = THREE.DoubleSide;
  empedrado.polygonOffset = true;
  empedrado.polygonOffsetFactor = -1;
  empedrado.polygonOffsetUnits = -1;

  const calzada = empedrado.clone();
  calzada.name = 'calzada_oscura_compactada';
  calzada.color.set(0x69645a);
  const acera = empedrado.clone();
  acera.name = 'acera_tierra_clara';
  acera.color.set(0xb7aa90);
  const borde = silleria.clone();
  borde.name = 'borde_piedra_calle';
  borde.color.set(0xd8c49c);
  for (const m of [calzada, acera, borde]) {
    m.side = THREE.DoubleSide;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -1;
    m.polygonOffsetUnits = -1;
  }

  return { piedra, silleria, teja, madera, empedrado, tierra, hierba, escamas, yeso, entramado, oscuro, vidrio, hierbaSimple, tronco, hoja, aguaSimple, calzada, acera, borde, farol, hierro };
}

function loadTexture(loader, url, srgb = false) {
  return new Promise((resolve, reject) => {
    loader.load(url, (texture) => {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8;
      if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      resolve(texture);
    }, undefined, reject);
  });
}

async function cargarSetPolyHaven(loader, nombre, conAO = true) {
  const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
    loadTexture(loader, `texturas/${nombre}_diff.jpg`, true),
    loadTexture(loader, `texturas/${nombre}_nor.jpg`),
    loadTexture(loader, `texturas/${nombre}_rough.jpg`),
    conAO ? loadTexture(loader, `texturas/${nombre}_ao.jpg`) : Promise.resolve(null)
  ]);
  return { map, normalMap, roughnessMap, aoMap };
}

function aplicarSetReal(material, set, { color = 0xffffff, normalScale = 0.72, aoIntensity = 0.34 } = {}) {
  material.map = set.map;
  material.normalMap = set.normalMap;
  material.roughnessMap = set.roughnessMap;
  material.aoMap = set.aoMap || null;
  material.aoMapIntensity = aoIntensity;
  material.normalScale.set(normalScale, normalScale);
  material.roughness = 1;
  material.metalness = 0;
  material.color.set(color);
  material.needsUpdate = true;
}

function texturaVentana(contraventanas = false) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 320;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 320);

  // Marco de piedra irregular, hueco oscuro y junta profunda.
  x.fillStyle = '#d0bb8e';
  x.fillRect(30, 12, 196, 294);
  x.fillStyle = '#947b57';
  for (let i = 0; i < 42; i++) {
    const px = 30 + hash2i(i, 3, SEMILLA + 811) * 190;
    const py = 12 + hash2i(i, 9, SEMILLA + 811) * 288;
    x.globalAlpha = 0.16 + hash2i(i, 5, SEMILLA) * 0.18;
    x.fillRect(px, py, 5 + hash2i(i, 7, SEMILLA) * 14, 2 + hash2i(i, 11, SEMILLA) * 5);
  }
  x.globalAlpha = 1;
  x.fillStyle = '#1a130d';
  x.fillRect(50, 32, 156, 256);

  // Vidrio oscuro con leve reflejo azulado y parteluz de madera.
  const grad = x.createLinearGradient(60, 40, 190, 280);
  grad.addColorStop(0, '#41535a');
  grad.addColorStop(0.48, '#1d292d');
  grad.addColorStop(1, '#0b1113');
  x.fillStyle = grad;
  x.fillRect(64, 48, 128, 224);
  x.fillStyle = 'rgba(150,190,194,.28)';
  x.beginPath();
  x.moveTo(76, 58); x.lineTo(118, 50); x.lineTo(82, 150); x.lineTo(66, 150); x.closePath();
  x.fill();
  x.fillStyle = '#3b2112';
  x.fillRect(120, 48, 13, 222);
  x.fillRect(64, 145, 128, 12);

  // Carpintería exterior.
  x.fillStyle = '#5b351e';
  x.fillRect(56, 38, 10, 234);
  x.fillRect(190, 38, 10, 234);
  x.fillRect(56, 38, 144, 10);
  x.fillRect(56, 262, 144, 10);

  if (contraventanas) {
    for (const sx of [18, 202]) {
      x.fillStyle = '#4c2d19';
      x.fillRect(sx, 48, 36, 216);
      x.fillStyle = 'rgba(18,9,4,.42)';
      for (let y = 56; y < 255; y += 17) x.fillRect(sx + 3, y, 30, 4);
      x.fillStyle = 'rgba(255,210,150,.14)';
      x.fillRect(sx + 3, 51, 4, 208);
    }
  }

  // Alféizar saliente y sombra bajo él.
  x.fillStyle = '#d0bb8d';
  x.fillRect(30, 286, 196, 18);
  x.fillStyle = 'rgba(30,18,8,.45)';
  x.fillRect(36, 304, 184, 7);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function texturaPuerta() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 320;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 320);

  // Dintel/arco de sillería y sombra interior.
  x.fillStyle = '#b99f74';
  x.fillRect(22, 28, 212, 286);
  x.fillStyle = '#6d573d';
  x.beginPath();
  x.moveTo(46, 314);
  x.lineTo(46, 106);
  x.quadraticCurveTo(128, 18, 210, 106);
  x.lineTo(210, 314);
  x.closePath();
  x.fill();

  // Puerta de tablones con vetas, travesaños y herrajes.
  x.fillStyle = '#3b2111';
  x.beginPath();
  x.moveTo(58, 314);
  x.lineTo(58, 110);
  x.quadraticCurveTo(128, 38, 198, 110);
  x.lineTo(198, 314);
  x.closePath();
  x.fill();
  for (let i = 0; i < 7; i++) {
    const px = 62 + i * 19;
    x.fillStyle = i % 2 ? '#4b2c18' : '#55331c';
    x.fillRect(px, 104 + Math.abs(3 - i) * 7, 16, 210 - Math.abs(3 - i) * 7);
    x.fillStyle = 'rgba(10,5,2,.45)';
    x.fillRect(px + 14, 104, 2, 210);
  }
  x.fillStyle = '#2a150a';
  x.fillRect(62, 164, 132, 15);
  x.fillRect(62, 238, 132, 15);
  x.fillStyle = '#171313';
  for (const y of [170, 244]) for (const px of [72, 112, 152, 184]) {
    x.beginPath(); x.arc(px, y, 3.2, 0, Math.PI * 2); x.fill();
  }
  x.fillStyle = '#101010';
  x.fillRect(174, 188, 12, 26);
  x.fillStyle = '#d0ba8b';
  x.fillRect(14, 304, 228, 14);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function materialPlanoTransparente(nombre, texture, roughness = 0.82) {
  return new THREE.MeshStandardMaterial({
    name: nombre,
    map: texture,
    alphaTest: 0.08,
    roughness,
    metalness: 0,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
}

export async function crearMateriales() {
  const mats = crearMaterialesBase();
  const loader = new THREE.TextureLoader();
  const [piedraReal, yesoReal, tejaReal, maderaReal, empedradoReal] = await Promise.all([
    cargarSetPolyHaven(loader, 'piedra'),
    cargarSetPolyHaven(loader, 'yeso'),
    cargarSetPolyHaven(loader, 'teja'),
    cargarSetPolyHaven(loader, 'madera'),
    cargarSetPolyHaven(loader, 'empedrado', false)
  ]);

  aplicarSetReal(mats.piedra, piedraReal, { normalScale: 0.82, aoIntensity: 0.42 });
  aplicarSetReal(mats.silleria, piedraReal, { color: 0xd6ccb8, normalScale: 0.78, aoIntensity: 0.38 });
  aplicarSetReal(mats.yeso, yesoReal, { color: 0xf1ddba, normalScale: 0.48, aoIntensity: 0.26 });
  aplicarSetReal(mats.teja, tejaReal, { color: 0xc6b7aa, normalScale: 0.88, aoIntensity: 0.36 });
  aplicarSetReal(mats.madera, maderaReal, { color: 0xb98b62, normalScale: 0.66, aoIntensity: 0.28 });
  aplicarSetReal(mats.empedrado, empedradoReal, { color: 0xc9b99d, normalScale: 0.82, aoIntensity: 0.0 });
  aplicarSetReal(mats.calzada, empedradoReal, { color: 0x9c8d78, normalScale: 0.9, aoIntensity: 0.0 });
  aplicarSetReal(mats.acera, empedradoReal, { color: 0xd2c2a2, normalScale: 0.72, aoIntensity: 0.0 });
  aplicarSetReal(mats.borde, piedraReal, { color: 0xd8c49c, normalScale: 0.66, aoIntensity: 0.22 });

  mats.entramado.normalMap = yesoReal.normalMap;
  mats.entramado.roughnessMap = yesoReal.roughnessMap;
  mats.entramado.aoMap = yesoReal.aoMap;
  mats.entramado.normalScale.set(0.34, 0.34);
  mats.entramado.needsUpdate = true;
  mats.ventana = materialPlanoTransparente('ventana_marco_piedra_madera', texturaVentana(false), 0.78);
  mats.ventanaContraventana = materialPlanoTransparente('ventana_contraventanas_madera', texturaVentana(true), 0.82);
  mats.puerta = materialPlanoTransparente('puerta_tablones_herrajes', texturaPuerta(), 0.86);
  mats.tronco.map = maderaReal.map;
  mats.tronco.normalMap = maderaReal.normalMap;
  mats.tronco.roughnessMap = maderaReal.roughnessMap;
  mats.tronco.color.set(0x8a6040);
  mats.tronco.needsUpdate = true;
  return mats;
}
