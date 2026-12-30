import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'capturas');
fs.mkdirSync(outDir, { recursive: true });

const candidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];
const executablePath = candidates.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No se encuentra Chrome ni Edge en las rutas estándar');

const port = 8137;
const server = spawn('python', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe']
});
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });

async function waitServer() {
  const url = `http://127.0.0.1:${port}/index.html`;
  const deadline = Date.now() + 10000;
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

async function main() {
  await waitServer();
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: [
      '--use-angle=default',
      '--enable-gpu',
      '--window-size=960,540',
      '--disable-dev-shm-usage'
    ]
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 960, height: 540, deviceScaleFactor: 1 });
  const consoleMessages = [];
  page.on('console', (m) => consoleMessages.push({ type: m.type(), text: m.text() }));
  page.on('pageerror', (e) => consoleMessages.push({ type: 'pageerror', text: String(e) }));

  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle2', timeout: 45000 });
  await page.waitForFunction(() => window.ZAMORA && window.ZAMORA.info().ready, { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 700));

  const initialInfo = await page.evaluate(() => window.ZAMORA.info());

  // Comprobación de entrada real: una tecla W durante 0,5 s desplaza al jugador sobre el puente.
  const beforeKey = await page.evaluate(() => ({ ...window.ZAMORA.info().player }));
  await page.keyboard.down('w');
  await new Promise((r) => setTimeout(r, 500));
  await page.keyboard.up('w');
  await new Promise((r) => setTimeout(r, 250));
  const afterKey = await page.evaluate(() => ({ ...window.ZAMORA.info().player }));
  const keyDisplacement = Math.hypot(afterKey.x - beforeKey.x, afterKey.z - beforeKey.z);

  const waypoints = [[154, 420], [153.9, 401], [148.4, 291], [152.2, 188], [152.2, 142], [151.8, 132], [151.6, 122], [154.6, 112], [171.5, 102], [191.6, 93]];
  const route = await page.evaluate((wps) => window.ZAMORA.simularRecorrido(wps), waypoints);

  const sites = await page.evaluate(() => window.ZAMORA.sitios);
  const capturesOff = new Set(['puente_catedral', 'calle_casco', 'puerta_muralla']);
  const results = [];

  for (const [index, site] of sites.entries()) {
    await page.evaluate(async (siteName) => {
      window.ZAMORA.setGX(1);
      window.ZAMORA.teleportSitio(siteName);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, site);
    await new Promise((r) => setTimeout(r, 250));
    const gx1 = await page.evaluate(() => window.ZAMORA.measureFrames(18, 6));
    const file1 = path.join(outDir, `${String(index + 1).padStart(2, '0')}_${site}_gx1.png`);
    await page.mouse.move(8, 8);
    await page.screenshot({ path: file1, type: 'png' });

    await page.evaluate(async (siteName) => {
      window.ZAMORA.setGX(0);
      window.ZAMORA.teleportSitio(siteName);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, site);
    await new Promise((r) => setTimeout(r, 250));
    const gx0 = await page.evaluate(() => window.ZAMORA.measureFrames(18, 6));
    let file0 = null;
    if (capturesOff.has(site)) {
      file0 = path.join(outDir, `${String(index + 1).padStart(2, '0')}_${site}_gx0.png`);
      await page.mouse.move(8, 8);
      await page.screenshot({ path: file0, type: 'png' });
    }

    results.push({
      site,
      label: gx1.label || site,
      gx1,
      gx0,
      captureGx1: path.relative(root, file1).replaceAll('\\', '/'),
      captureGx0: file0 ? path.relative(root, file0).replaceAll('\\', '/') : null
    });
  }

  const finalInfo = await page.evaluate(() => window.ZAMORA.info());
  await browser.close();

  const report = {
    fecha: new Date().toISOString(),
    url: `http://127.0.0.1:${port}/index.html`,
    viewport: { width: 960, height: 540, deviceScaleFactor: 1 },
    executablePath,
    initialInfo,
    finalInfo,
    consoleMessages,
    controles: {
      keyDisplacementMetersIn05s: Number(keyDisplacement.toFixed(3)),
      beforeKey,
      afterKey,
      route
    },
    resultados: results
  };
  fs.writeFileSync(path.join(outDir, 'mediciones.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    ok: finalInfo.errors.length === 0 && route.success,
    gpu: initialInfo.gpu,
    keyDisplacement: report.controles.keyDisplacementMetersIn05s,
    routeSuccess: route.success,
    mediciones: results.map((r) => ({ site: r.site, gx1: r.gx1.avgMs, gx0: r.gx0.avgMs, calls1: r.gx1.drawCalls, calls0: r.gx0.drawCalls })),
    errors: finalInfo.errors,
    consoleErrors: consoleMessages.filter((m) => m.type === 'error' || m.type === 'pageerror')
  }, null, 2));
}

try {
  await main();
} finally {
  server.kill();
}
