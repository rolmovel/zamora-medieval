import * as THREE from 'three';
import { SEMILLA, hash2i, clamp, lerp } from './util.js';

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

export function crearMateriales() {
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
  xe.fillStyle = '#c8b083';
  xe.fillRect(0, 0, 256, 256);
  const im = xe.getImageData(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 4;
    const n = 0.86 + periodicFbm(x / 256, y / 256, 32, 2, SEMILLA + 91) * 0.24;
    im.data[i] *= n; im.data[i + 1] *= n; im.data[i + 2] *= n;
  }
  xe.putImageData(im, 0, 0);
  xe.fillStyle = '#3a2417';
  for (const x of [0, 122, 244]) xe.fillRect(x, 0, 12, 256);
  xe.fillRect(0, 0, 256, 10);
  xe.fillRect(0, 122, 256, 11);
  xe.fillRect(0, 246, 256, 10);
  xe.strokeStyle = '#3a2417';
  xe.lineWidth = 9;
  xe.beginPath(); xe.moveTo(10, 126); xe.lineTo(124, 8); xe.moveTo(132, 126); xe.lineTo(246, 8); xe.stroke();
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

  return { piedra, silleria, teja, madera, empedrado, tierra, hierba, escamas, yeso, entramado, oscuro, vidrio, hierbaSimple, tronco, hoja, aguaSimple, calzada, acera, borde };
}
