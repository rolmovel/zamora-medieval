import * as THREE from 'three';
import { SEMILLA, mulberry32, terrainHeight, PUENTE_Y, PUENTE_Z0, PUENTE_Z1, clamp, lerp } from './util.js';

function scaleUV(geometry, sx, sy) {
  const uv = geometry.attributes.uv;
  if (!uv) return geometry;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
  uv.needsUpdate = true;
  return geometry;
}

function preparar(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function addColliderBox(colliders, x, z, w, d, pad = 0) {
  colliders.push({ type: 'box', minX: x - w / 2 - pad, maxX: x + w / 2 + pad, minZ: z - d / 2 - pad, maxZ: z + d / 2 + pad });
}
function addColliderCircle(colliders, x, z, r) {
  colliders.push({ type: 'circle', x, z, r });
}
function addColliderSegment(colliders, x1, z1, x2, z2, r) {
  colliders.push({ type: 'segment', x1, z1, x2, z2, r });
}

function boxWorldUV(geometry, metersPerTile = 1.8) {
  const pos = geometry.attributes.position;
  const nor = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    if (nx >= ny && nx >= nz) uv.setXY(i, z / metersPerTile, y / metersPerTile);
    else if (ny >= nx && ny >= nz) uv.setXY(i, x / metersPerTile, z / metersPerTile);
    else uv.setXY(i, x / metersPerTile, y / metersPerTile);
  }
  uv.needsUpdate = true;
  return geometry;
}

function boxMesh(w, h, d, material, uvScale = 1.8) {
  const g = boxWorldUV(new THREE.BoxGeometry(w, h, d), uvScale);
  return preparar(new THREE.Mesh(g, material));
}

function createGableRoofGeometry(width, depth, height) {
  const w = width / 2, d = depth / 2;
  const vertices = new Float32Array([
    -w, 0, -d,  w, 0, -d,  0, height, -d,
    -w, 0, d,   w, 0, d,   0, height, d
  ]);
  const indices = [
    0, 3, 5, 0, 5, 2,
    1, 2, 5, 1, 5, 4,
    0, 2, 1,
    3, 4, 5
  ];
  const uv = new Float32Array([
    0, 0, width / 2, 0, width / 4, height / 2,
    0, depth / 2, width / 2, depth / 2, width / 4, depth / 2 + height / 2
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function archGeometry(width, height) {
  const r = width / 2;
  const straight = Math.max(0.01, height - r);
  const shape = new THREE.Shape();
  shape.moveTo(-r, 0);
  shape.lineTo(-r, straight);
  shape.absarc(0, straight, r, Math.PI, 0, true);
  shape.lineTo(r, 0);
  shape.lineTo(-r, 0);
  return new THREE.ShapeGeometry(shape, 18);
}

function createGallonDome(radius, segments = 64, rings = 24) {
  const positions = [], normals = [], uvs = [], indices = [];
  for (let y = 0; y <= rings; y++) {
    const phi = (y / rings) * Math.PI * 0.5;
    for (let s = 0; s <= segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      const lobe = 1 + 0.12 * Math.cos(theta * 16) * Math.sin(phi);
      const rr = radius * Math.sin(phi) * lobe;
      const yy = radius * 1.13 * Math.cos(phi);
      positions.push(Math.cos(theta) * rr, yy, Math.sin(theta) * rr);
      normals.push(Math.cos(theta), 0.6, Math.sin(theta));
      uvs.push(s / segments * 4, y / rings * 2.2);
    }
  }
  for (let y = 0; y < rings; y++) for (let s = 0; s < segments; s++) {
    const a = y * (segments + 1) + s;
    const b = a + segments + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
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

function addBox(scene, colliders, material, x, z, w, h, d, baseY, ry = 0, collide = true) {
  const mesh = boxMesh(w, h, d, material);
  mesh.position.set(x, baseY + h / 2, z);
  mesh.rotation.y = ry;
  scene.add(mesh);
  if (collide) addColliderBox(colliders, x, z, w + Math.abs(Math.sin(ry)) * d, d + Math.abs(Math.sin(ry)) * w, 0.05);
  return mesh;
}

function createTerrain(scene, mats) {
  const minX = -125, maxX = 125, minZ = -108, maxZ = 96;
  const nx = 112, nz = 96;
  const positions = [], colors = [], uvs = [], indices = [];
  for (let iz = 0; iz <= nz; iz++) {
    const z = lerp(minZ, maxZ, iz / nz);
    for (let ix = 0; ix <= nx; ix++) {
      const x = lerp(minX, maxX, ix / nx);
      const y = terrainHeight(x, z);
      positions.push(x, y, z);
      uvs.push((x - minX) / 8, (z - minZ) / 8);
      const channel = Math.exp(-Math.pow((z - 47) / 17, 2));
      const urbano = x > -62 && x < 62 && z > -82 && z < 8;
      let c;
      if (channel > 0.55) c = [0.38, 0.30, 0.20];
      else if (urbano) c = [0.58, 0.52, 0.36];
      else c = [0.36, 0.48, 0.22];
      const shade = 0.88 + (clamp(y + 2, 0, 14) / 14) * 0.2;
      colors.push(c[0] * shade, c[1] * shade, c[2] * shade);
    }
  }
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const a = iz * (nx + 1) + ix;
    const b = a + nx + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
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
  return mesh;
}

function createRibbon(scene, points, width, material, lift = 0.028) {
  const positions = [], uvs = [], indices = [];
  let dist = 0;
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i];
    const [px, pz] = points[Math.max(0, i - 1)];
    const [nx, nz] = points[Math.min(points.length - 1, i + 1)];
    const tx = nx - px, tz = nz - pz;
    const len = Math.hypot(tx, tz) || 1;
    const ox = -tz / len * width / 2, oz = tx / len * width / 2;
    if (i > 0) dist += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    for (const side of [-1, 1]) {
      const xx = x + ox * side, zz = z + oz * side;
      positions.push(xx, terrainHeight(xx, zz) + lift, zz);
      uvs.push((side * 0.5 + 0.5) * width / 2.2, dist / 2.2);
    }
  }
  for (let i = 0; i < points.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function createPlaza(scene, cx, cz, w, d, material, lift = 0.028) {
  const nx = 18, nz = 14;
  const positions = [], uvs = [], indices = [];
  for (let iz = 0; iz <= nz; iz++) for (let ix = 0; ix <= nx; ix++) {
    const x = cx + (ix / nx - 0.5) * w;
    const z = cz + (iz / nz - 0.5) * d;
    positions.push(x, terrainHeight(x, z) + lift, z);
    uvs.push(ix / nx * w / 2.4, iz / nz * d / 2.4);
  }
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const a = iz * (nx + 1) + ix, b = a + nx + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function buildBridge(scene, mats, colliders) {
  const L = PUENTE_Z1 - PUENTE_Z0;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.0);
  shape.lineTo(L, 0.0);
  shape.lineTo(L, PUENTE_Y);
  shape.lineTo(0, PUENTE_Y);
  shape.lineTo(0, 0.0);

  const archCount = 9;
  for (let i = 0; i < archCount; i++) {
    const cx = 7 + i * ((L - 14) / (archCount - 1));
    const r = 2.35;
    const spring = 2.0;
    const hole = new THREE.Path();
    hole.moveTo(cx - r, 0.18);
    hole.lineTo(cx - r, spring);
    hole.quadraticCurveTo(cx - r * 0.92, spring + 2.55, cx, spring + 2.95);
    hole.quadraticCurveTo(cx + r * 0.92, spring + 2.55, cx + r, spring);
    hole.lineTo(cx + r, 0.18);
    hole.lineTo(cx - r, 0.18);
    shape.holes.push(hole);
  }
  const sideGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: false, curveSegments: 8 });
  scaleUV(sideGeo, 0.45, 0.45);
  sideGeo.rotateY(-Math.PI / 2);
  for (const x of [-3.28, 3.28]) {
    const side = preparar(new THREE.Mesh(sideGeo, mats.silleria));
    side.position.set(x, 0, PUENTE_Z0);
    scene.add(side);
  }

  const deck = boxMesh(6.9, 0.38, L + 1, mats.empedrado, 2.2);
  deck.position.set(0, PUENTE_Y - 0.19, (PUENTE_Z0 + PUENTE_Z1) / 2);
  scene.add(deck);

  // Capa superior de empedrado con densidad de UV correcta (las caras de una caja no bastan).
  const capGeo = scaleUV(new THREE.PlaneGeometry(6.34, L + 0.55, 1, 32), 6.34 / 2.1, (L + 0.55) / 2.1);
  capGeo.rotateX(-Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, mats.empedrado);
  cap.position.set(0, PUENTE_Y + 0.012, (PUENTE_Z0 + PUENTE_Z1) / 2);
  cap.receiveShadow = true;
  scene.add(cap);

  for (const x of [-3.18, 3.18]) {
    const parapet = boxMesh(0.34, 0.72, L + 0.8, mats.silleria, 1.5);
    parapet.position.set(x, PUENTE_Y + 0.34, (PUENTE_Z0 + PUENTE_Z1) / 2);
    scene.add(parapet);
  }

  // Tajamares triangulares: geometría instanciada con sección de tres caras.
  const wedgeGeo = new THREE.BufferGeometry();
  {
    const h = 2.65;
    // Triángulo en planta: punta x=-2.1, base x=0 y z=±1.05.
    const v = [
      -2.1, 0, 0,   0, 0, -0.78,   0, 0, 0.78,
      -2.1, h, 0,   0, h, -0.78,   0, h, 0.78
    ];
    const idx = [0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5];
    wedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    wedgeGeo.setIndex(idx);
    wedgeGeo.computeVertexNormals();
  }
  const wedges = new THREE.InstancedMesh(wedgeGeo, mats.silleria, 18);
  const dummy = new THREE.Object3D();
  let wi = 0;
  for (let i = 0; i < archCount - 1; i++) {
    const z = PUENTE_Z0 + 7 + (i + 0.5) * ((L - 14) / (archCount - 1));
    for (const x of [-3.9, 3.9]) {
      dummy.position.set(x < 0 ? -3.05 : 3.05, 0.15, z);
      dummy.rotation.set(0, x < 0 ? 0 : Math.PI, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wedges.setMatrixAt(wi++, dummy.matrix);
    }
  }
  wedges.count = wi;
  wedges.castShadow = wedges.receiveShadow = true;
  scene.add(wedges);

  // Pretiles actúan como límite de cápsula; el terreno del tablero se trata aparte.
  addColliderSegment(colliders, -3.05, PUENTE_Z0, -3.05, PUENTE_Z1, 0.28);
  addColliderSegment(colliders, 3.05, PUENTE_Z0, 3.05, PUENTE_Z1, 0.28);
}

function buildWalls(scene, mats, colliders, merlons) {
  const wallMat = mats.silleria;
  function wallChunk(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const pieces = Math.max(1, Math.ceil(len / 12));
    for (let i = 0; i < pieces; i++) {
      const t0 = i / pieces, t1 = (i + 1) / pieces;
      const ax = lerp(x1, x2, t0), az = lerp(z1, z2, t0);
      const bx = lerp(x1, x2, t1), bz = lerp(z1, z2, t1);
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const l = Math.hypot(bx - ax, bz - az) + 0.18;
      const base = Math.min(terrainHeight(ax, az), terrainHeight(bx, bz)) - 0.65;
      const h = 7.4;
      const mesh = boxMesh(l, h, 2.1, wallMat, 1.8);
      mesh.position.set(mx, base + h / 2, mz);
      mesh.rotation.y = -Math.atan2(bz - az, bx - ax);
      scene.add(mesh);
      const angle = -Math.atan2(bz - az, bx - ax);
      const count = Math.floor(l / 1.55);
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        merlons.push({ x: lerp(ax, bx, t), y: base + h + 0.38, z: lerp(az, bz, t), ry: angle, s: 1 });
      }
    }
    addColliderSegment(colliders, x1, z1, x2, z2, 1.28);
  }

  // Recinto comprimido; la puerta sur queda libre entre x -3.8 y 3.8.
  wallChunk(-58, 4, -4.1, 4);
  wallChunk(4.1, 4, 58, 4);
  wallChunk(-58, 4, -58, -72);
  wallChunk(58, 4, 58, -72);
  wallChunk(-58, -72, 58, -72);

  const towerPositions = [];
  for (const x of [-48, -30, -14, 14, 30, 48]) towerPositions.push([x, 4.2]);
  for (const z of [-12, -30, -50, -68]) {
    towerPositions.push([-58, z]);
    towerPositions.push([58, z]);
  }
  for (const x of [-42, -20, 2, 24, 46]) towerPositions.push([x, -72]);

  const towerGeo = scaleUV(new THREE.CylinderGeometry(3.0, 3.25, 8.7, 18), 2.4, 2.4);
  for (const [x, z] of towerPositions) {
    const base = terrainHeight(x, z) - 0.55;
    const t = preparar(new THREE.Mesh(towerGeo, wallMat));
    t.position.set(x, base + 4.35, z);
    scene.add(t);
    addColliderCircle(colliders, x, z, 3.35);
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2;
      merlons.push({ x: x + Math.cos(a) * 2.65, y: base + 9.05, z: z + Math.sin(a) * 2.65, ry: -a, s: 0.82 });
    }
  }

  // Puerta sur: dos cubos y un cuerpo superior que deja paso real.
  for (const x of [-5.7, 5.7]) {
    const base = terrainHeight(x, 4) - 0.35;
    addBox(scene, colliders, wallMat, x, 4, 4.2, 9.3, 4.8, base, 0, true);
    for (let j = 0; j < 3; j++) merlons.push({ x: x - 1.3 + j * 1.3, y: base + 9.75, z: 4, ry: 0, s: 0.9 });
  }
  const lintelBase = terrainHeight(0, 4) + 5.35;
  const lintel = boxMesh(7.8, 2.4, 4.7, wallMat, 1.8);
  lintel.position.set(0, lintelBase + 1.2, 4);
  scene.add(lintel);
  // Batientes de madera abiertos contra los cubos; el paso queda visualmente libre.
  for (const side of [-1, 1]) {
    const leaf = boxMesh(0.22, 4.25, 2.15, mats.madera, 1.2);
    leaf.position.set(side * 2.75, terrainHeight(0, 4) + 2.15, 2.05);
    leaf.rotation.y = side * 0.62;
    scene.add(leaf);
  }
}

function buildHouse(scene, mats, colliders, ridgeTiles, x, z, w, d, h, ry, variant, rng) {
  const base = terrainHeight(x, z) - 0.28;
  const wallMat = variant % 3 === 0 ? mats.yeso : (variant % 3 === 1 ? mats.piedra : mats.silleria);
  addBox(scene, colliders, wallMat, x, z, w, h, d, base, ry, true);

  const roofH = 1.25 + rng() * 0.65;
  const roofGeo = createGableRoofGeometry(w + 0.7, d + 0.8, roofH);
  const roof = preparar(new THREE.Mesh(roofGeo, mats.teja));
  roof.position.set(x, base + h - 0.10, z);
  roof.rotation.y = ry + (variant % 2 ? Math.PI / 2 : 0);
  scene.add(roof);

  const ridgeAlongX = variant % 2 === 0;
  const ridgeLen = ridgeAlongX ? d + 0.5 : w + 0.5;
  const count = Math.floor(ridgeLen / 0.55);
  for (let i = 0; i < count; i++) {
    const off = (i - count / 2 + 0.5) * 0.55;
    const lx = ridgeAlongX ? 0 : off;
    const lz = ridgeAlongX ? off : 0;
    const ca = Math.cos(ry), sa = Math.sin(ry);
    ridgeTiles.push({
      x: x + lx * ca - lz * sa,
      y: base + h + roofH + 0.05,
      z: z + lx * sa + lz * ca,
      ry: ry + (ridgeAlongX ? Math.PI / 2 : 0)
    });
  }

  // Puerta y ventanas oscuras en la cara orientada a la calle (aproximación al eje z).
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.9), mats.madera);
  door.position.set(x, base + 1.0, z + (z < -18 ? d / 2 + 0.012 : -d / 2 - 0.012));
  door.rotation.y = z < -18 ? 0 : Math.PI;
  scene.add(door);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.82), mats.oscuro);
  win.position.copy(door.position);
  win.position.x += w * 0.24;
  win.position.y = base + h * 0.62;
  win.rotation.copy(door.rotation);
  scene.add(win);

  // Esquinales y zócalo de sillería rompen la caja perfecta sin cambiar la colisión.
  const frontSign = z < -18 ? 1 : -1;
  const facadeZ = z + frontSign * (d / 2 + 0.045);
  for (const ox of [-w / 2 + 0.16, w / 2 - 0.16]) {
    const quoin = boxMesh(0.32, h * 0.92, 0.16, mats.silleria, 1.1);
    quoin.position.set(x + ox, base + h * 0.46, facadeZ);
    scene.add(quoin);
  }
  const plinth = boxMesh(w + 0.12, 0.34, 0.18, mats.silleria, 1.1);
  plinth.position.set(x, base + 0.18, facadeZ);
  scene.add(plinth);
  for (const yy of [win.position.y - 0.5, win.position.y + 0.5]) {
    const lintel = boxMesh(0.95, 0.11, 0.14, mats.silleria, 1);
    lintel.position.set(win.position.x, yy, facadeZ + frontSign * 0.025);
    scene.add(lintel);
  }
  const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.72), mats.oscuro);
  sideWin.position.set(x + w / 2 + 0.014, base + h * 0.58, z - d * 0.12);
  sideWin.rotation.y = Math.PI / 2;
  scene.add(sideWin);

  if (rng() > 0.45) {
    const chimney = boxMesh(0.55, 1.2, 0.55, mats.silleria, 1);
    chimney.position.set(x + w * 0.25, base + h + roofH * 0.65, z - d * 0.12);
    scene.add(chimney);
  }
}

function buildHouses(scene, mats, colliders, ridgeTiles) {
  const rng = mulberry32(SEMILLA + 300);
  const spots = [
    [-11, -3, 8, 7, 4.5, 0.02], [11, -5, 9, 7, 5.0, -0.03],
    [-13, -13, 9, 8, 5.4, 0.01], [12, -15, 8, 7, 4.3, 0.04],
    [-12, -24, 8, 7, 4.8, -0.02], [32, -27, 10, 8, 5.7, 0.02],
    [-13, -34, 9, 7, 5.2, 0.02], [36, -31, 8, 7, 4.6, -0.01],
    [-11, -44, 8, 7, 4.4, 0.01], [3, -48, 8, 7, 4.7, 0.0],
    [30, -43, 9, 8, 5.1, 0.0], [35, -55, 8, 7, 4.8, 0.0],
    [-26, -8, 9, 7, 4.8, 0.0], [-31, -20, 8, 7, 4.5, 0.0],
    [28, -10, 9, 8, 5.2, 0.0], [34, -23, 8, 7, 4.6, 0.0],
    [42, -52, 8, 7, 4.7, 0.0], [44, -64, 9, 7, 5.0, 0.0],
    [45, -37, 8, 7, 4.9, 0.0], [-45, -20, 8, 7, 4.4, 0.0]
  ];
  spots.forEach((s, i) => buildHouse(scene, mats, colliders, ridgeTiles, ...s, i, rng));
}

function buildMinorChurch(scene, mats, colliders) {
  const x = -25, z = -34;
  const base = terrainHeight(x, z) - 0.25;
  addBox(scene, colliders, mats.piedra, x, z, 9.5, 5.4, 14, base, 0, true);
  const roof = preparar(new THREE.Mesh(createGableRoofGeometry(10.2, 14.8, 2.0), mats.teja));
  roof.position.set(x, base + 5.4, z);
  scene.add(roof);
  const apseGeo = scaleUV(new THREE.CylinderGeometry(3.2, 3.2, 4.9, 20, 1, false, 0, Math.PI), 1.8, 1.8);
  const apse = preparar(new THREE.Mesh(apseGeo, mats.piedra));
  apse.position.set(x, base + 2.45, z - 7.0);
  apse.rotation.y = Math.PI / 2;
  scene.add(apse);
  addColliderCircle(colliders, x, z - 7, 3.3);
  const door = new THREE.Mesh(archGeometry(1.8, 3.0), mats.oscuro);
  door.position.set(x, base + 0.05, z + 7.04);
  scene.add(door);
}

function buildCathedral(scene, mats, colliders) {
  const cx = 18, cz = -62;
  const base = terrainHeight(cx, cz) - 0.32;

  // Nave y crucero de planta de cruz latina.
  addBox(scene, colliders, mats.piedra, cx, cz, 16, 9.2, 28, base, 0, true);
  addBox(scene, colliders, mats.piedra, cx, cz, 21.5, 8.8, 10.0, base, 0, true);

  const naveRoof = preparar(new THREE.Mesh(createGableRoofGeometry(17.0, 29.0, 2.25), mats.silleria));
  naveRoof.position.set(cx, base + 9.05, cz);
  scene.add(naveRoof);
  const transeptRoof = preparar(new THREE.Mesh(createGableRoofGeometry(10.7, 22.2, 1.75), mats.silleria));
  transeptRoof.position.set(cx, base + 8.83, cz);
  transeptRoof.rotation.y = Math.PI / 2;
  scene.add(transeptRoof);

  // Ábside este/norte semicircular como recuerdo de la cabecera románica.
  const apseGeo = scaleUV(new THREE.CylinderGeometry(5.1, 5.1, 7.7, 24, 1, false, 0, Math.PI), 2, 2);
  const apse = preparar(new THREE.Mesh(apseGeo, mats.piedra));
  apse.position.set(cx, base + 3.85, cz - 14.0);
  apse.rotation.y = Math.PI / 2;
  scene.add(apse);
  addColliderCircle(colliders, cx, cz - 14, 5.25);

  // Tambor de dieciséis ventanas.
  const drumBase = base + 10.1;
  const drumGeo = scaleUV(new THREE.CylinderGeometry(5.15, 5.3, 4.6, 32), 3, 1.6);
  const drum = preparar(new THREE.Mesh(drumGeo, mats.piedra));
  drum.position.set(cx, drumBase + 2.3, cz);
  scene.add(drum);
  addColliderCircle(colliders, cx, cz, 5.4);

  const winGeo = archGeometry(0.52, 1.55);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    const w = new THREE.Mesh(winGeo, mats.oscuro);
    w.position.set(cx + Math.sin(a) * 5.18, drumBase + 1.05, cz + Math.cos(a) * 5.18);
    w.rotation.y = a;
    scene.add(w);
  }

  // Cúpula gallonada, peraltada y con textura procedural de escamas.
  const dome = preparar(new THREE.Mesh(createGallonDome(5.45), mats.escamas));
  dome.position.set(cx, drumBase + 4.45, cz);
  scene.add(dome);

  // Cuatro cupulines que refuerzan la silueta.
  for (const [ox, oz] of [[-5.4, -5.4], [5.4, -5.4], [-5.4, 5.4], [5.4, 5.4]]) {
    const x = cx + ox, z = cz + oz;
    const smallDrum = preparar(new THREE.Mesh(scaleUV(new THREE.CylinderGeometry(1.25, 1.35, 2.2, 16), 1, 1), mats.piedra));
    smallDrum.position.set(x, base + 10.7, z);
    scene.add(smallDrum);
    const smallDome = preparar(new THREE.Mesh(createGallonDome(1.35, 32, 12), mats.escamas));
    smallDome.position.set(x, base + 11.8, z);
    scene.add(smallDome);
  }

  const finial = preparar(new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.8, 12), mats.silleria));
  finial.position.set(cx, drumBase + 10.9, cz);
  scene.add(finial);

  // Torre del Salvador, comprimida pero claramente alta y maciza.
  const tx = 4.6, tz = -72.5;
  const towerBase = terrainHeight(tx, tz) - 0.35;
  addBox(scene, colliders, mats.silleria, tx, tz, 7.2, 25.5, 7.2, towerBase, 0, true);
  const towerTop = preparar(new THREE.Mesh(scaleUV(new THREE.BoxGeometry(8.0, 2.1, 8.0), 3, 1), mats.silleria));
  towerTop.position.set(tx, towerBase + 26.3, tz);
  scene.add(towerTop);
  for (const side of [0, 1, 2, 3]) {
    const a = side * Math.PI / 2;
    for (let k = 0; k < 2; k++) {
      const w = new THREE.Mesh(archGeometry(0.72, 2.0), mats.oscuro);
      w.position.set(tx + Math.sin(a) * 3.62, towerBase + 17 + k * 4.2, tz + Math.cos(a) * 3.62);
      w.rotation.y = a;
      scene.add(w);
    }
  }

  // Portada sur con arco apuntado/románico simplificado.
  const door = new THREE.Mesh(archGeometry(3.6, 5.0), mats.oscuro);
  door.position.set(cx, base + 0.06, cz + 14.06);
  scene.add(door);
  const frame = new THREE.Mesh(archGeometry(4.35, 5.7), mats.silleria);
  frame.position.set(cx, base + 0.02, cz + 14.02);
  frame.scale.set(1.05, 1.05, 1);
  scene.add(frame);
  // El marco queda detrás y la abertura oscura delante.
  door.position.z += 0.035;

  // Detalle de fachada: contrafuertes, columnas, impostas y ventanales estrechos.
  for (const ox of [-7.35, 7.35]) {
    const butt = boxMesh(1.25, 7.2, 1.25, mats.silleria, 1.5);
    butt.position.set(cx + ox, base + 3.6, cz + 14.45);
    scene.add(butt);
  }
  for (const ox of [-2.35, 2.35]) {
    const col = preparar(new THREE.Mesh(scaleUV(new THREE.CylinderGeometry(0.24, 0.28, 4.7, 10), 0.7, 1.8), mats.silleria));
    col.position.set(cx + ox, base + 2.35, cz + 14.38);
    scene.add(col);
  }
  for (const yy of [3.15, 6.15]) {
    const band = boxMesh(15.7, 0.26, 0.22, mats.silleria, 1.2);
    band.position.set(cx, base + yy, cz + 14.2);
    scene.add(band);
  }
  for (const ox of [-4.9, 4.9]) {
    const w = new THREE.Mesh(archGeometry(0.82, 2.35), mats.oscuro);
    w.position.set(cx + ox, base + 4.15, cz + 14.12);
    scene.add(w);
  }
  const rose = new THREE.Mesh(new THREE.CircleGeometry(0.9, 20), mats.oscuro);
  rose.position.set(cx, base + 7.2, cz + 14.13);
  scene.add(rose);
}

function buildCastle(scene, mats, colliders, merlons) {
  const center = { x: -49, z: -58 };
  const poly = [
    [-49, -36], [-29, -55], [-49, -79], [-70, -57]
  ];
  const baseY = terrainHeight(center.x, center.z) - 0.75;

  // Foso seco: banda oscura que sigue la loma alrededor del rombo (decalque geométrico, no objeto flotante).
  const innerLoop = [];
  const outerLoop = [];
  for (const [x, z] of poly) {
    const vx = x - center.x, vz = z - center.z;
    innerLoop.push([center.x + vx * 1.055, center.z + vz * 1.055]);
    outerLoop.push([center.x + vx * 1.25, center.z + vz * 1.25]);
  }
  const mp = [], mi = [];
  for (let i = 0; i < poly.length; i++) {
    for (const arr of [innerLoop, outerLoop]) {
      const [x, z] = arr[i];
      mp.push(x, terrainHeight(x, z) + 0.045, z);
    }
  }
  // Los vértices están intercalados interno/externo por esquina.
  for (let i = 0; i < poly.length; i++) {
    const n = (i + 1) % poly.length;
    const i0 = i * 2, o0 = i * 2 + 1, i1 = n * 2, o1 = n * 2 + 1;
    mi.push(i0, o0, i1, o0, o1, i1);
  }
  const moatGeo = new THREE.BufferGeometry();
  moatGeo.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3));
  moatGeo.setIndex(mi);
  moatGeo.computeVertexNormals();
  const moat = new THREE.Mesh(moatGeo, new THREE.MeshStandardMaterial({ color: 0x2c2117, roughness: 1, side: THREE.DoubleSide }));
  moat.receiveShadow = true;
  scene.add(moat);

  function orientedWall(a, b) {
    const [x1, z1] = a, [x2, z2] = b;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const mesh = boxMesh(len, 8.2, 2.4, mats.silleria, 1.8);
    mesh.position.set((x1 + x2) / 2, baseY + 4.1, (z1 + z2) / 2);
    mesh.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    scene.add(mesh);
    addColliderSegment(colliders, x1, z1, x2, z2, 1.55);
    const count = Math.floor(len / 1.65);
    for (let j = 0; j < count; j++) {
      const t = (j + 0.5) / count;
      merlons.push({ x: lerp(x1, x2, t), y: baseY + 8.55, z: lerp(z1, z2, t), ry: mesh.rotation.y, s: 0.95 });
    }
  }
  for (let i = 0; i < poly.length; i++) orientedWall(poly[i], poly[(i + 1) % poly.length]);

  // Torres poligonales: pentagonales en las esquinas, heptagonal junto al acceso.
  poly.forEach(([x, z], i) => {
    const sides = i === 1 ? 7 : 5;
    const r = i === 1 ? 4.1 : 3.8;
    const h = i === 1 ? 13.5 : 10.8;
    const geo = scaleUV(new THREE.CylinderGeometry(r, r * 1.08, h, sides), 2, 2);
    const t = preparar(new THREE.Mesh(geo, mats.silleria));
    t.position.set(x, baseY + h / 2, z);
    t.rotation.y = i * 0.35;
    scene.add(t);
    addColliderCircle(colliders, x, z, r + 0.3);
  });

  // Torre del homenaje desplazada hacia el este.
  const keepX = -36, keepZ = -57;
  const keep = boxMesh(8.4, 16.5, 8.4, mats.silleria, 1.8);
  keep.position.set(keepX, baseY + 8.25, keepZ);
  scene.add(keep);
  addColliderBox(colliders, keepX, keepZ, 8.7, 8.7);
  for (let ix = -1; ix <= 1; ix++) for (const zz of [-3.9, 3.9]) {
    merlons.push({ x: keepX + ix * 2.4, y: baseY + 16.95, z: keepZ + zz, ry: 0, s: 0.9 });
  }
}

function buildVegetation(scene, mats) {
  const rng = mulberry32(SEMILLA + 900);
  const treeSpots = [];
  let attempts = 0;
  while (treeSpots.length < 64 && attempts++ < 1200) {
    const x = -110 + rng() * 220;
    const z = -100 + rng() * 185;
    const inCity = x > -61 && x < 61 && z > -78 && z < 7;
    const inRiver = z > 31 && z < 64 && terrainHeight(x, z) < 1.2;
    const nearBridge = Math.abs(x) < 7 && z > 0 && z < 84;
    if (!inCity && !inRiver && !nearBridge) treeSpots.push([x, z, 0.75 + rng() * 0.8]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.7, 7);
  const leafGeo = new THREE.IcosahedronGeometry(1.55, 1);
  const trunks = new THREE.InstancedMesh(trunkGeo, mats.tronco, treeSpots.length);
  const leaves = new THREE.InstancedMesh(leafGeo, mats.hoja, treeSpots.length);
  const hoja2 = new THREE.MeshStandardMaterial({ color: 0x66763a, roughness: 0.9, metalness: 0 });
  const leaves2 = new THREE.InstancedMesh(leafGeo, hoja2, treeSpots.length);
  const dummy = new THREE.Object3D();
  treeSpots.forEach(([x, z, s], i) => {
    const y = terrainHeight(x, z);
    dummy.position.set(x, y + 1.35 * s, z);
    dummy.scale.setScalar(s);
    dummy.rotation.y = rng() * Math.PI;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.y = y + 3.65 * s;
    dummy.scale.set(1.18 * s, 1.48 * s, 1.02 * s);
    dummy.rotation.y += 0.3;
    dummy.updateMatrix();
    leaves.setMatrixAt(i, dummy.matrix);
    dummy.position.x += 0.42 * s;
    dummy.position.y += 0.54 * s;
    dummy.position.z -= 0.25 * s;
    dummy.scale.set(0.82 * s, 1.02 * s, 0.74 * s);
    dummy.rotation.y += 1.1;
    dummy.updateMatrix();
    leaves2.setMatrixAt(i, dummy.matrix);
  });
  trunks.castShadow = leaves.castShadow = leaves2.castShadow = true;
  trunks.receiveShadow = leaves.receiveShadow = leaves2.receiveShadow = true;
  scene.add(trunks, leaves, leaves2);

  // Hierba y guijarros instanciados alrededor del recorrido.
  const grassGeo = new THREE.ConeGeometry(0.07, 0.55, 4);
  const grass = new THREE.InstancedMesh(grassGeo, mats.hierbaSimple, 620);
  let gi = 0;
  for (let i = 0; i < 1500 && gi < 620; i++) {
    const x = -90 + rng() * 180;
    const z = -92 + rng() * 172;
    const river = z > 34 && z < 61 && terrainHeight(x, z) < 1.0;
    const urbano = x > -60 && x < 60 && z > -79 && z < 8;
    if (!river && !urbano) {
      const y = terrainHeight(x, z);
      dummy.position.set(x, y + 0.25, z);
      const s = 0.7 + rng() * 1.25;
      dummy.scale.set(s, s, s);
      dummy.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.35);
      dummy.updateMatrix();
      grass.setMatrixAt(gi++, dummy.matrix);
    }
  }
  grass.count = gi;
  grass.receiveShadow = true;
  scene.add(grass);

  const pebbleGeo = new THREE.DodecahedronGeometry(0.11, 0);
  const pebbleMat = mats.empedrado;
  const pebbles = new THREE.InstancedMesh(pebbleGeo, pebbleMat, 300);
  let pi = 0;
  for (let i = 0; i < 900 && pi < 300; i++) {
    const alongRiver = rng() > 0.45;
    const x = alongRiver ? -95 + rng() * 190 : -5 + rng() * 10;
    const z = alongRiver ? 29 + rng() * 38 : 4 - rng() * 60;
    if (!(z > 35 && z < 60 && terrainHeight(x, z) < 0.6)) {
      const y = terrainHeight(x, z);
      dummy.position.set(x, y + 0.08, z);
      const s = 0.25 + rng() * 0.55;
      dummy.scale.set(s, 0.45 * s, s);
      dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
      dummy.updateMatrix();
      pebbles.setMatrixAt(pi++, dummy.matrix);
    }
  }
  pebbles.count = pi;
  pebbles.castShadow = pebbles.receiveShadow = true;
  scene.add(pebbles);
}

function instantiateMerlons(scene, mats, merlons) {
  const geo = scaleUV(new THREE.BoxGeometry(0.95, 0.82, 0.55), 1, 1);
  const inst = new THREE.InstancedMesh(geo, mats.silleria, merlons.length);
  const dummy = new THREE.Object3D();
  merlons.forEach((m, i) => {
    dummy.position.set(m.x, m.y, m.z);
    dummy.rotation.set(0, m.ry, 0);
    dummy.scale.setScalar(m.s || 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.castShadow = inst.receiveShadow = true;
  scene.add(inst);
}

function instantiateRidgeTiles(scene, mats, tiles) {
  const geo = new THREE.BoxGeometry(0.5, 0.16, 0.34);
  const inst = new THREE.InstancedMesh(geo, mats.teja, tiles.length);
  const dummy = new THREE.Object3D();
  tiles.forEach((m, i) => {
    dummy.position.set(m.x, m.y, m.z);
    dummy.rotation.set(0, m.ry, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.castShadow = inst.receiveShadow = true;
  scene.add(inst);
}

export function construirMundo(scene, mats) {
  const colliders = [];
  const merlons = [];
  const ridgeTiles = [];

  createTerrain(scene, mats);

  const calle = [[0, 7.5], [0, -4], [-2.2, -15], [0.8, -27], [4.0, -38], [9.5, -48], [15.2, -53.5]];
  createRibbon(scene, calle, 6.4, mats.tierra, 0.018);
  createRibbon(scene, calle, 4.2, mats.empedrado, 0.045);
  createPlaza(scene, 12, -36.5, 42, 26, mats.tierra, 0.016);
  createPlaza(scene, 12, -36.5, 39, 23, mats.empedrado, 0.045);
  createRibbon(scene, [[15, -52], [0, -58], [-24, -57], [-36, -57]], 3.2, mats.empedrado, 0.04);

  buildBridge(scene, mats, colliders);
  buildWalls(scene, mats, colliders, merlons);
  buildHouses(scene, mats, colliders, ridgeTiles);
  buildMinorChurch(scene, mats, colliders);
  buildCathedral(scene, mats, colliders);
  buildCastle(scene, mats, colliders, merlons);
  buildVegetation(scene, mats);
  instantiateMerlons(scene, mats, merlons);
  instantiateRidgeTiles(scene, mats, ridgeTiles);

  return {
    colliders,
    objetivos: [
      { texto: 'Cruza el Puente de Piedra hacia la muralla', x: 0, z: 9, r: 5.2 },
      { texto: 'Entra por la puerta de la muralla', x: 0, z: -1.5, r: 4.8 },
      { texto: 'Sube por la calle empedrada', x: 3.5, z: -37, r: 6.0 },
      { texto: 'Llega a la plaza de la catedral', x: 17, z: -48, r: 6.5 },
      { texto: 'Acércate al cimborrio gallonado', x: 18, z: -45.5, r: 4.5 }
    ]
  };
}
