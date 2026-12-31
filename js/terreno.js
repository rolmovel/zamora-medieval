import { clamp } from './util.js?v=62680b4';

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

export async function cargarDatos() {
  const [mapa, relieve] = await Promise.all([
    fetch('./webdatos/mapa.json').then((r) => { if (!r.ok) throw new Error(`mapa.json HTTP ${r.status}`); return r.json(); }),
    fetch('./webdatos/relieve.json').then((r) => { if (!r.ok) throw new Error(`relieve.json HTTP ${r.status}`); return r.json(); })
  ]);
  const terreno = await decodificarRelieve(relieve);
  return { mapa, terreno };
}
