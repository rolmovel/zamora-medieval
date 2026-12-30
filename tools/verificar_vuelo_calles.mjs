import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'capturas');
fs.mkdirSync(outDir, { recursive: true });
const urlArg = process.argv[2];
const port = 8138;
let server = null;

const candidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];
const executablePath = candidates.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No se encuentra Chrome ni Edge en las rutas estándar');

async function waitServer(url) {
  const deadline = Date.now() + 12000;
  let last;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
      last = new Error(`HTTP ${r.status}`);
    } catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw last || new Error('Servidor no disponible');
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function main() {
  let url = urlArg;
  if (!url) {
    server = spawn('python', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    url = `http://127.0.0.1:${port}/index.html`;
    await waitServer(url);
  }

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
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.waitForFunction(() => window.ZAMORA && window.ZAMORA.info().ready, { timeout: 30000 });
  await sleep(600);

  const initial = await page.evaluate(() => window.ZAMORA.info());

  const rutas = await page.evaluate(async () => {
    const mapa = await fetch('./webdatos/mapa.json').then((r) => r.json());
    const interes = (w) => (
      (w.n === 'Rúa de los Francos' && ['pedestrian', 'living_street'].includes(w.t)) ||
      (w.n === 'Calle del Troncoso' && ['pedestrian', 'living_street'].includes(w.t)) ||
      (w.n === 'Plaza de la Catedral' && w.t === 'living_street')
    );
    const muestras = (pts) => {
      const out = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(1, Math.ceil(len / 2.5));
        for (let j = 0; j < n; j++) {
          const t = j / n;
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      out.push(pts[pts.length - 1]);
      return out;
    };
    const resultados = [];
    for (const w of mapa.calles) {
      if (!interes(w) || w.p.length < 2) continue;
      const cerrada = Math.hypot(w.p[0][0] - w.p[w.p.length - 1][0], w.p[0][1] - w.p[w.p.length - 1][1]) < 0.15;
      if (cerrada) continue;
      const puntos = muestras(w.p);
      const r = window.ZAMORA.simularRecorrido(puntos);
      resultados.push({
        nombre: w.n,
        tipo: w.t,
        puntos: puntos.length,
        success: r.success,
        bloqueados: r.result.filter((p) => p.blocked).slice(0, 8)
      });
    }
    return resultados;
  });

  await page.evaluate(() => {
    window.ZAMORA.setGX(1);
    window.ZAMORA.teleportSitio('calle_casco');
  });
  await sleep(350);
  const capturaCalle = path.join(outDir, '06_calle_libre_gx1.png');
  await page.screenshot({ path: capturaCalle, type: 'png' });

  const antesVuelo = await page.evaluate(() => {
    window.ZAMORA.teleport(-480, 290, -1.35, -0.18);
    window.ZAMORA.setFlight(true);
    return window.ZAMORA.info().player;
  });
  await page.keyboard.down('Space');
  await sleep(5000);
  await page.keyboard.up('Space');
  await page.evaluate(() => window.ZAMORA.setView(-1.35, -0.18));
  await sleep(500);
  const duranteVuelo = await page.evaluate(() => window.ZAMORA.info().player);
  const capturaVuelo = path.join(outDir, '07_vuelo_catedral_puente.png');
  await page.screenshot({ path: capturaVuelo, type: 'png' });

  const antesHorizontal = await page.evaluate(() => {
    window.ZAMORA.setView(-1.35, 0);
    return window.ZAMORA.info().player;
  });
  await page.keyboard.down('w');
  await sleep(1000);
  await page.keyboard.up('w');
  await sleep(250);
  const despuesHorizontal = await page.evaluate(() => window.ZAMORA.info().player);
  const horizontalM = Math.hypot(despuesHorizontal.x - antesHorizontal.x, despuesHorizontal.z - antesHorizontal.z);

  const antesBajar = await page.evaluate(() => window.ZAMORA.info().player);
  await page.keyboard.down('c');
  await sleep(1000);
  await page.keyboard.up('c');
  await sleep(250);
  const despuesBajar = await page.evaluate(() => window.ZAMORA.info().player);
  const descensoConCM = antesBajar.y - despuesBajar.y;

  await page.keyboard.press('f');
  await page.waitForFunction(() => {
    const p = window.ZAMORA.info().player;
    return !p.flying && !p.landing;
  }, { timeout: 12000 });
  await sleep(250);
  const despuesAterrizaje = await page.evaluate(() => {
    const p = window.ZAMORA.info().player;
    return { ...p, blocked: window.ZAMORA.simularRecorrido([[p.x, p.z]]).result[0].blocked };
  });
  const capturaAterrizaje = path.join(outDir, '08_tras_aterrizaje.png');
  await page.screenshot({ path: capturaAterrizaje, type: 'png' });

  const medida = await page.evaluate(() => window.ZAMORA.measureFrames(18, 6));
  const finalInfo = await page.evaluate(() => window.ZAMORA.info());
  await browser.close();

  const report = {
    fecha: new Date().toISOString(),
    url,
    initial,
    rutas,
    vuelo: {
      antesVuelo,
      duranteVuelo,
      ascensoM: Number((duranteVuelo.y - antesVuelo.y).toFixed(2)),
      horizontalM: Number(horizontalM.toFixed(2)),
      descensoConCM: Number(descensoConCM.toFixed(2)),
      despuesAterrizaje,
      aterrizajeLibre: !despuesAterrizaje.blocked && !despuesAterrizaje.flying && !despuesAterrizaje.landing
    },
    medida,
    capturas: {
      calle: path.relative(root, capturaCalle).replaceAll('\\', '/'),
      vuelo: path.relative(root, capturaVuelo).replaceAll('\\', '/'),
      aterrizaje: path.relative(root, capturaAterrizaje).replaceAll('\\', '/')
    },
    consoleMessages,
    finalInfo
  };
  fs.writeFileSync(path.join(outDir, 'verificacion_vuelo_calles.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    ok: finalInfo.errors.length === 0 && rutas.every((r) => r.success) && report.vuelo.aterrizajeLibre && report.vuelo.ascensoM > 15 && report.vuelo.horizontalM > 3 && report.vuelo.descensoConCM > 2,
    url,
    rutas: rutas.map((r) => ({ nombre: r.nombre, tipo: r.tipo, success: r.success, bloqueados: r.bloqueados.length })),
    ascensoM: report.vuelo.ascensoM,
    horizontalM: report.vuelo.horizontalM,
    descensoConCM: report.vuelo.descensoConCM,
    aterrizajeLibre: report.vuelo.aterrizajeLibre,
    msGX: medida.avgMs,
    errors: finalInfo.errors,
    consoleErrors: consoleMessages.filter((m) => m.type === 'error' || m.type === 'pageerror')
  }, null, 2));
}

try {
  await main();
} finally {
  if (server) server.kill();
}
