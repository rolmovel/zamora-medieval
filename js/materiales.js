import * as THREE from 'three';
import { SEMILLA, mulberry32, clamp, lerp } from './util.js?v=acuarela5';

function hexRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbCss(c, a = 1) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
function mezcla(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
function oscurece(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }

function lineaTemblorosa(ctx, rnd, pts, color, width = 1.4, alpha = 0.35) {
  ctx.strokeStyle = rgbCss(color, alpha);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const mx = (a[0] + b[0]) / 2 + (rnd() - 0.5) * 4.5;
    const my = (a[1] + b[1]) / 2 + (rnd() - 0.5) * 4.5;
    if (i === 0) ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo(mx, my, b[0], b[1]);
  }
  ctx.stroke();
}

function mancha(ctx, rnd, color, x, y, rx, ry, alpha) {
  ctx.fillStyle = rgbCss(color, alpha);
  ctx.beginPath();
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2;
    const k = 0.78 + rnd() * 0.36;
    const px = x + Math.cos(a) * rx * k;
    const py = y + Math.sin(a) * ry * k;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function texturaAcuarela({ nombre, pigmento, pigmento2, patron = 'yeso', seed = 1, size = 256, tinta = '#4c3828' }) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const rnd = mulberry32(SEMILLA + seed * 1013);
  const base = hexRgb('#e9ddc4');
  const p1 = hexRgb(pigmento);
  const p2 = hexRgb(pigmento2 || pigmento);
  const ink = hexRgb(tinta);

  ctx.fillStyle = rgbCss(mezcla(base, p1, 0.36));
  ctx.fillRect(0, 0, size, size);

  // Lavados translúcidos de pigmento: varias capas con bordes orgánicos y acumulación irregular.
  for (let i = 0; i < 34; i++) {
    const t = rnd();
    const col = mezcla(p1, p2, t);
    mancha(ctx, rnd, col, rnd() * size, rnd() * size, 22 + rnd() * 66, 14 + rnd() * 52, 0.055 + rnd() * 0.09);
  }
  for (let i = 0; i < 11; i++) {
    const col = mezcla(p1, p2, 0.25 + rnd() * 0.55);
    mancha(ctx, rnd, col, rnd() * size, rnd() * size, 34 + rnd() * 68, 16 + rnd() * 48, 0.026 + rnd() * 0.032);
  }

  // Granulado de papel y pigmento: suficiente para romper la lectura digital, sin ruido fotográfico.
  const img = ctx.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const id = (y * size + x) * 4;
    const fibra = Math.sin((x + seed * 17) * 0.31 + Math.sin(y * 0.047) * 2) * 0.018;
    const grano = (rnd() - 0.5) * 10 + fibra * 180;
    img.data[id] = clamp(img.data[id] + grano + 4, 0, 255);
    img.data[id + 1] = clamp(img.data[id + 1] + grano * 0.86 + 2, 0, 255);
    img.data[id + 2] = clamp(img.data[id + 2] + grano * 0.66, 0, 255);
  }
  ctx.putImageData(img, 0, 0);

  ctx.globalCompositeOperation = 'multiply';
  if (patron === 'piedra' || patron === 'silleria') {
    const rows = patron === 'silleria' ? 6 : 7;
    for (let r = 0; r <= rows; r++) {
      const y = r * size / rows + (rnd() - 0.5) * 4;
      lineaTemblorosa(ctx, rnd, [[-8, y], [size * 0.33, y + (rnd() - 0.5) * 7], [size * 0.67, y + (rnd() - 0.5) * 7], [size + 8, y]], ink, patron === 'silleria' ? 1.8 : 1.2, patron === 'silleria' ? 0.34 : 0.24);
      const offset = (r % 2) * size / rows * 0.8;
      for (let x = -offset; x < size + 30; x += size / (rows * 0.78)) {
        lineaTemblorosa(ctx, rnd, [[x, y], [x + (rnd() - 0.5) * 4, y + size / rows]], ink, 1.1, 0.19);
      }
    }
  } else if (patron === 'cobble') {
    for (let y = -12; y < size + 20; y += 34) {
      for (let x = -16; x < size + 20; x += 38) {
        const cx = x + (rnd() - 0.5) * 9 + ((y / 34) % 2) * 17;
        const cy = y + (rnd() - 0.5) * 8;
        ctx.strokeStyle = rgbCss(ink, 0.23 + rnd() * 0.1);
        ctx.lineWidth = 1.4 + rnd() * 0.8;
        ctx.beginPath();
        for (let k = 0; k <= 12; k++) {
          const a = k / 12 * Math.PI * 2;
          const rr = 13 + rnd() * 5;
          const px = cx + Math.cos(a) * rr * 1.22;
          const py = cy + Math.sin(a) * rr * 0.74;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        if (rnd() < 0.55) mancha(ctx, rnd, mezcla(p1, p2, rnd()), cx, cy, 10, 6, 0.08);
      }
    }
  } else if (patron === 'teja') {
    for (let y = -8; y < size + 22; y += 30) {
      lineaTemblorosa(ctx, rnd, [[-5, y], [size * 0.45, y + 3], [size + 5, y]], ink, 1.6, 0.25);
      for (let x = -10; x < size + 15; x += 25) {
        ctx.strokeStyle = rgbCss(ink, 0.18);
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(x, y + 2);
        ctx.quadraticCurveTo(x + 11, y + 19 + rnd() * 4, x + 24, y + 2);
        ctx.stroke();
      }
    }
  } else if (patron === 'madera') {
    for (let x = 8; x < size; x += 22) {
      const pts = [];
      for (let y = -5; y <= size + 5; y += 34) pts.push([x + Math.sin(y * 0.05 + seed) * 3 + (rnd() - 0.5) * 4, y]);
      lineaTemblorosa(ctx, rnd, pts, ink, 1.5, 0.24);
    }
    for (let i = 0; i < 14; i++) {
      const x = rnd() * size, y = rnd() * size;
      ctx.strokeStyle = rgbCss(ink, 0.16);
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + rnd() * 8, 2 + rnd() * 4, rnd() * Math.PI, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (patron === 'escamas') {
    for (let y = 8; y < size + 24; y += 24) {
      const offset = (Math.floor(y / 24) % 2) * 15;
      for (let x = -20; x < size + 20; x += 30) {
        ctx.strokeStyle = rgbCss(ink, 0.28);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x + offset, y, 15, 0.05, Math.PI - 0.05);
        ctx.stroke();
      }
    }
  } else if (patron === 'hierba') {
    for (let i = 0; i < 150; i++) {
      const x = rnd() * size, y = rnd() * size;
      ctx.strokeStyle = rgbCss(mezcla(ink, p2, 0.45), 0.12 + rnd() * 0.15);
      ctx.lineWidth = 0.8 + rnd() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (rnd() - 0.5) * 8, y - 4 - rnd() * 8, x + (rnd() - 0.5) * 11, y - 9 - rnd() * 11);
      ctx.stroke();
    }
  } else {
    // En yeso y tierra basta la floritura de pigmento: unas pocas costuras diluidas evitan la superficie plástica.
    for (let i = 0; i < 7; i++) {
      const y = rnd() * size;
      lineaTemblorosa(ctx, rnd, [[rnd() * 30, y], [size * (0.35 + rnd() * 0.3), y + (rnd() - 0.5) * 30], [size, y + (rnd() - 0.5) * 40]], ink, 0.9, 0.055);
    }
  }
  ctx.globalCompositeOperation = 'source-over';

  // Borde irregular de pigmento en los límites del tile: al repetirse lee como acumulación de agua.
  const edge = ctx.createLinearGradient(0, 0, size, size);
  edge.addColorStop(0, 'rgba(88,55,29,0.08)');
  edge.addColorStop(0.5, 'rgba(255,255,255,0)');
  edge.addColorStop(1, 'rgba(88,55,29,0.07)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.name = `acuarela_${nombre}`;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function materialAcuarela(nombre, opciones, extra = {}) {
  const map = texturaAcuarela({ nombre, ...opciones });
  const mat = new THREE.MeshStandardMaterial({
    name: `acuarela_${nombre}`,
    map,
    roughness: 1,
    metalness: 0,
    color: extra.color ?? 0xffffff,
    side: extra.side ?? THREE.FrontSide,
    transparent: !!extra.transparent,
    opacity: extra.opacity ?? 1,
    alphaTest: extra.alphaTest ?? 0,
    emissive: extra.emissive ?? 0x000000,
    emissiveIntensity: extra.emissiveIntensity ?? 0
  });
  if (extra.polygonOffset) {
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = extra.polygonOffsetFactor ?? -1;
    mat.polygonOffsetUnits = extra.polygonOffsetUnits ?? -1;
  }
  return mat;
}

function texturaApertura(tipo) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 320;
  const x = c.getContext('2d');
  const rnd = mulberry32(SEMILLA + (tipo === 'puerta' ? 771 : 551));
  x.clearRect(0, 0, 256, 320);
  const papel = '#e5d4b5', piedra = '#a98a5f', tinta = '#4a3324', madera = '#5b3420';

  x.fillStyle = piedra;
  x.fillRect(28, 14, 200, 294);
  for (let i = 0; i < 18; i++) mancha(x, rnd, hexRgb('#d2b17d'), 35 + rnd() * 180, 22 + rnd() * 278, 20 + rnd() * 34, 10 + rnd() * 28, 0.09);
  x.fillStyle = tipo === 'puerta' ? '#4b2b1b' : '#20272a';
  if (tipo === 'puerta') {
    x.beginPath();
    x.moveTo(54, 314); x.lineTo(54, 112); x.quadraticCurveTo(128, 38, 202, 112); x.lineTo(202, 314); x.closePath(); x.fill();
    for (let i = 0; i < 7; i++) {
      x.fillStyle = i % 2 ? '#5c3721' : '#684026';
      const px = 61 + i * 19;
      x.fillRect(px, 106 + Math.abs(3 - i) * 7, 15, 208 - Math.abs(3 - i) * 7);
    }
    x.strokeStyle = 'rgba(38,22,13,.55)'; x.lineWidth = 4;
    x.beginPath(); x.moveTo(61, 164); x.lineTo(195, 164); x.moveTo(61, 238); x.lineTo(195, 238); x.stroke();
    x.fillStyle = '#201713';
    for (const y of [166, 240]) for (const px of [76, 116, 156, 185]) { x.beginPath(); x.arc(px, y, 3.2, 0, Math.PI * 2); x.fill(); }
  } else {
    x.fillRect(54, 34, 148, 250);
    const g = x.createLinearGradient(66, 44, 188, 270);
    g.addColorStop(0, '#8aa0a0'); g.addColorStop(0.45, '#33494d'); g.addColorStop(1, '#172325');
    x.fillStyle = g; x.fillRect(68, 50, 120, 216);
    x.fillStyle = madera;
    x.fillRect(120, 50, 13, 216); x.fillRect(68, 143, 120, 12);
    x.fillStyle = 'rgba(232,214,174,.2)';
    x.beginPath(); x.moveTo(78, 58); x.lineTo(116, 52); x.lineTo(82, 151); x.lineTo(67, 151); x.closePath(); x.fill();
    if (tipo === 'contraventana') {
      for (const sx of [18, 202]) {
        x.fillStyle = '#60391f'; x.fillRect(sx, 48, 36, 216);
        x.strokeStyle = 'rgba(42,22,12,.4)'; x.lineWidth = 3;
        for (let y = 59; y < 255; y += 17) { x.beginPath(); x.moveTo(sx + 4, y); x.lineTo(sx + 32, y + 2); x.stroke(); }
      }
    }
  }
  x.strokeStyle = tinta; x.lineWidth = 5; x.globalAlpha = 0.55;
  x.strokeRect(32, 18, 192, 288);
  x.globalAlpha = 1;
  x.fillStyle = papel;
  x.fillRect(26, 286, 204, 18);
  x.fillStyle = 'rgba(71,45,26,.34)'; x.fillRect(36, 304, 184, 7);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function materialPlano(nombre, texture) {
  return new THREE.MeshStandardMaterial({
    name: `acuarela_${nombre}`,
    map: texture,
    alphaTest: 0.08,
    roughness: 1,
    metalness: 0,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
}

export async function crearMateriales() {
  const piedra = materialAcuarela('arenisca', { pigmento: '#a77942', pigmento2: '#d0aa69', patron: 'piedra', seed: 1 });
  const silleria = materialAcuarela('silleria', { pigmento: '#9d8255', pigmento2: '#d0b077', patron: 'silleria', seed: 2 });
  const teja = materialAcuarela('teja', { pigmento: '#974834', pigmento2: '#c98258', patron: 'teja', seed: 3 });
  const madera = materialAcuarela('madera', { pigmento: '#5f351e', pigmento2: '#9a6540', patron: 'madera', seed: 4 });
  const empedrado = materialAcuarela('empedrado', { pigmento: '#817763', pigmento2: '#b4a587', patron: 'cobble', seed: 5 });
  const tierra = materialAcuarela('tierra', { pigmento: '#77613e', pigmento2: '#a88956', patron: 'tierra', seed: 6 });
  const hierba = materialAcuarela('hierba', { pigmento: '#566f3c', pigmento2: '#9a9a61', patron: 'hierba', seed: 7, tinta: '#384728' });
  const escamas = materialAcuarela('escamas_cimborrio', { pigmento: '#8f7147', pigmento2: '#d3ad70', patron: 'escamas', seed: 8 });
  const yeso = materialAcuarela('yeso_cal', { pigmento: '#c0a173', pigmento2: '#e4c99b', patron: 'yeso', seed: 9 });
  const entramado = materialAcuarela('entramado', { pigmento: '#b89568', pigmento2: '#dec493', patron: 'yeso', seed: 10 });

  const ce = entramado.map.image;
  const xe = ce.getContext('2d');
  xe.globalCompositeOperation = 'multiply';
  xe.strokeStyle = 'rgba(78,45,25,.55)';
  xe.lineWidth = 10;
  for (const x of [3, 126, 249]) { xe.beginPath(); xe.moveTo(x, -8); xe.lineTo(x + 5, 264); xe.stroke(); }
  for (const y of [3, 126, 249]) { xe.beginPath(); xe.moveTo(-8, y); xe.lineTo(264, y + 4); xe.stroke(); }
  xe.globalCompositeOperation = 'source-over';
  entramado.map.needsUpdate = true;

  const silleriaOscura = silleria.clone();
  silleriaOscura.name = 'acuarela_silleria_oscura'; silleriaOscura.color.set(0x9c8a68);

  const doble = THREE.DoubleSide;
  for (const m of [piedra, silleria, silleriaOscura, teja, madera, yeso, entramado, empedrado, escamas, tierra, hierba]) m.side = doble;
  empedrado.polygonOffset = true; empedrado.polygonOffsetFactor = -1; empedrado.polygonOffsetUnits = -1;

  const calzada = empedrado.clone();
  calzada.name = 'acuarela_calzada'; calzada.color.set(0xbfae92);
  const acera = empedrado.clone();
  acera.name = 'acuarela_acera'; acera.color.set(0xd5c39d);
  const borde = silleria.clone();
  borde.name = 'acuarela_borde'; borde.color.set(0xd2bd91);
  for (const m of [calzada, acera, borde]) {
    m.side = doble; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1;
  }

  const oscuro = new THREE.MeshStandardMaterial({ name: 'acuarela_hueco', color: 0x241b14, roughness: 1, metalness: 0 });
  const vidrio = materialAcuarela('vidrio', { pigmento: '#405b5c', pigmento2: '#82918a', patron: 'yeso', seed: 11, tinta: '#243737' }, { emissive: 0x071111, emissiveIntensity: 0.18, side: doble });
  oscuro.side = doble;
  const hierbaSimple = hierba.clone();
  const tronco = madera.clone(); tronco.color.set(0x765139);
  const hoja = hierba.clone(); hoja.color.set(0x819061);
  const aguaSimple = materialAcuarela('agua', { pigmento: '#638b8d', pigmento2: '#9eb4a6', patron: 'yeso', seed: 12, tinta: '#42666a' }, { transparent: true, opacity: 0.84, side: doble });
  const farol = materialAcuarela('farol', { pigmento: '#c48745', pigmento2: '#e8bd73', patron: 'yeso', seed: 13 }, { emissive: 0xd77a27, emissiveIntensity: 0.55 });
  const hierro = materialAcuarela('hierro', { pigmento: '#34302a', pigmento2: '#625449', patron: 'yeso', seed: 14, tinta: '#201b17' });

  return {
    piedra, silleria, silleriaOscura, teja, madera, empedrado, tierra, hierba, escamas, yeso, entramado,
    oscuro, vidrio, hierbaSimple, tronco, hoja, aguaSimple, calzada, acera, borde, farol, hierro,
    ventana: materialPlano('ventana', texturaApertura('ventana')),
    ventanaContraventana: materialPlano('ventana_contraventana', texturaApertura('contraventana')),
    puerta: materialPlano('puerta', texturaApertura('puerta'))
  };
}
