export const SEMILLA = 20261230;
export const PUENTE_Z0 = 4;
export const PUENTE_Z1 = 82;
export const PUENTE_Y = 5.82;
export const AGUA_Y = 0.34;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2i(x, y, seed = SEMILLA) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function fade(t) { return t * t * (3 - 2 * t); }
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function valueNoise2(x, y, seed = SEMILLA) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const a = hash2i(ix, iy, seed);
  const b = hash2i(ix + 1, iy, seed);
  const c = hash2i(ix, iy + 1, seed);
  const d = hash2i(ix + 1, iy + 1, seed);
  const ux = fade(fx), uy = fade(fy);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

export function fbm2(x, y, octaves = 4, seed = SEMILLA) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2(x * freq, y * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function boxMask(x, z, minX, maxX, minZ, maxZ, soft) {
  const mx = smoothstep(minX - soft, minX + soft, x) * (1 - smoothstep(maxX - soft, maxX + soft, x));
  const mz = smoothstep(minZ - soft, minZ + soft, z) * (1 - smoothstep(maxZ - soft, maxZ + soft, z));
  return mx * mz;
}

export function terrainHeight(x, z) {
  // Loma comprimida y procedural: norte alto, cauce sur rebajado. No usa MDT05.
  let h = 5.0 + (20 - z) * 0.055;

  // Margen sur algo más agradable para la entrada al puente.
  if (z > 62) {
    const s = smoothstep(62, 82, z);
    h = lerp(h, 3.25 + (z - 62) * 0.018, s);
  }

  // Cauce del Duero, ancho y suave.
  const dz = (z - 47) / 16;
  h -= 7.0 * Math.exp(-dz * dz);

  // El casco se asienta sobre una plataforma más regular, pero no plana de ordenador.
  const urbano = boxMask(x, z, -62, 62, -80, 8, 12);
  const n = fbm2(x * 0.035, z * 0.035, 4, SEMILLA) - 0.5;
  h += n * lerp(0.82, 0.18, urbano);

  // Pequeño resalte rocoso en el extremo oeste para el castillo.
  const cx = x + 49, cz = z + 58;
  h += 1.25 * Math.exp(-(cx * cx + cz * cz) / 520);

  return h;
}

export function onBridge(x, z, margin = 0) {
  return x > -3.25 - margin && x < 3.25 + margin && z > PUENTE_Z0 - margin && z < PUENTE_Z1 + margin;
}

export function groundHeightAt(x, z) {
  if (onBridge(x, z, 0.05)) return PUENTE_Y;
  return terrainHeight(x, z);
}

export function distancePointSegment2(px, pz, x1, z1, x2, z2) {
  const vx = x2 - x1, vz = z2 - z1;
  const wx = px - x1, wz = pz - z1;
  const len2 = vx * vx + vz * vz;
  const t = len2 > 0 ? clamp((wx * vx + wz * vz) / len2, 0, 1) : 0;
  const dx = px - (x1 + vx * t), dz = pz - (z1 + vz * t);
  return Math.sqrt(dx * dx + dz * dz);
}
