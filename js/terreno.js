import { clamp, bboxOf } from './util.js?v=acuarela5';

export const ZONA_CATEDRAL = Object.freeze({
  nombre: 'Catedral y alrededores',
  centro: [-392.82, 265.36],
  mitad: 175,
  minX: -567.82,
  maxX: -217.82,
  minZ: 90.36,
  maxZ: 440.36,
  ladoM: 350
});

async function gunzip(bytes) {
  if (!('DecompressionStream' in window)) throw new Error('Este navegador no admite DecompressionStream gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function base64Bytes(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function decodificarRelieve(r) {
  const packed = await gunzip(base64Bytes(r.d));
  const n = r.w * r.h;
  if (packed.length !== n * 2) throw new Error(`relieve corrupto: ${packed.length} bytes, esperados ${n * 2}`);
  const inter = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) {
    inter[i * 2] = packed[i];
    inter[i * 2 + 1] = packed[n + i];
  }
  const diff = new Int16Array(inter.buffer);
  const heights = new Float32Array(n);
  for (let z = 0; z < r.h; z++) {
    let acc = 0;
    const row = z * r.w;
    for (let x = 0; x < r.w; x++) {
      acc += diff[row + x];
      heights[row + x] = acc * r.e;
    }
  }
  return new Terreno(r, heights);
}

export class Terreno {
  constructor(r, heights) {
    this.x0 = r.x0;
    this.z0 = r.z0;
    this.q = r.q;
    this.w = r.w;
    this.h = r.h;
    this.cota = r.cota;
    this.heights = heights;
    let mn = Infinity, mx = -Infinity;
    for (const v of heights) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
    this.min = mn;
    this.max = mx;
  }

  raw(ix, iz) {
    ix = clamp(ix, 0, this.w - 1);
    iz = clamp(iz, 0, this.h - 1);
    return this.heights[iz * this.w + ix];
  }

  height(x, z) {
    const gx = (x - this.x0) / this.q;
    const gz = (z - this.z0) / this.q;
    const x0 = clamp(Math.floor(gx), 0, this.w - 2);
    const z0 = clamp(Math.floor(gz), 0, this.h - 2);
    const fx = clamp(gx - x0, 0, 1);
    const fz = clamp(gz - z0, 0, 1);
    const a = this.raw(x0, z0), b = this.raw(x0 + 1, z0);
    const c = this.raw(x0, z0 + 1), d = this.raw(x0 + 1, z0 + 1);
    return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
  }

  minInPolygon(points) {
    let v = Infinity;
    for (const p of points) v = Math.min(v, this.height(p[0], p[1]));
    return Number.isFinite(v) ? v : 0;
  }

  setGrid(ix, iz, value) {
    if (ix >= 0 && ix < this.w && iz >= 0 && iz < this.h) this.heights[iz * this.w + ix] = value;
  }
}

function recortarTerreno(terreno, zona) {
  const ix0 = Math.max(0, Math.ceil((zona.minX - terreno.x0) / terreno.q));
  const ix1 = Math.min(terreno.w - 1, Math.floor((zona.maxX - terreno.x0) / terreno.q));
  const iz0 = Math.max(0, Math.ceil((zona.minZ - terreno.z0) / terreno.q));
  const iz1 = Math.min(terreno.h - 1, Math.floor((zona.maxZ - terreno.z0) / terreno.q));
  const w = ix1 - ix0 + 1;
  const h = iz1 - iz0 + 1;
  if (w < 3 || h < 3) throw new Error('El recorte de la catedral no contiene suficiente relieve');
  const heights = new Float32Array(w * h);
  for (let iz = 0; iz < h; iz++) for (let ix = 0; ix < w; ix++) {
    heights[iz * w + ix] = terreno.raw(ix0 + ix, iz0 + iz);
  }
  return new Terreno({
    x0: terreno.x0 + ix0 * terreno.q,
    z0: terreno.z0 + iz0 * terreno.q,
    q: terreno.q,
    w,
    h,
    cota: terreno.cota
  }, heights);
}

function centro2(p) {
  let x = 0, z = 0;
  for (const q of p) { x += q[0]; z += q[1]; }
  return [x / p.length, z / p.length];
}

function dentro(x, z, zona, margen = 0) {
  return x >= zona.minX - margen && x <= zona.maxX + margen && z >= zona.minZ - margen && z <= zona.maxZ + margen;
}

function cajaCorta(p, zona, margen = 0) {
  const b = bboxOf(p);
  return b.maxX >= zona.minX - margen && b.minX <= zona.maxX + margen && b.maxZ >= zona.minZ - margen && b.minZ <= zona.maxZ + margen;
}

function clipSegmentRect(a, b, zona) {
  const xmin = zona.minX, xmax = zona.maxX, zmin = zona.minZ, zmax = zona.maxZ;
  const dx = b[0] - a[0], dz = b[1] - a[1];
  let t0 = 0, t1 = 1;
  const tests = [
    [-dx, a[0] - xmin], [dx, xmax - a[0]],
    [-dz, a[1] - zmin], [dz, zmax - a[1]]
  ];
  for (const [p, q] of tests) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) return null;
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return null;
    }
  }
  return [[a[0] + dx * t0, a[1] + dz * t0], [a[0] + dx * t1, a[1] + dz * t1]];
}

function recortarVias(vias, zona) {
  const out = [];
  for (const w of vias) {
    if (!w.p || w.p.length < 2 || !cajaCorta(w.p, zona, 1)) continue;
    const cerrada = w.p.length > 5 && Math.hypot(w.p[0][0] - w.p[w.p.length - 1][0], w.p[0][1] - w.p[w.p.length - 1][1]) < 0.15;
    if (cerrada) {
      out.push(w);
      continue;
    }
    let run = [];
    const flush = () => {
      if (run.length >= 2) out.push({ ...w, p: run });
      run = [];
    };
    for (let i = 0; i < w.p.length - 1; i++) {
      const c = clipSegmentRect(w.p[i], w.p[i + 1], zona);
      if (!c) { flush(); continue; }
      if (!run.length) run.push(c[0], c[1]);
      else if (Math.hypot(run[run.length - 1][0] - c[0][0], run[run.length - 1][1] - c[0][1]) < 0.03) run.push(c[1]);
      else { flush(); run.push(c[0], c[1]); }
    }
    flush();
  }
  return out;
}

function recortarMapa(mapa, zona) {
  const centroDentro = (v, margen = 0) => {
    if (!v.p || !v.p.length) return false;
    if (typeof v.p[0] === 'number') return dentro(v.p[0], v.p[1], zona, margen);
    const c = centro2(v.p);
    return dentro(c[0], c[1], zona, margen);
  };
  const recorte = {
    ...mapa,
    casas: mapa.casas.filter((v) => centroDentro(v, 0)),
    calles: recortarVias(mapa.calles, zona),
    agua: mapa.agua.filter((v) => v.p && cajaCorta(v.p, zona, 8)),
    murallas: recortarVias(mapa.murallas, zona),
    verde: mapa.verde.filter((v) => v.p && cajaCorta(v.p, zona, 2)),
    singulares: mapa.singulares.filter((v) => v.p && cajaCorta(v.p, zona, 2) && centroDentro(v, 18)),
    lugares: (mapa.lugares || []).filter((v) => v.p && dentro(v.p[0], v.p[1], zona, 0)),
    limites: zona,
    radioOriginal: mapa.radio,
    radio: zona.mitad
  };
  return recorte;
}

export async function cargarDatos() {
  const [mapa0, relieve] = await Promise.all([
    fetch('./webdatos/mapa.json').then((r) => { if (!r.ok) throw new Error(`mapa.json HTTP ${r.status}`); return r.json(); }),
    fetch('./webdatos/relieve.json').then((r) => { if (!r.ok) throw new Error(`relieve.json HTTP ${r.status}`); return r.json(); })
  ]);
  const terreno0 = await decodificarRelieve(relieve);
  const terreno = recortarTerreno(terreno0, ZONA_CATEDRAL);
  const mapa = recortarMapa(mapa0, ZONA_CATEDRAL);
  return { mapa, terreno, zona: ZONA_CATEDRAL };
}
