import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEMILLA, hash2i, clamp, lerp, polygonArea, pointInPolygon, centroid, bboxOf, distancePointSegment2 } from './util.js?v=acuarela5';

export const AGUA_Y = -26.9;

const CATEDRAL_XY = [-392.82, 265.36];
const CASTILLO_XY = [-514.85, 161.43];
const PUENTE_XY = [150.83, 249.32];

class GeometryBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.colors = [];
    this.triangles = 0;
  }
  tri(a, b, c, color = [1, 1, 1], uv = [[0, 0], [1, 0], [1, 1]]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const il = 1 / (Math.hypot(nx, ny, nz) || 1);
    nx *= il; ny *= il; nz *= il;
    for (const [p, t] of [[a, uv[0]], [b, uv[1]], [c, uv[2]]]) {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(nx, ny, nz);
      this.uvs.push(t[0], t[1]);
      this.colors.push(color[0], color[1], color[2]);
    }
    this.triangles++;
  }
  quad(a, b, c, d, color = [1, 1, 1], uvScale = 2.5) {
    const du = Math.hypot(b[0] - a[0], b[2] - a[2]) / uvScale;
    const dv = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / uvScale;
    this.tri(a, b, c, color, [[0, 0], [du, 0], [du, dv]]);
    this.tri(a, c, d, color, [[0, 0], [du, dv], [0, dv]]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.computeBoundingSphere();
    return g;
  }
  mesh(material, cast = true, receive = true) {
    const mat = material.clone();
    mat.vertexColors = true;
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  }
}

function transformYaw(x, y, z, cx, cy, cz, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [cx + x * c + z * s, cy + y, cz - x * s + z * c];
}

function addBox(builder, cx, cy, cz, w, h, d, yaw = 0, color = [1, 1, 1], uvScale = 2.5) {
  const x = w / 2, y = h / 2, z = d / 2;
  const P = (lx, ly, lz) => transformYaw(lx, ly, lz, cx, cy, cz, yaw);
  const faces = [
    [[x, -y, -z], [x, -y, z], [x, y, z], [x, y, -z]],
    [[-x, -y, z], [-x, -y, -z], [-x, y, -z], [-x, y, z]],
    [[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]],
    [[-x, -y, z], [x, -y, z], [x, -y, -z], [-x, -y, -z]],
    [[x, -y, z], [-x, -y, z], [-x, y, z], [x, y, z]],
    [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z]]
  ];
  for (const f of faces) builder.quad(P(...f[0]), P(...f[1]), P(...f[2]), P(...f[3]), color, uvScale);
}

export class CollisionWorld {
  constructor(cell = 10) {
    this.cell = cell;
    this.cells = new Map();
    this.shapes = [];
  }
  key(ix, iz) { return ix + ',' + iz; }
  insert(shape) {
    shape.id = this.shapes.length;
    this.shapes.push(shape);
    let minX, maxX, minZ, maxZ;
    if (shape.type === 'poly') {
      const b = bboxOf(shape.points);
      minX = b.minX; maxX = b.maxX; minZ = b.minZ; maxZ = b.maxZ;
    } else if (shape.type === 'segment') {
      minX = Math.min(shape.x1, shape.x2) - shape.r; maxX = Math.max(shape.x1, shape.x2) + shape.r;
      minZ = Math.min(shape.z1, shape.z2) - shape.r; maxZ = Math.max(shape.z1, shape.z2) + shape.r;
    } else {
      minX = shape.x - shape.r; maxX = shape.x + shape.r; minZ = shape.z - shape.r; maxZ = shape.z + shape.r;
    }
    shape.bbox = { minX, maxX, minZ, maxZ };
    const ix0 = Math.floor(minX / this.cell), ix1 = Math.floor(maxX / this.cell);
    const iz0 = Math.floor(minZ / this.cell), iz1 = Math.floor(maxZ / this.cell);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const k = this.key(ix, iz);
      if (!this.cells.has(k)) this.cells.set(k, []);
      this.cells.get(k).push(shape.id);
    }
  }
  addPolygon(points) { this.insert({ type: 'poly', points }); }
  addSegment(x1, z1, x2, z2, r) { this.insert({ type: 'segment', x1, z1, x2, z2, r }); }
  addCircle(x, z, r) { this.insert({ type: 'circle', x, z, r }); }
  blocked(x, z, radius) {
    const ix0 = Math.floor((x - radius) / this.cell), ix1 = Math.floor((x + radius) / this.cell);
    const iz0 = Math.floor((z - radius) / this.cell), iz1 = Math.floor((z + radius) / this.cell);
    const seen = new Set();
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const list = this.cells.get(this.key(ix, iz));
      if (!list) continue;
      for (const id of list) {
        if (seen.has(id)) continue;
        seen.add(id);
        const s = this.shapes[id];
        if (s.type === 'poly') {
          if (pointInPolygon(x, z, s.points)) return true;
          for (let i = 0; i < s.points.length; i++) {
            const a = s.points[i], b = s.points[(i + 1) % s.points.length];
            if (distancePointSegment2(x, z, a[0], a[1], b[0], b[1]) < radius) return true;
          }
        } else if (s.type === 'segment') {
          if (distancePointSegment2(x, z, s.x1, s.z1, s.x2, s.z2) < s.r + radius) return true;
        } else {
          const rr = s.r + radius;
          const dx = x - s.x, dz = z - s.z;
          if (dx * dx + dz * dz < rr * rr) return true;
        }
      }
    }
    return false;
  }
}

function distPointLine(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l = Math.hypot(dx, dz) || 1;
  return Math.abs((px - ax) * dz - (pz - az) * dx) / l;
}

function cleanPolygon(input) {
  let pts = input.map((p) => [Number(p[0]), Number(p[1])]);
  if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.02) pts.pop();
  for (let pass = 0; pass < 2; pass++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) out.push(p);
    }
    pts = out;
    const simplified = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length];
      const p = pts[i];
      const next = pts[(i + 1) % pts.length];
      if (distPointLine(p[0], p[1], prev[0], prev[1], next[0], next[1]) > 0.12) simplified.push(p);
    }
    if (simplified.length >= 3) pts = simplified;
  }
  if (pts.length < 3 || Math.abs(polygonArea(pts)) < 4) return null;
  return pts;
}

function outwardNormal(a, b, c) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dx, dz) || 1;
  let nx = -dz / len, nz = dx / len;
  const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
  const d1 = Math.hypot(mx + nx - c[0], mz + nz - c[1]);
  const d2 = Math.hypot(mx - nx - c[0], mz - nz - c[1]);
  if (d2 > d1) { nx = -nx; nz = -nz; }
  return [nx, nz];
}

function extrudeFootprint(builder, pts, baseY, height, color) {
  const c = centroid(pts);
  const bottom = baseY - 1.35;
  const top = baseY + height;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    builder.quad(
      [a[0], bottom, a[1]],
      [b[0], bottom, b[1]],
      [b[0], top, b[1]],
      [a[0], top, a[1]],
      color,
      2.7
    );
  }
  return top;
}

function roofFootprint(builder, pts, eaveY, color, seed = 0, maxRoofH = 3.4) {
  const c = centroid(pts);
  let best = 0, ux = 1, uz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > best) { best = l; ux = (b[0] - a[0]) / l; uz = (b[1] - a[1]) / l; }
  }
  const vx = -uz, vz = ux;
  let maxV = 1;
  const coords = pts.map((p) => {
    const dx = p[0] - c[0], dz = p[1] - c[1];
    const u = dx * ux + dz * uz;
    const v = dx * vx + dz * vz;
    maxV = Math.max(maxV, Math.abs(v));
    return [u, v];
  });
  const roofH = clamp(maxV * 0.28 + 0.48, 0.75, maxRoofH) * (0.88 + hash2i(seed, 17) * 0.2);
  const upper = coords.map(([u, v]) => [
    c[0] + ux * u + vx * v * 0.035,
    eaveY + roofH,
    c[1] + uz * u + vz * v * 0.035
  ]);
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    const a = pts[i], b = pts[j];
    builder.quad(
      [a[0], eaveY, a[1]],
      [b[0], eaveY, b[1]],
      upper[j],
      upper[i],
      color,
      2.2
    );
  }
}

function addPerimeterBand(builder, pts, y0, y1, offset, color, uvScale = 1.35) {
  const c = centroid(pts);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.45) continue;
    const n = outwardNormal(a, b, c);
    const ax = a[0] + n[0] * offset, az = a[1] + n[1] * offset;
    const bx = b[0] + n[0] * offset, bz = b[1] + n[1] * offset;
    builder.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], color, uvScale);
  }
}

function addRoofEaves(builder, pts, eaveY, color, overhang = 0.48) {
  const c = centroid(pts);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.45) continue;
    const n = outwardNormal(a, b, c);
    const ao = [a[0] + n[0] * overhang, a[1] + n[1] * overhang];
    const bo = [b[0] + n[0] * overhang, b[1] + n[1] * overhang];
    builder.quad(
      [a[0], eaveY + 0.02, a[1]],
      [b[0], eaveY + 0.02, b[1]],
      [bo[0], eaveY - 0.18, bo[1]],
      [ao[0], eaveY - 0.18, ao[1]],
      color,
      2.2
    );
  }
}

function createBalconyGeometry() {
  const parts = [];
  const box = (w, h, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    parts.push(g);
  };
  box(1.16, 0.09, 0.46, 0, 0, 0.23);
  box(1.16, 0.07, 0.06, 0, 0.54, 0.45);
  box(1.16, 0.05, 0.05, 0, 0.25, 0.45);
  box(0.06, 0.56, 0.06, -0.55, 0.27, 0.45);
  box(0.06, 0.56, 0.06, 0.55, 0.27, 0.45);
  box(0.05, 0.48, 0.05, -0.18, 0.25, 0.45);
  box(0.05, 0.48, 0.05, 0.18, 0.25, 0.45);
  box(0.06, 0.06, 0.42, -0.55, 0.54, 0.24);
  box(0.06, 0.06, 0.42, 0.55, 0.54, 0.24);
  box(0.07, 0.42, 0.07, -0.46, -0.25, 0.16);
  box(0.07, 0.42, 0.07, 0.46, -0.25, 0.16);
  return mergeGeometries(parts);
}

function triangulateHorizontal(pts, yOrFn, color, builder, uvScale = 3) {
  const contour = pts.map((p) => new THREE.Vector2(p[0], p[1]));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const P = pts.map((p) => {
    const y = typeof yOrFn === 'function' ? yOrFn(p[0], p[1]) : yOrFn;
    return [p[0], y, p[1]];
  });
  for (const t of tris) {
    builder.tri(P[t[0]], P[t[1]], P[t[2]], color, [
      [P[t[0]][0] / uvScale, P[t[0]][2] / uvScale],
      [P[t[1]][0] / uvScale, P[t[1]][2] / uvScale],
      [P[t[2]][0] / uvScale, P[t[2]][2] / uvScale]
    ]);
  }
}

function buildingRecord(v, index) {
  const p = cleanPolygon(v.p);
  if (!p) return null;
  const b = bboxOf(p);
  const c = centroid(p);
  const area = Math.abs(polygonArea(p));
  let plantas = v.plantas > 0 ? v.plantas : 2;
  const originalPlantas = plantas;
  if (v.moderno && plantas > 3) plantas = 3;
  if (!v.moderno && plantas > 4) plantas = 4;
  return { p, bbox: b, center: c, area, plantas, originalPlantas, moderno: !!v.moderno, index };
}

function overlapCentroid(rec, poly, margin = 2) {
  const b = bboxOf(poly);
  return rec.center[0] > b.minX - margin && rec.center[0] < b.maxX + margin && rec.center[1] > b.minZ - margin && rec.center[1] < b.maxZ + margin;
}

function prepareBuildings(mapa) {
  const records = [];
  for (let i = 0; i < mapa.casas.length; i++) {
    const r = buildingRecord(mapa.casas[i], i);
    if (r) records.push(r);
  }
  let cathedral = null, castle = null;
  for (const r of records) {
    const dc = Math.hypot(r.center[0] - CATEDRAL_XY[0], r.center[1] - CATEDRAL_XY[1]);
    const dk = Math.hypot(r.center[0] - CASTILLO_XY[0], r.center[1] - CASTILLO_XY[1]);
    if (dc < 45 && r.area > 1200 && (!cathedral || r.area > cathedral.area)) cathedral = r;
    if (dk < 35 && r.area > 900 && (!castle || r.area > castle.area)) castle = r;
  }
  const churchWays = mapa.singulares.filter((s) => /iglesia|ermita/i.test(s.n || '') && s.p.length >= 5)
    .map((s) => ({ ...s, clean: cleanPolygon(s.p) }))
    .filter((s) => s.clean);
  const excluded = new Set();
  if (cathedral) excluded.add(cathedral.index);
  if (castle) excluded.add(castle.index);
  for (const r of records) {
    for (const ch of churchWays) {
      if (overlapCentroid(r, ch.clean, 3)) { excluded.add(r.index); break; }
    }
    const db = Math.hypot(r.center[0] - PUENTE_XY[0], r.center[1] - PUENTE_XY[1]);
    if (db < 28) excluded.add(r.index);
  }
  return { records: records.filter((r) => !excluded.has(r.index)), cathedral, castle, churchWays, excludedCount: excluded.size };
}

function flattenUnderBuildings(terreno, records) {
  let changed = 0;
  for (const r of records) {
    const base = r.baseY;
    const ix0 = Math.floor((r.bbox.minX - terreno.x0) / terreno.q) - 1;
    const ix1 = Math.ceil((r.bbox.maxX - terreno.x0) / terreno.q) + 1;
    const iz0 = Math.floor((r.bbox.minZ - terreno.z0) / terreno.q) - 1;
    const iz1 = Math.ceil((r.bbox.maxZ - terreno.z0) / terreno.q) + 1;
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      if (ix < 0 || ix >= terreno.w || iz < 0 || iz >= terreno.h) continue;
      const x = terreno.x0 + ix * terreno.q, z = terreno.z0 + iz * terreno.q;
      if (!pointInPolygon(x, z, r.p)) continue;
      const k = iz * terreno.w + ix;
      const target = base - 0.06;
      if (terreno.heights[k] > target) { terreno.heights[k] = target; changed++; }
    }
  }
  return changed;
}

function createTerrain(scene, mats, terreno, mapa, records) {
  const density = new Map();
  for (const r of records) {
    const k = Math.floor(r.center[0] / 50) + ',' + Math.floor(r.center[1] / 50);
    density.set(k, (density.get(k) || 0) + 1);
  }
  const urbanNear = (x, z) => {
    const ix = Math.floor(x / 50), iz = Math.floor(z / 50);
    let cerca = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cerca += density.get((ix + a) + ',' + (iz + b)) || 0;
    return cerca >= 4;
  };

  const green = [];
  for (const v of mapa.verde) {
    const p = cleanPolygon(v.p);
    if (p && Math.abs(polygonArea(p)) > 80) green.push({ p, bbox: bboxOf(p) });
  }
  const greenMask = new Uint8Array(terreno.w * terreno.h);
  for (const g of green) {
    const ix0 = Math.max(0, Math.floor((g.bbox.minX - terreno.x0) / terreno.q));
    const ix1 = Math.min(terreno.w - 1, Math.ceil((g.bbox.maxX - terreno.x0) / terreno.q));
    const iz0 = Math.max(0, Math.floor((g.bbox.minZ - terreno.z0) / terreno.q));
    const iz1 = Math.min(terreno.h - 1, Math.ceil((g.bbox.maxZ - terreno.z0) / terreno.q));
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const x = terreno.x0 + ix * terreno.q, z = terreno.z0 + iz * terreno.q;
      if (pointInPolygon(x, z, g.p)) greenMask[iz * terreno.w + ix] = 1;
    }
  }

  const positions = [], colors = [], uvs = [], indices = [];
  for (let iz = 0; iz < terreno.h; iz++) {
    const z = terreno.z0 + iz * terreno.q;
    for (let ix = 0; ix < terreno.w; ix++) {
      const x = terreno.x0 + ix * terreno.q;
      const y = terreno.raw(ix, iz);
      positions.push(x, y, z);
      uvs.push(x / 9, z / 9);
      const n = hash2i(ix, iz, SEMILLA + 500) * 0.16;
      let col;
      const k = iz * terreno.w + ix;
      const field = hash2i(Math.floor((x + 900) / 85), Math.floor((z + 900) / 85), SEMILLA + 700);
      if (y < -25.2) col = [0.75 + n * 0.35, 0.9 + n * 0.35, 0.6 + n * 0.2];
      else if (greenMask[k]) col = [0.78 + n * 0.3, 0.92 + n * 0.3, 0.61 + n * 0.18];
      else if (urbanNear(x, z)) col = [1.02 + n * 0.18, 0.91 + n * 0.18, 0.69 + n * 0.14];
      else if (field < 0.42) col = [1.0 + n * 0.2, 0.86 + n * 0.18, 0.62 + n * 0.14];
      else if (field < 0.68) col = [0.78 + n * 0.25, 0.91 + n * 0.25, 0.58 + n * 0.14];
      else col = [0.87 + n * 0.2, 0.92 + n * 0.22, 0.62 + n * 0.14];
      colors.push(col[0], col[1], col[2]);
    }
  }
  for (let iz = 0; iz < terreno.h - 1; iz++) for (let ix = 0; ix < terreno.w - 1; ix++) {
    const a = iz * terreno.w + ix, b = a + 1, c = a + terreno.w, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mat = mats.tierra.clone();
  mat.vertexColors = true;
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);

  // Borde de diorama: el recorte geográfico termina en una lámina vertical cálida, no en vacío accidental.
  const edgeBuilder = new GeometryBuilder();
  const x0 = terreno.x0, z0 = terreno.z0;
  const x1 = terreno.x0 + (terreno.w - 1) * terreno.q;
  const z1 = terreno.z0 + (terreno.h - 1) * terreno.q;
  const bottom = terreno.min - 5.5;
  const edgeColor = [0.88, 0.78, 0.58];
  for (let ix = 0; ix < terreno.w - 1; ix++) {
    const xa = terreno.x0 + ix * terreno.q, xb = xa + terreno.q;
    edgeBuilder.quad([xb, terreno.raw(ix + 1, 0) + 0.02, z0], [xa, terreno.raw(ix, 0) + 0.02, z0], [xa, bottom, z0], [xb, bottom, z0], edgeColor, 3.5);
    edgeBuilder.quad([xa, terreno.raw(ix, terreno.h - 1) + 0.02, z1], [xb, terreno.raw(ix + 1, terreno.h - 1) + 0.02, z1], [xb, bottom, z1], [xa, bottom, z1], edgeColor, 3.5);
  }
  for (let iz = 0; iz < terreno.h - 1; iz++) {
    const za = terreno.z0 + iz * terreno.q, zb = za + terreno.q;
    edgeBuilder.quad([x0, terreno.raw(0, iz) + 0.02, za], [x0, terreno.raw(0, iz + 1) + 0.02, zb], [x0, bottom, zb], [x0, bottom, za], edgeColor, 3.5);
    edgeBuilder.quad([x1, terreno.raw(terreno.w - 1, iz + 1) + 0.02, zb], [x1, terreno.raw(terreno.w - 1, iz) + 0.02, za], [x1, bottom, za], [x1, bottom, zb], edgeColor, 3.5);
  }
  const edgeMesh = edgeBuilder.mesh(mats.tierra, false, true);
  scene.add(edgeMesh);
  return { mesh, edgeMesh, greenCount: green.length };
}

function streetWidth(t) {
  return {
    pedestrian: 4.2, living_street: 5.2, residential: 5.4, tertiary: 6.4, secondary: 7.2,
    primary: 8, service: 3.2, footway: 2.2, path: 1.8, track: 3, steps: 2, cycleway: 2.4, unclassified: 4.8
  }[t] || 3.8;
}

function createStreets(scene, mats, terreno, mapa) {
  const base = new GeometryBuilder();
  const calzada = new GeometryBuilder();
  const bordes = new GeometryBuilder();
  let segments = 0;
  function strip(builder, a, b, width, lift, uv = 2.1) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const nx = -dz / len * width / 2, nz = dx / len * width / 2;
    const q = [
      [a[0] + nx, a[1] + nz], [a[0] - nx, a[1] - nz],
      [b[0] - nx, b[1] - nz], [b[0] + nx, b[1] + nz]
    ];
    const P = q.map((p) => [p[0], terreno.height(p[0], p[1]) + lift, p[1]]);
    builder.quad(P[0], P[1], P[2], P[3], [1, 1, 1], uv);
  }

  function offsetPoint(a, b, p, amount) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    return [p[0] - dz / len * amount, p[1] + dx / len * amount];
  }

  function addStreetSegment(a, b, width) {
    strip(base, a, b, width + 0.9, 0.045, 2.4);
    strip(calzada, a, b, width, 0.072, 2.1);
    const edge = 0.22;
    for (const side of [-1, 1]) {
      const off = side * (width / 2 + edge * 0.38);
      strip(bordes, offsetPoint(a, b, a, off), offsetPoint(a, b, b, off), edge, 0.132, 1.2);
    }
  }

  for (const way of mapa.calles) {
    const width = streetWidth(way.t);
    const cerrada = way.p.length > 5 && Math.hypot(way.p[0][0] - way.p[way.p.length - 1][0], way.p[0][1] - way.p[way.p.length - 1][1]) < 0.15;
    if (cerrada && (way.t === 'pedestrian' || way.t === 'living_street')) {
      const plaza = cleanPolygon(way.p);
      if (plaza && Math.abs(polygonArea(plaza)) > 60 && Math.abs(polygonArea(plaza)) < 12000) {
        triangulateHorizontal(plaza, (x, z) => terreno.height(x, z) + 0.072, [1, 1, 1], calzada, 2.1);
        for (let i = 0; i < way.p.length - 1; i++) {
          const a = way.p[i], b = way.p[i + 1];
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (len >= 0.2 && len <= 180) strip(bordes, a, b, 0.24, 0.132, 1.2);
        }
        continue;
      }
    }
    for (let i = 0; i < way.p.length - 1; i++) {
      const a = way.p[i], b = way.p[i + 1];
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.2 || len > 180) continue;
      addStreetSegment(a, b, width);
      segments++;
    }
  }

  const layers = [
    [base, mats.acera, 0],
    [calzada, mats.calzada, 1],
    [bordes, mats.borde, 2]
  ];
  let triangles = 0;
  for (const [builder, material, order] of layers) {
    if (!builder.triangles) continue;
    const mesh = builder.mesh(material, false, true);
    mesh.renderOrder = order;
    scene.add(mesh);
    triangles += builder.triangles;
  }
  return { segments, triangles };
}

function createHouses(scene, mats, terreno, records, collision) {
  const builders = {
    piedra: new GeometryBuilder(),
    yeso: new GeometryBuilder(),
    entramado: new GeometryBuilder(),
    teja: new GeometryBuilder(),
    zocalo: new GeometryBuilder()
  };
  const windows = [];
  const doors = [];
  const balconies = [];
  const balconyRails = [];
  const corbels = [];
  let count = 0, modernCapped = 0;
  for (const r of records) {
    const h = r.plantas * 2.8 + 0.6;
    const seed = Math.floor((r.center[0] + 900) * 13 + (r.center[1] + 900) * 7);
    const rnd = hash2i(seed, r.index, SEMILLA);
    const type = rnd < 0.48 ? 'piedra' : (rnd < 0.9 ? 'yeso' : 'entramado');
    const tone = 0.84 + hash2i(seed, 4, SEMILLA) * 0.28;
    const warm = 0.95 + hash2i(seed, 8, SEMILLA) * 0.1;
    const color = type === 'yeso'
      ? [tone * 1.08, tone * 1.04, tone * 0.92]
      : [tone * warm, tone * (0.93 + warm * 0.04), tone * (0.86 + hash2i(seed, 9, SEMILLA) * 0.12)];
    const top = extrudeFootprint(builders[type], r.p, r.baseY, h, color);

    // Zócalo de piedra y fila de imposta bajo el alero: rompen la lectura de caja plana sin multiplicar draw calls.
    addPerimeterBand(builders.zocalo, r.p, r.baseY + 0.04, r.baseY + 0.92, 0.045, [0.72, 0.68, 0.61], 1.15);
    if (h > 4.2) addPerimeterBand(builders.zocalo, r.p, top - 0.28, top + 0.02, 0.055, [0.78, 0.73, 0.65], 1.15);

    const largo = Math.max(r.bbox.maxX - r.bbox.minX, r.bbox.maxZ - r.bbox.minZ);
    const roofCap = (r.area > 260 || largo > 32) ? 1.25 : (r.plantas <= 1 ? 1.8 : 2.7);
    const roofColor = [0.78 + rnd * 0.2, 0.76 + rnd * 0.16, 0.74 + rnd * 0.12];
    roofFootprint(builders.teja, r.p, top + 0.03, roofColor, seed, roofCap);
    addRoofEaves(builders.teja, r.p, top + 0.03, roofColor, 0.42 + hash2i(seed, 12, SEMILLA) * 0.16);
    collision.addPolygon(r.p);
    count++;
    if (r.moderno && r.originalPlantas > r.plantas) modernCapped++;

    const c = centroid(r.p);
    for (let i = 0; i < r.p.length; i++) {
      const a = r.p[i], b = r.p[(i + 1) % r.p.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 3.8) continue;
      const nrm = outwardNormal(a, b, c);
      const corbelSlots = Math.floor(len / 2.3);
      for (let s = 0; s < corbelSlots; s++) {
        const t = (s + 0.5) / corbelSlots;
        corbels.push({
          x: lerp(a[0], b[0], t) + nrm[0] * 0.11,
          y: top - 0.24,
          z: lerp(a[1], b[1], t) + nrm[1] * 0.11,
          yaw: Math.atan2(nrm[0], nrm[1]),
          seed: seed + i * 211 + s
        });
      }
      const slots = Math.floor(len / 4.2);
      const floors = Math.min(r.plantas, 3);
      for (let f = 0; f < floors; f++) {
        for (let s = 0; s < slots; s++) {
          if (hash2i(seed + i * 31 + s, f * 17, SEMILLA) < 0.42) continue;
          const t = (s + 0.5) / slots;
          const x = lerp(a[0], b[0], t) + nrm[0] * 0.078;
          const z = lerp(a[1], b[1], t) + nrm[1] * 0.078;
          const y = r.baseY + 1.55 + f * 2.8;
          if (y < top - 0.8) {
            const wseed = seed + s * 3 + f + i * 97;
            const shutter = hash2i(wseed, 21, SEMILLA) < 0.48;
            windows.push({ x, y, z, yaw: Math.atan2(nrm[0], nrm[1]), seed: wseed, shutter });
            if (f === 1 && hash2i(wseed, 43, SEMILLA) < 0.24) {
              const b = { x: x + nrm[0] * 0.025, y: y - 0.69, z: z + nrm[1] * 0.025, yaw: Math.atan2(nrm[0], nrm[1]), seed: wseed };
              const bsc = 0.86 + hash2i(wseed, 8, SEMILLA) * 0.22;
              const lxAxis = Math.cos(b.yaw), lzAxis = -Math.sin(b.yaw);
              const nx = Math.sin(b.yaw), nz = Math.cos(b.yaw);
              const rail = (lx, ly, lz, sx, sy, sz) => balconyRails.push({
                x: b.x + lxAxis * lx + nx * lz,
                y: b.y + ly,
                z: b.z + lzAxis * lx + nz * lz,
                yaw: b.yaw,
                sx: sx * bsc,
                sy: sy * bsc,
                sz: sz * bsc
              });
              rail(0, 0.46, 0.58, 1.42, 0.06, 0.06);
              rail(-0.68, 0.23, 0.58, 0.06, 0.46, 0.06);
              rail(0, 0.23, 0.58, 0.05, 0.46, 0.05);
              rail(0.68, 0.23, 0.58, 0.06, 0.46, 0.06);
              rail(-0.7, 0.45, 0.3, 0.05, 0.05, 0.58);
              rail(0.7, 0.45, 0.3, 0.05, 0.05, 0.58);
              balconies.push(b);
            }
          }
        }
      }
      if (len > 5 && hash2i(seed, i, SEMILLA + 99) < 0.22 && doors.length < 6500) {
        const t = 0.28 + hash2i(seed, i + 3, SEMILLA) * 0.44;
        doors.push({
          x: lerp(a[0], b[0], t) + nrm[0] * 0.092,
          y: r.baseY + 1.08,
          z: lerp(a[1], b[1], t) + nrm[1] * 0.092,
          yaw: Math.atan2(nrm[0], nrm[1]),
          seed: seed + i * 13
        });
      }
    }
  }

  const meshes = [];
  for (const [name, builder] of Object.entries(builders)) {
    if (!builder.triangles) continue;
    const mesh = builder.mesh(name === 'zocalo' ? mats.silleria : mats[name], true, true);
    scene.add(mesh);
    meshes.push({ name, triangles: builder.triangles });
  }

  const dummy = new THREE.Object3D();
  const winGeo = new THREE.PlaneGeometry(0.86, 1.1);
  const plainWindows = windows.filter((w) => !w.shutter);
  const shutterWindows = windows.filter((w) => w.shutter);
  const frameMatrices = [];
  const pushFramePart = (w, scale, lx, ly, sx, sy, sz) => {
    const lxAxis = Math.cos(w.yaw);
    const lzAxis = -Math.sin(w.yaw);
    const nx = Math.sin(w.yaw);
    const nz = Math.cos(w.yaw);
    dummy.position.set(w.x + lxAxis * lx + nx * 0.025, w.y + ly, w.z + lzAxis * lx + nz * 0.025);
    dummy.rotation.set(0, w.yaw, 0);
    dummy.scale.set(sx * scale, sy * scale, sz);
    dummy.updateMatrix();
    frameMatrices.push(dummy.matrix.clone());
  };
  const pushWindowFrame = (w, scale) => {
    pushFramePart(w, scale, 0, 0.58, 1.08, 0.11, 0.12);
    pushFramePart(w, scale, 0, -0.58, 1.14, 0.12, 0.15);
  };
  let windowMeshCount = 0;
  for (const [list, material] of [[plainWindows, mats.ventana], [shutterWindows, mats.ventanaContraventana]]) {
    if (!list.length) continue;
    const winMesh = new THREE.InstancedMesh(winGeo, material, list.length);
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      dummy.position.set(w.x, w.y, w.z);
      dummy.rotation.set(0, w.yaw, 0);
      const sc = 0.84 + hash2i(w.seed, 1, SEMILLA) * 0.25;
      dummy.scale.set(sc, sc, 1);
      dummy.updateMatrix();
      winMesh.setMatrixAt(i, dummy.matrix);
      pushWindowFrame(w, sc);
    }
    winMesh.castShadow = false;
    winMesh.receiveShadow = true;
    scene.add(winMesh);
    windowMeshCount += list.length;
  }

  let frameTriangles = 0;
  if (frameMatrices.length) {
    const frameGeo = new THREE.BoxGeometry(1, 1, 1);
    frameTriangles = 12 * frameMatrices.length;
    const frameMesh = new THREE.InstancedMesh(frameGeo, mats.silleria, frameMatrices.length);
    for (let i = 0; i < frameMatrices.length; i++) frameMesh.setMatrixAt(i, frameMatrices[i]);
    frameMesh.castShadow = false;
    frameMesh.receiveShadow = true;
    scene.add(frameMesh);
  }

  const doorGeo = new THREE.PlaneGeometry(1.42, 2.16);
  const doorMesh = new THREE.InstancedMesh(doorGeo, mats.puerta, doors.length);
  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    dummy.position.set(d.x, d.y, d.z);
    dummy.rotation.set(0, d.yaw, 0);
    const sc = 0.92 + hash2i(d.seed, 4, SEMILLA) * 0.13;
    dummy.scale.set(sc, sc, 1);
    dummy.updateMatrix();
    doorMesh.setMatrixAt(i, dummy.matrix);
  }
  doorMesh.castShadow = false;
  doorMesh.receiveShadow = true;
  scene.add(doorMesh);

  let corbelTriangles = 0;
  if (corbels.length) {
    const corbelGeo = new THREE.BoxGeometry(0.22, 0.3, 0.52);
    corbelTriangles = 12 * corbels.length;
    const corbelMesh = new THREE.InstancedMesh(corbelGeo, mats.silleria, corbels.length);
    for (let i = 0; i < corbels.length; i++) {
      const c = corbels[i];
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, c.yaw, 0);
      const sc = 0.86 + hash2i(c.seed, 5, SEMILLA) * 0.22;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      corbelMesh.setMatrixAt(i, dummy.matrix);
    }
    corbelMesh.castShadow = false;
    corbelMesh.receiveShadow = true;
    scene.add(corbelMesh);
  }

  let balconyTriangles = 0;
  if (balconies.length) {
    const balconyGeo = createBalconyGeometry();
    balconyTriangles = Math.round((balconyGeo.index ? balconyGeo.index.count : balconyGeo.attributes.position.count) / 3) * balconies.length;
    const balconyMesh = new THREE.InstancedMesh(balconyGeo, mats.madera, balconies.length);
    for (let i = 0; i < balconies.length; i++) {
      const b = balconies[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      const sc = 0.86 + hash2i(b.seed, 8, SEMILLA) * 0.22;
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      balconyMesh.setMatrixAt(i, dummy.matrix);
    }
    balconyMesh.castShadow = true;
    balconyMesh.receiveShadow = true;
    scene.add(balconyMesh);
  }

  let railTriangles = 0;
  if (balconyRails.length) {
    const railGeo = new THREE.BoxGeometry(1, 1, 1);
    railTriangles = 12 * balconyRails.length;
    const railMesh = new THREE.InstancedMesh(railGeo, mats.hierro, balconyRails.length);
    for (let i = 0; i < balconyRails.length; i++) {
      const r = balconyRails[i];
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(0, r.yaw, 0);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      railMesh.setMatrixAt(i, dummy.matrix);
    }
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    scene.add(railMesh);
  }

  return {
    count,
    modernCapped,
    windows: windows.length,
    doors: doors.length,
    balconies: balconies.length,
    corbels: corbels.length,
    meshes,
    triangles: meshes.reduce((a, b) => a + b.triangles, 0) + windows.length * 2 + doors.length * 2 + balconyTriangles + corbelTriangles + frameTriangles + railTriangles
  };
}

function createVegetation(scene, mats, terreno, mapa, collision) {
  const candidates = [];
  for (const v of mapa.verde) {
    const p = cleanPolygon(v.p);
    if (!p) continue;
    const area = Math.abs(polygonArea(p));
    if (area < 260) continue;
    const b = bboxOf(p);
    if (b.maxX < -735 || b.minX > 735 || b.maxZ < -735 || b.minZ > 735) continue;
    const step = area > 10000 ? 19 : (area > 2500 ? 14 : 9);
    const ix0 = Math.floor(b.minX / step), ix1 = Math.ceil(b.maxX / step);
    const iz0 = Math.floor(b.minZ / step), iz1 = Math.ceil(b.maxZ / step);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const h = hash2i(ix, iz, SEMILLA + 1200);
      const x = ix * step + (h - 0.5) * step * 0.62;
      const z = iz * step + (hash2i(ix, iz, SEMILLA + 1201) - 0.5) * step * 0.62;
      const lim = mapa.limites;
      if (lim && (x < lim.minX || x > lim.maxX || z < lim.minZ || z > lim.maxZ)) continue;
      if (!pointInPolygon(x, z, p)) continue;
      if (collision.blocked(x, z, 0.55)) continue;
      candidates.push({ x, z, seed: ix * 8191 + iz * 131 });
    }
  }
  const maxTrees = 850;
  const trees = candidates.length > maxTrees
    ? candidates.filter((t) => hash2i(t.seed, 1, SEMILLA) < maxTrees / candidates.length)
    : candidates;
  if (!trees.length) return { count: 0, triangles: 0 };

  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.22, 2.6, 7);
  const leafGeo = new THREE.IcosahedronGeometry(1.45, 1);
  const cypressGeo = new THREE.ConeGeometry(0.86, 3.8, 8);
  const roundTrees = trees.filter((t) => hash2i(t.seed, 4, SEMILLA) >= 0.24);
  const cypresses = trees.filter((t) => hash2i(t.seed, 4, SEMILLA) < 0.24);
  const trunks = new THREE.InstancedMesh(trunkGeo, mats.tronco, trees.length);
  const leaves = new THREE.InstancedMesh(leafGeo, mats.hoja, roundTrees.length);
  const cypressMesh = new THREE.InstancedMesh(cypressGeo, mats.hoja, cypresses.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    const y = terreno.height(t.x, t.z);
    const sc = 0.78 + hash2i(t.seed, 5, SEMILLA) * 0.58;
    dummy.position.set(t.x, y + 1.28 * sc, t.z);
    dummy.rotation.set(0, hash2i(t.seed, 6, SEMILLA) * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    collision.addCircle(t.x, t.z, 0.24 * sc);
  }
  for (let i = 0; i < roundTrees.length; i++) {
    const t = roundTrees[i];
    const y = terreno.height(t.x, t.z);
    const sc = 0.82 + hash2i(t.seed, 5, SEMILLA) * 0.62;
    dummy.position.set(t.x, y + (2.55 + hash2i(t.seed, 7, SEMILLA) * 0.55) * sc, t.z);
    dummy.rotation.set(hash2i(t.seed, 8, SEMILLA) * 0.12, hash2i(t.seed, 6, SEMILLA) * Math.PI * 2, hash2i(t.seed, 9, SEMILLA) * 0.12);
    dummy.scale.set(sc * (0.9 + hash2i(t.seed, 10, SEMILLA) * 0.35), sc * (0.82 + hash2i(t.seed, 11, SEMILLA) * 0.42), sc * (0.9 + hash2i(t.seed, 12, SEMILLA) * 0.35));
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.22 + hash2i(t.seed, 13, SEMILLA) * 0.07, 0.34 + hash2i(t.seed, 14, SEMILLA) * 0.18, 0.28 + hash2i(t.seed, 15, SEMILLA) * 0.12);
    leaves.setColorAt(i, color);
  }
  for (let i = 0; i < cypresses.length; i++) {
    const t = cypresses[i];
    const y = terreno.height(t.x, t.z);
    const sc = 0.84 + hash2i(t.seed, 5, SEMILLA) * 0.55;
    dummy.position.set(t.x, y + 2.55 * sc, t.z);
    dummy.rotation.set(0, hash2i(t.seed, 6, SEMILLA) * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    cypressMesh.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.24 + hash2i(t.seed, 13, SEMILLA) * 0.05, 0.34, 0.24 + hash2i(t.seed, 15, SEMILLA) * 0.08);
    cypressMesh.setColorAt(i, color);
  }
  for (const m of [trunks, leaves, cypressMesh]) {
    if (!m.count) continue;
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }
  const leafTri = Math.round((leafGeo.index ? leafGeo.index.count : leafGeo.attributes.position.count) / 3) * roundTrees.length;
  const cypTri = Math.round((cypressGeo.index ? cypressGeo.index.count : cypressGeo.attributes.position.count) / 3) * cypresses.length;
  const trunkTri = Math.round((trunkGeo.index ? trunkGeo.index.count : trunkGeo.attributes.position.count) / 3) * trees.length;
  return { count: trees.length, triangles: trunkTri + leafTri + cypTri };
}

function createStreetLights(scene, mats, terreno, mapa, collision) {
  const positions = [];
  const types = new Set(['pedestrian', 'living_street', 'residential']);
  for (const way of mapa.calles) {
    if (!types.has(way.t)) continue;
    const width = streetWidth(way.t);
    let acc = 0;
    let next = 9 + hash2i(Math.round(way.p[0][0] * 10), Math.round(way.p[0][1] * 10), SEMILLA) * 10;
    for (let i = 0; i < way.p.length - 1; i++) {
      const a = way.p[i], b = way.p[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5 || len > 180) continue;
      while (acc + len >= next) {
        const t = (next - acc) / len;
        const x0 = lerp(a[0], b[0], t), z0 = lerp(a[1], b[1], t);
        const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
        const side = (positions.length % 2 ? -1 : 1);
        const x = x0 + nx * side * (width / 2 - 0.34);
        const z = z0 + nz * side * (width / 2 - 0.34);
        const lim = mapa.limites;
        if ((!lim || (x >= lim.minX && x <= lim.maxX && z >= lim.minZ && z <= lim.maxZ)) && !collision.blocked(x, z, 0.28)) {
          positions.push({ x, z, seed: positions.length * 37 + i });
          collision.addCircle(x, z, 0.14);
        }
        next += 27 + hash2i(positions.length, i, SEMILLA + 40) * 11;
      }
      acc += len;
    }
  }
  if (!positions.length) return { count: 0, triangles: 0 };
  const postGeo = new THREE.CylinderGeometry(0.055, 0.09, 3.05, 7);
  const lampGeo = new THREE.BoxGeometry(0.32, 0.4, 0.32);
  const capGeo = new THREE.ConeGeometry(0.27, 0.22, 4);
  const posts = new THREE.InstancedMesh(postGeo, mats.hierro, positions.length);
  const lamps = new THREE.InstancedMesh(lampGeo, mats.farol, positions.length);
  const caps = new THREE.InstancedMesh(capGeo, mats.hierro, positions.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < positions.length; i++) {
    const p = positions[i];
    const y = terreno.height(p.x, p.z);
    const yaw = hash2i(p.seed, 2, SEMILLA) * Math.PI * 2;
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(p.x, y + 1.52, p.z);
    dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, y + 3.03, p.z);
    dummy.updateMatrix(); lamps.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, y + 3.32, p.z);
    dummy.updateMatrix(); caps.setMatrixAt(i, dummy.matrix);
  }
  for (const m of [posts, lamps, caps]) {
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  }
  const tri = positions.length * (14 + 12 + 16);
  return { count: positions.length, triangles: tri };
}

function createArchGeometry(width, height) {
  const r = width / 2;
  const straight = Math.max(0.01, height - r);
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(-r, straight);
  shape.absarc(0, straight, r, Math.PI, 0, true);
  shape.lineTo(r, 0);
  shape.lineTo(-r, 0);
  return new THREE.ShapeGeometry(shape, 16);
}

function createGallonDome(radius, segments = 64, rings = 22) {
  const positions = [], uvs = [], indices = [];
  for (let y = 0; y <= rings; y++) {
    const phi = (y / rings) * Math.PI * 0.5;
    for (let s = 0; s <= segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      const lobe = 1 + 0.12 * Math.cos(theta * 16) * Math.sin(phi);
      const rr = radius * Math.sin(phi) * lobe;
      const yy = radius * 1.12 * Math.cos(phi);
      positions.push(Math.cos(theta) * rr, yy, Math.sin(theta) * rr);
      uvs.push(s / segments * 5, y / rings * 2.4);
    }
  }
  for (let y = 0; y < rings; y++) for (let s = 0; s < segments; s++) {
    const a = y * (segments + 1) + s;
    const b = a + segments + 1;
    indices.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function addMesh(scene, mesh, x, y, z, ry = 0) {
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  scene.add(mesh);
  return mesh;
}

function buildCathedral(scene, mats, rec, collision) {
  const builder = new GeometryBuilder();
  const base = rec.baseY - 0.1;
  const top = extrudeFootprint(builder, rec.p, base, 13.8, [1.08, 1.03, 0.92]);
  roofFootprint(builder, rec.p, top + 0.02, [0.95, 0.9, 0.82], 777);
  const cx = -392.8, cz = 264.5;
  const b = rec.bbox;
  const towerX = b.maxX - 11, towerZ = b.minZ + 11;
  addBox(builder, towerX, base + 15, towerZ, 10.5, 30, 10.5, 0, [0.98, 0.94, 0.86], 2.2);
  addBox(builder, towerX, base + 30.8, towerZ, 11.5, 1.5, 11.5, 0, [0.9, 0.86, 0.78], 2.2);
  for (const dx of [-4.2, 4.2]) for (const dz of [-4.2, 4.2]) addBox(builder, towerX + dx, base + 32.3, towerZ + dz, 1.3, 2.3, 1.3, 0, [0.9, 0.86, 0.78], 1.5);
  // Ventanales románicos, marcos y contrafuertes sobre las fachadas reales de la huella catastral.
  const centroCatedral = centroid(rec.p);
  const ventanasCatedral = [];
  const contrafuertes = [];
  let ultimaVentanaC = null;
  let ultimoContrafuerteC = null;
  for (let i = 0; i < rec.p.length; i++) {
    const a = rec.p[i], b = rec.p[(i + 1) % rec.p.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 2) continue;
    const nrm = outwardNormal(a, b, centroCatedral);
    const yawWall = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    const slots = len >= 8 ? Math.max(1, Math.floor(len / 10.5)) : 1;
    for (let k = 0; k < slots; k++) {
      const t = (k + 0.5) / slots;
      const x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t);
      if (ultimaVentanaC && Math.hypot(x - ultimaVentanaC[0], z - ultimaVentanaC[1]) < 8.2) continue;
      ventanasCatedral.push({ x: x + nrm[0] * 0.28, z: z + nrm[1] * 0.28, y: base + 4.1, yaw: Math.atan2(nrm[0], nrm[1]), seed: i * 31 + k });
      ultimaVentanaC = [x, z];
    }
    const nb = len >= 8 ? Math.max(1, Math.floor(len / 16)) : 1;
    for (let k = 0; k < nb; k++) {
      const t = (k + 0.5) / nb;
      const x = lerp(a[0], b[0], t) + nrm[0] * 0.58;
      const z = lerp(a[1], b[1], t) + nrm[1] * 0.58;
      if (ultimoContrafuerteC && Math.hypot(x - ultimoContrafuerteC[0], z - ultimoContrafuerteC[1]) < 12.5) continue;
      contrafuertes.push({ x, z, yawWall, seed: i * 47 + k });
      ultimoContrafuerteC = [x, z];
    }
  }
  for (const bf of contrafuertes) {
    const hb = 7.2 + hash2i(bf.seed, 4, SEMILLA) * 2.4;
    addBox(builder, bf.x, base + hb / 2, bf.z, 1.25, hb, 1.05, bf.yawWall, [0.9, 0.86, 0.76], 1.5);
    addBox(builder, bf.x, base + hb + 0.34, bf.z, 1.55, 0.68, 1.25, bf.yawWall, [0.82, 0.78, 0.68], 1.5);
  }

  const mesh = builder.mesh(mats.silleria, true, true);
  scene.add(mesh);

  const dummyC = new THREE.Object3D();
  const marcoGeo = createArchGeometry(1.35, 3.45);
  const huecoGeo = createArchGeometry(0.86, 2.88);
  const marcos = new THREE.InstancedMesh(marcoGeo, mats.silleriaOscura, ventanasCatedral.length);
  const huecos = new THREE.InstancedMesh(huecoGeo, mats.oscuro, ventanasCatedral.length);
  for (let i = 0; i < ventanasCatedral.length; i++) {
    const w = ventanasCatedral[i];
    const nx = Math.sin(w.yaw), nz = Math.cos(w.yaw);
    dummyC.position.set(w.x, w.y, w.z);
    dummyC.rotation.set(0, w.yaw, 0);
    dummyC.scale.set(1, 1, 1);
    dummyC.updateMatrix();
    marcos.setMatrixAt(i, dummyC.matrix);
    dummyC.position.set(w.x + nx * 0.055, w.y + 0.25, w.z + nz * 0.055);
    dummyC.updateMatrix();
    huecos.setMatrixAt(i, dummyC.matrix);
  }
  marcos.receiveShadow = true;
  huecos.receiveShadow = true;
  scene.add(marcos, huecos);

  // Puerta este, orientada a la plaza y al punto de aparición.
  const puertaX = -352.42, puertaZ = 255.55;
  const yawPuerta = Math.PI / 2;
  const marcoPuerta = new THREE.Mesh(createArchGeometry(3.25, 5.55), mats.silleria);
  marcoPuerta.position.set(puertaX + 0.24, base + 0.05, puertaZ);
  marcoPuerta.rotation.y = yawPuerta;
  const hojaPuerta = new THREE.Mesh(createArchGeometry(2.42, 4.86), mats.oscuro);
  hojaPuerta.position.set(puertaX + 0.31, base + 0.18, puertaZ);
  hojaPuerta.rotation.y = yawPuerta;
  scene.add(marcoPuerta, hojaPuerta);

  const drumY = base + 16.3;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.7, 6.4, 32, 1, false), mats.silleria);
  drum.position.set(cx, drumY + 3.2, cz);
  drum.castShadow = drum.receiveShadow = true;
  scene.add(drum);

  const archGeo = createArchGeometry(0.95, 2.35);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const nx = Math.cos(a), nz = Math.sin(a);
    const w = new THREE.Mesh(archGeo, mats.vidrio);
    w.position.set(cx + nx * 8.48, drumY + 1.2, cz + nz * 8.48);
    w.rotation.y = Math.atan2(nx, nz);
    scene.add(w);
  }

  const dome = new THREE.Mesh(createGallonDome(9.1), mats.escamas);
  dome.position.set(cx, drumY + 6.25, cz);
  dome.castShadow = dome.receiveShadow = true;
  scene.add(dome);
  const baseCimborrio = new THREE.Mesh(new THREE.CircleGeometry(9.05, 48), mats.silleria);
  baseCimborrio.rotation.x = -Math.PI / 2;
  baseCimborrio.position.set(cx, drumY + 6.22, cz);
  baseCimborrio.receiveShadow = true;
  scene.add(baseCimborrio);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 2.2, 12), mats.silleria);
  lantern.position.set(cx, drumY + 16.2, cz);
  lantern.castShadow = true;
  scene.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.8, 2.1, 12), mats.escamas);
  cap.position.set(cx, drumY + 18.1, cz);
  cap.castShadow = true;
  scene.add(cap);

  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tx = cx + sx * 8.2, tz = cz + sz * 8.2;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 5.2, 10), mats.silleria);
    t.position.set(tx, drumY + 4.7, tz);
    t.castShadow = t.receiveShadow = true;
    scene.add(t);
    const c = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.2, 10), mats.escamas);
    c.position.set(tx, drumY + 8.35, tz);
    c.castShadow = true;
    scene.add(c);
  }

  collision.addPolygon(rec.p);
  collision.addCircle(towerX, towerZ, 6.2);
  return { triangles: builder.triangles, center: [cx, cz], top: drumY + 18 };
}

function wallSegment(builder, collision, ax, az, bx, bz, terrain, height, thickness, color, merlons = true, skipCollision = false) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  if (len < 0.4) return;
  const mx = (ax + bx) / 2, mz = (az + bz) / 2;
  const yaw = -Math.atan2(dz, dx);
  const base = Math.min(terrain.height(ax, az), terrain.height(bx, bz), terrain.height(mx, mz)) - 0.45;
  addBox(builder, mx, base + height / 2, mz, len + 0.18, height, thickness, yaw, color, 2.3);
  if (merlons) {
    const n = Math.max(1, Math.floor(len / 3.4));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = lerp(ax, bx, t), z = lerp(az, bz, t);
      addBox(builder, x, base + height + 0.38, z, 1.05, 0.76, thickness * 0.72, yaw, color, 1.4);
    }
  }
  if (!skipCollision) collision.addSegment(ax, az, bx, bz, thickness / 2);
}

function buildCastle(scene, mats, terrain, rec, collision) {
  const builder = new GeometryBuilder();
  const pts = rec.p;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    wallSegment(builder, collision, a[0], a[1], b[0], b[1], terrain, 7.2, 3.0, [1.04, 0.98, 0.88], true);
  }
  const bb = rec.bbox;
  const corners = [
    [bb.minX + 4, bb.minZ + 4], [bb.maxX - 4, bb.minZ + 5],
    [bb.minX + 5, bb.maxZ - 5], [bb.maxX - 5, bb.maxZ - 4]
  ];
  for (const [x, z] of corners) {
    const base = terrain.height(x, z) - 0.3;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.8, 11.5, 10), mats.silleria);
    tower.position.set(x, base + 5.75, z);
    tower.castShadow = tower.receiveShadow = true;
    scene.add(tower);
    collision.addCircle(x, z, 4.8);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2;
      addBox(builder, x + Math.cos(a) * 3.9, base + 11.9, z + Math.sin(a) * 3.9, 1.1, 1.1, 0.8, -a, [0.96, 0.9, 0.8], 1.5);
    }
  }
  const keepX = (bb.minX + bb.maxX) / 2 + 4, keepZ = (bb.minZ + bb.maxZ) / 2;
  const keepBase = terrain.height(keepX, keepZ) - 0.2;
  addBox(builder, keepX, keepBase + 6, keepZ, 18, 12, 13, -0.12, [0.92, 0.87, 0.78], 2.2);
  addBox(builder, keepX, keepBase + 12.7, keepZ, 19, 1.4, 14, -0.12, [0.88, 0.82, 0.72], 2.2);
  const mesh = builder.mesh(mats.silleria, true, true);
  scene.add(mesh);
  collision.addPolygon(rec.p);
  return { triangles: builder.triangles, center: [(bb.minX + bb.maxX) / 2, (bb.minZ + bb.maxZ) / 2] };
}

function buildCityWalls(scene, mats, terrain, mapa, collision) {
  const builder = new GeometryBuilder();
  const gates = [
    [151, 130, 11], [-356, 324, 9], [-17, -226, 9], [106, -321, 9], [258, -13, 9], [668, 20, 9]
  ];
  const done = new Set();
  let segments = 0, walls = 0;
  for (const w of mapa.murallas) {
    if (!/muralla/i.test(w.n || '')) continue;
    walls++;
    for (let i = 0; i < w.p.length - 1; i++) {
      const a = w.p[i], b = w.p[i + 1];
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const key = [Math.round(a[0]), Math.round(a[1]), Math.round(b[0]), Math.round(b[1])].sort().join(',');
      if (done.has(key)) continue;
      done.add(key);
      let gate = false;
      for (const g of gates) if (Math.hypot(mx - g[0], mz - g[1]) < g[2]) gate = true;
      if (gate) continue;
      wallSegment(builder, collision, a[0], a[1], b[0], b[1], terrain, 5.4, 2.25, [0.92, 0.88, 0.8], true);
      segments++;
    }
  }
  const mesh = builder.mesh(mats.silleria, true, true);
  scene.add(mesh);
  return { walls, segments, triangles: builder.triangles };
}

function buildChurches(scene, mats, terrain, churchWays, collision) {
  const builder = new GeometryBuilder();
  const roof = new GeometryBuilder();
  const names = [];
  for (const ch of churchWays) {
    const c = centroid(ch.clean);
    if (Math.abs(c[0]) > 730 || Math.abs(c[1]) > 730) continue;
    const base = terrain.minInPolygon(ch.clean) - 0.05;
    const top = extrudeFootprint(builder, ch.clean, base, 7.4, [1.04, 1.0, 0.9]);
    roofFootprint(roof, ch.clean, top + 0.02, [0.9, 0.86, 0.78], names.length + 31);
    const bb = bboxOf(ch.clean);
    const tx = bb.minX + 2.8, tz = bb.minZ + 2.8;
    const tb = terrain.height(tx, tz) - 0.25;
    addBox(builder, tx, tb + 7.1, tz, 5.2, 14.2, 5.2, 0, [0.96, 0.92, 0.84], 2.2);
    addBox(builder, tx, tb + 14.8, tz, 5.8, 1.1, 5.8, 0, [0.88, 0.84, 0.76], 2.2);
    const apseX = bb.maxX - 1.5, apseZ = (bb.minZ + bb.maxZ) / 2;
    const apse = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.2, 6.4, 12, 1, false, 0, Math.PI), mats.piedra);
    apse.position.set(apseX, base + 3.2, apseZ);
    apse.rotation.y = Math.PI / 2;
    apse.castShadow = apse.receiveShadow = true;
    scene.add(apse);
    collision.addPolygon(ch.clean);
    collision.addCircle(tx, tz, 3.2);
    names.push(ch.n);
  }
  const mesh = builder.mesh(mats.piedra, true, true);
  const roofMesh = roof.mesh(mats.teja, true, true);
  scene.add(mesh, roofMesh);
  return { names, count: names.length, triangles: builder.triangles + roof.triangles };
}

function bridgeDeckY(z, z0, z1) {
  const t = clamp((z - z0) / (z1 - z0), 0, 1);
  return lerp(-19.35, -19.0, t) + Math.sin(t * Math.PI) * 0.72;
}

function buildBridge(scene, mats, mapa, collision, terrain) {
  const src = mapa.singulares.find((s) => s.n === 'Puente de Piedra' && s.p.length > 80);
  if (!src) return { bridge: null, triangles: 0, arches: 0 };
  let pts = src.p.slice();
  if (Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.1) pts.pop();
  const bb = bboxOf(pts);
  const z0 = bb.minZ, z1 = bb.maxZ;
  const deckYAt = (z) => bridgeDeckY(z, z0, z1);

  const deckBuilder = new GeometryBuilder();
  triangulateHorizontal(pts, (x, z) => deckYAt(z) + 0.08, [1.05, 1.02, 0.95], deckBuilder, 2.1);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    deckBuilder.quad(
      [a[0], deckYAt(a[1]) - 0.58, a[1]],
      [b[0], deckYAt(b[1]) - 0.58, b[1]],
      [b[0], deckYAt(b[1]) + 0.07, b[1]],
      [a[0], deckYAt(a[1]) + 0.07, a[1]],
      [0.9, 0.86, 0.78], 2.1
    );
  }
  const deck = deckBuilder.mesh(mats.empedrado, true, true);
  scene.add(deck);

  const L = z1 - z0;
  const centerX = (bb.minX + bb.maxX) / 2;
  const bottomAbsAt = (z) => Math.min(terrain.height(centerX, z) - 0.5, deckYAt(z) - 0.72);
  const bottomSamples = [];
  for (let i = 0; i <= 32; i++) bottomSamples.push(bottomAbsAt(z0 + L * i / 32));
  const bottom = Math.min(...bottomSamples) - 0.12;
  const topRel = Math.max(...pts.map((p) => deckYAt(p[1]))) - bottom + 0.18;
  const shape = new THREE.Shape();
  shape.moveTo(0, bottomSamples[0] - bottom);
  for (let i = 1; i <= 32; i++) shape.lineTo(L * i / 32, bottomSamples[i] - bottom);
  shape.lineTo(L, topRel);
  shape.lineTo(0, topRel);
  shape.lineTo(0, bottomSamples[0] - bottom);
  const archCount = 16;
  for (let i = 0; i < archCount; i++) {
    const bay = L / archCount;
    const cx = (i + 0.5) * bay;
    const zc = z0 + cx;
    const localBottom = bottomAbsAt(zc) - bottom;
    const spring = AGUA_Y - 3.55 - bottom;
    const apex = Math.min(deckYAt(zc) - 1.25 - bottom, topRel - 0.85);
    if (apex < spring + 1.2 || localBottom > spring - 0.25) continue;
    const r = bay * 0.39;
    const hole = new THREE.Path();
    hole.moveTo(cx - r, localBottom + 0.05);
    hole.lineTo(cx - r, spring);
    hole.quadraticCurveTo(cx - r * 0.96, spring + (apex - spring) * 0.92, cx, apex);
    hole.quadraticCurveTo(cx + r * 0.96, spring + (apex - spring) * 0.92, cx + r, spring);
    hole.lineTo(cx + r, localBottom + 0.05);
    hole.lineTo(cx - r, localBottom + 0.05);
    shape.holes.push(hole);
  }
  const sideGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false, curveSegments: 8 });
  sideGeo.rotateY(-Math.PI / 2);
  for (const x of [centerX - 3.65, centerX + 3.65]) {
    const side = new THREE.Mesh(sideGeo, mats.silleria);
    side.position.set(x, bottom, z0);
    side.castShadow = side.receiveShadow = true;
    scene.add(side);
  }

  const fills = new GeometryBuilder();
  for (const zc of [z0 + 15, z1 - 15]) {
    const fillBottom = bottomAbsAt(zc) - 0.2;
    const fillTop = deckYAt(zc) - 0.52;
    if (fillTop > fillBottom) addBox(fills, centerX, (fillBottom + fillTop) / 2, zc, 7.35, fillTop - fillBottom, 30, 0, [0.82, 0.78, 0.68], 2.1);
  }
  const fillMesh = fills.mesh(mats.silleria, true, true);
  scene.add(fillMesh);

  const wedgeGeo = new THREE.BufferGeometry();
  const h = 4.3;
  wedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -2.8, 0, 0, 0, 0, -1.0, 0, 0, 1.0,
    -2.8, h, 0, 0, h, -1.0, 0, h, 1.0
  ], 3));
  wedgeGeo.setIndex([0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5]);
  wedgeGeo.computeVertexNormals();
  const wedges = new THREE.InstancedMesh(wedgeGeo, mats.silleria, (archCount - 1) * 2);
  const dummy = new THREE.Object3D();
  let wi = 0;
  for (let i = 1; i < archCount; i++) {
    const z = z0 + i * L / archCount;
    for (const sideSign of [-1, 1]) {
      dummy.position.set(centerX + sideSign * 4.0 + (sideSign < 0 ? 2.8 : -2.8), bottom + 0.05, z);
      dummy.rotation.set(0, sideSign < 0 ? 0 : Math.PI, 0);
      dummy.updateMatrix();
      wedges.setMatrixAt(wi++, dummy.matrix);
    }
  }
  wedges.castShadow = wedges.receiveShadow = true;
  scene.add(wedges);

  let northIdx = 0;
  for (let i = 0; i < pts.length; i++) if (pts[i][1] < pts[northIdx][1]) northIdx = i;
  const east = pts.slice(0, Math.max(1, northIdx - 3));
  const west = pts.slice(northIdx);
  const parapet = new GeometryBuilder();
  for (const line of [east, west]) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5) continue;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const yaw = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      const y = deckYAt(mz) + 0.48;
      addBox(parapet, mx, y, mz, len + 0.1, 0.82, 0.34, yaw, [0.93, 0.89, 0.8], 1.5);
      collision.addSegment(a[0], a[1], b[0], b[1], 0.22);
    }
  }
  const parapetMesh = parapet.mesh(mats.silleria, true, true);
  scene.add(parapetMesh);

  const bridge = {
    points: pts,
    z0,
    z1,
    centerX,
    deckYAt,
    isOn(x, z, margin = 0) {
      if (pointInPolygon(x, z, pts)) return true;
      if (margin <= 0) return false;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if (distancePointSegment2(x, z, a[0], a[1], b[0], b[1]) < margin) return true;
      }
      return false;
    }
  };
  return { bridge, triangles: deckBuilder.triangles + parapet.triangles, arches: archCount };
}

function createWaterGeometry(mapa) {
  const river = mapa.agua.find((a) => a.n === 'Río Duero' && a.p.length > 100) || mapa.agua[0];
  if (!river) return null;
  const pts = [];
  let first = 0, last = river.p.length - 1;
  for (let i = 0; i < river.p.length; i++) {
    if (Math.abs(river.p[i][0]) < 1150 && Math.abs(river.p[i][1]) < 1150) { first = Math.max(0, i - 1); break; }
  }
  for (let i = river.p.length - 1; i >= 0; i--) {
    if (Math.abs(river.p[i][0]) < 1150 && Math.abs(river.p[i][1]) < 1150) { last = Math.min(river.p.length - 1, i + 1); break; }
  }
  for (let i = first; i <= last; i++) pts.push(river.p[i]);
  const width = 128;
  const positions = [], uvs = [], indices = [];
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    const dx = next[0] - prev[0], dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len * width / 2, nz = dx / len * width / 2;
    if (i) dist += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    positions.push(p[0] + nx, p[1] + nz, 0, p[0] - nx, p[1] - nz, 0);
    uvs.push(0, dist / 30, width / 30, dist / 30);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function construirMundo(scene, mats, mapa, terreno) {
  const collision = new CollisionWorld(10);
  const prep = prepareBuildings(mapa);
  for (const r of prep.records) r.baseY = terreno.minInPolygon(r.p);
  if (prep.cathedral) prep.cathedral.baseY = terreno.minInPolygon(prep.cathedral.p);
  if (prep.castle) prep.castle.baseY = terreno.minInPolygon(prep.castle.p);
  const flattened = flattenUnderBuildings(terreno, [...prep.records, prep.cathedral, prep.castle].filter(Boolean));

  const terrainInfo = createTerrain(scene, mats, terreno, mapa, prep.records);
  const streets = createStreets(scene, mats, terreno, mapa);
  const houses = createHouses(scene, mats, terreno, prep.records, collision);
  const vegetation = createVegetation(scene, mats, terreno, mapa, collision);
  const streetLights = createStreetLights(scene, mats, terreno, mapa, collision);
  const walls = buildCityWalls(scene, mats, terreno, mapa, collision);
  const cathedral = buildCathedral(scene, mats, prep.cathedral, collision);
  const castle = buildCastle(scene, mats, terreno, prep.castle, collision);
  const churches = buildChurches(scene, mats, terreno, prep.churchWays, collision);
  const bridgeInfo = buildBridge(scene, mats, mapa, collision, terreno);
  const waterGeometry = createWaterGeometry(mapa);

  const stats = {
    casasDatos: mapa.casas.length,
    casasRenderizadas: houses.count,
    casasExcluidasSingulares: prep.excludedCount,
    modernasDatos: mapa.casas.filter((c) => c.moderno).length,
    modernasRebajadas: houses.modernCapped,
    callesDatos: mapa.calles.length,
    callesSegmentos: streets.segments,
    murallasDatos: mapa.murallas.length,
    murallasMedievales: walls.walls,
    murallaSegmentos: walls.segments,
    aguaDatos: mapa.agua.length,
    singularesDatos: mapa.singulares.length,
    iglesiasModeladas: churches.names,
    verticesTerreno: terreno.w * terreno.h,
    triTerreno: (terreno.w - 1) * (terreno.h - 1) * 2,
    triCasas: houses.triangles,
    triCalles: streets.triangles,
    triMurallas: walls.triangles,
    triCatedral: cathedral.triangles,
    triCastillo: castle.triangles,
    triIglesias: churches.triangles,
    triPuente: bridgeInfo.triangles,
    ventanas: houses.windows,
    puertas: houses.doors,
    balcones: houses.balconies,
    canecillos: houses.corbels,
    arboles: vegetation.count,
    farolas: streetLights.count,
    triVegetacion: vegetation.triangles,
    triFarolas: streetLights.triangles,
    puntosAllanados: flattened,
    cotaCentro: terreno.cota,
    desnivelMin: terreno.min,
    desnivelMax: terreno.max,
    centro: [mapa.lat, mapa.lon],
    radio: mapa.radio
  };

  const sitios = {
    salida_catedral: { x: -348.75, z: 251.8, yaw: -0.44, pitch: 0.02, label: 'Salida de la catedral hacia la plaza' },
    plaza_catedral: { x: -337.5, z: 220.5, yaw: 2.28, pitch: 0.08, label: 'Plaza de la Catedral y cimborrio' },
    calle_troncoso: { x: -286.5, z: 271.2, yaw: -1.47, pitch: 0.01, label: 'Calle del Troncoso en acuarela' },
    castillo_murallas: { x: -455.5, z: 211.5, yaw: 0.92, pitch: 0.06, label: 'Castillo y muralla oeste' },
    vista_general: { x: -247.5, z: 405.5, yaw: -2.42, pitch: -0.04, label: 'Vista general del cuadrante catedral-castillo' }
  };

  return { collision, bridge: bridgeInfo.bridge, waterGeometry, stats, sitios, terrainInfo };
}
