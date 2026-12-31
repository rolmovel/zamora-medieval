import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'capturas');
fs.mkdirSync(outDir, { recursive: true });
const executablePath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
].find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No se encuentra Chrome ni Edge');

const port = 8137;
const urlArg = process.argv[2] || null;
const server = urlArg ? null : spawn('python', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitServer(url) {
  const deadline = Date.now() + 10000;
  let last;
  while (Date.now() < deadline) {
    try { const r = await fetch(url); if (r.ok) return; last = new Error(`HTTP ${r.status}`); }
    catch (e) { last = e; }
    await sleep(180);
  }
  throw last || new Error('Servidor no disponible');
}

async function main() {
  const targetUrl = urlArg || `http://127.0.0.1:${port}/index.html`;
  if (!urlArg) await waitServer(targetUrl);
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--use-angle=default', '--enable-gpu', '--window-size=960,540', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 960, height: 540, deviceScaleFactor: 1 });
  const consoleMessages = [];
  page.on('console', (m) => consoleMessages.push({ type: m.type(), text: m.text() }));
  page.on('pageerror', (e) => consoleMessages.push({ type: 'pageerror', text: String(e) }));
  await page.goto(targetUrl, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.waitForFunction(() => window.ZAMORA && window.ZAMORA.info().ready, { timeout: 25000 });
  await sleep(650);

  const initialInfo = await page.evaluate(() => window.ZAMORA.info());
  const beforeKey = await page.evaluate(() => ({ ...window.ZAMORA.info().player }));
  await page.keyboard.down('w');
  await sleep(500);
  await page.keyboard.up('w');
  await sleep(250);
  const afterKey = await page.evaluate(() => ({ ...window.ZAMORA.info().player }));
  const keyDisplacement = Math.hypot(afterKey.x - beforeKey.x, afterKey.z - beforeKey.z);

  const rutas = await page.evaluate(async () => {
    const mapa = await fetch('./webdatos/mapa.json').then((r) => r.json());
    const z = window.ZAMORA.info().zona;
    const dentro = (p) => p[0] >= z.minX && p[0] <= z.maxX && p[1] >= z.minZ && p[1] <= z.maxZ;
    const muestras = (pts) => {
      const out = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len > 45) continue;
        const n = Math.max(1, Math.ceil(len / 2.4));
        for (let j = 0; j < n; j++) {
          const t = j / n;
          const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          if (dentro(p)) out.push(p);
        }
      }
      const last = pts[pts.length - 1];
      if (dentro(last)) out.push(last);
      return out;
    };
    const comprobar = (nombre) => {
      const candidatas = mapa.calles
        .filter((w) => w.n === nombre && w.p.length >= 2)
        .filter((w) => !(w.p.length > 5 && Math.hypot(w.p[0][0] - w.p[w.p.length - 1][0], w.p[0][1] - w.p[w.p.length - 1][1]) < 0.15))
        .map((w) => ({ tipo: w.t, puntos: muestras(w.p) }))
        .filter((w) => w.puntos.length >= 4)
        .sort((a, b) => b.puntos.length - a.puntos.length);
      if (!candidatas.length) return { nombre, success: false, motivo: 'no entra en el recorte' };
      const elegida = candidatas[0];
      const r = window.ZAMORA.simularRecorrido(elegida.puntos);
      return {
        nombre,
        tipo: elegida.tipo,
        puntos: elegida.puntos.length,
        success: r.success,
        bloqueados: r.result.filter((p) => p.blocked).slice(0, 8)
      };
    };
    return [comprobar('Calle del Troncoso'), comprobar('Plaza de la Catedral'), comprobar('Calle de la Puerta del Obispo')];
  });

  async function preparar(def) {
    await page.evaluate((d) => {
      window.ZAMORA.setGX(1);
      if (d.vista) window.ZAMORA.vistaGeneral();
      else window.ZAMORA.teleportSitio(d.site);
    }, def);
    await sleep(430);
  }

  const defs = [
    { site: 'salida_catedral', base: '01_salida_catedral', pair: true },
    { site: 'calle_troncoso', base: '02_calle_troncoso_acuarela', pair: true },
    { site: 'vista_general', base: '03_vista_general_cuadrante', pair: true, vista: true },
    { site: 'plaza_catedral', base: '04_plaza_catedral_cimborrio', pair: false },
    { site: 'castillo_murallas', base: '05_castillo_murallas', pair: false }
  ];
  const resultados = [];
  for (const def of defs) {
    await preparar(def);
    const gx1 = await page.evaluate(() => window.ZAMORA.measureFrames(18, 6));
    const file1 = path.join(outDir, `${def.base}_gx1.png`);
    await page.mouse.move(8, 8);
    await page.screenshot({ path: file1, type: 'png' });

    let gx0 = null, file0 = null;
    if (def.pair) {
      await page.evaluate(() => window.ZAMORA.setGX(0));
      await sleep(120);
      gx0 = await page.evaluate(() => window.ZAMORA.measureFrames(18, 6));
      file0 = path.join(outDir, `${def.base}_gx0.png`);
      await page.mouse.move(8, 8);
      await page.screenshot({ path: file0, type: 'png' });
      await page.evaluate(() => window.ZAMORA.setGX(1));
    } else {
      await page.evaluate(() => window.ZAMORA.setGX(0));
      await sleep(100);
      gx0 = await page.evaluate(() => window.ZAMORA.measureFrames(12, 5));
      await page.evaluate(() => window.ZAMORA.setGX(1));
    }
    resultados.push({
      site: def.site,
      gx1,
      gx0,
      captureGx1: path.relative(root, file1).replaceAll(String.fromCharCode(92), '/'),
      captureGx0: file0 ? path.relative(root, file0).replaceAll(String.fromCharCode(92), '/') : null
    });
  }

  const finalInfo = await page.evaluate(() => window.ZAMORA.info());
  await browser.close();
  const report = {
    fecha: new Date().toISOString(),
    url: targetUrl,
    viewport: { width: 960, height: 540, deviceScaleFactor: 1 },
    executablePath,
    initialInfo,
    finalInfo,
    consoleMessages,
    controles: {
      keyDisplacementMetersIn05s: Number(keyDisplacement.toFixed(3)),
      beforeKey,
      afterKey,
      rutas
    },
    resultados
  };
  fs.writeFileSync(path.join(outDir, 'mediciones.json'), JSON.stringify(report, null, 2));
  const resumenMed = resultados.map((r) => ({ site: r.site, gx1: r.gx1.avgMs, gx0: r.gx0.avgMs, calls1: r.gx1.drawCalls, calls0: r.gx0.drawCalls }));
  console.log(JSON.stringify({
    ok: finalInfo.errors.length === 0 && keyDisplacement > 0.8 && rutas.some((r) => r.success),
    gpu: initialInfo.gpu,
    keyDisplacement: report.controles.keyDisplacementMetersIn05s,
    rutas,
    mediciones: resumenMed,
    errors: finalInfo.errors,
    consoleErrors: consoleMessages.filter((m) => m.type === 'error' || m.type === 'pageerror')
  }, null, 2));
}

try { await main(); }
finally { if (server) server.kill(); }
