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
const port = 8138;
const urlArg = process.argv[2] || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = urlArg ? null : spawn('python', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });

async function waitServer(url) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try { const r = await fetch(url); if (r.ok) return; } catch {}
    await sleep(180);
  }
  throw new Error('Servidor no disponible');
}

async function main() {
  const targetUrl = urlArg || `http://127.0.0.1:${port}/index.html`;
  if (!urlArg) await waitServer(targetUrl);
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--use-angle=default', '--enable-gpu', '--window-size=960,540'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 960, height: 540, deviceScaleFactor: 1 });
  const consoleMessages = [];
  page.on('console', (m) => consoleMessages.push({ type: m.type(), text: m.text() }));
  page.on('pageerror', (e) => consoleMessages.push({ type: 'pageerror', text: String(e) }));
  await page.goto(targetUrl, { waitUntil: 'networkidle2', timeout: 60000 });
  await page.waitForFunction(() => window.ZAMORA && window.ZAMORA.info().ready, { timeout: 25000 });
  await sleep(500);

  const antes = await page.evaluate(() => window.ZAMORA.info().player);
  await page.keyboard.press('f');
  await sleep(220);
  const trasF = await page.evaluate(() => window.ZAMORA.info().player);
  await page.keyboard.down('Space');
  await sleep(1200);
  await page.keyboard.up('Space');
  const trasSubir = await page.evaluate(() => window.ZAMORA.info().player);
  await page.keyboard.down('w');
  await sleep(800);
  await page.keyboard.up('w');
  const trasAvanzar = await page.evaluate(() => window.ZAMORA.info().player);
  await page.keyboard.down('c');
  await sleep(700);
  await page.keyboard.up('c');
  const trasBajar = await page.evaluate(() => window.ZAMORA.info().player);
  const capturaVuelo = path.join(outDir, '06_vuelo_tercera_persona.png');
  await page.screenshot({ path: capturaVuelo, type: 'png' });

  await page.keyboard.press('f');
  let aterrizado = null;
  const inicio = Date.now();
  while (Date.now() - inicio < 9000) {
    await sleep(350);
    aterrizado = await page.evaluate(() => window.ZAMORA.info());
    if (!aterrizado.player.flying && !aterrizado.player.landing) break;
  }
  const finalInfo = await page.evaluate(() => window.ZAMORA.info());
  await browser.close();

  const report = {
    fecha: new Date().toISOString(),
    url: targetUrl,
    antes,
    trasF,
    trasSubir,
    trasAvanzar,
    trasBajar,
    final: finalInfo.player,
    camera: finalInfo.camera,
    ascensoM: Number((trasSubir.y - trasF.y).toFixed(2)),
    avanceHorizontalM: Number(Math.hypot(trasAvanzar.x - trasSubir.x, trasAvanzar.z - trasSubir.z).toFixed(2)),
    descensoM: Number((trasBajar.y - trasAvanzar.y).toFixed(2)),
    aterrizajeCompleto: !finalInfo.player.flying && !finalInfo.player.landing,
    capture: 'capturas/06_vuelo_tercera_persona.png',
    consoleMessages
  };
  fs.writeFileSync(path.join(outDir, 'verificacion_vuelo_calles.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    ok: trasF.flying && report.ascensoM > 3 && report.avanceHorizontalM > 2 && report.descensoM < -1 && report.aterrizajeCompleto && finalInfo.errors.length === 0,
    ascensoM: report.ascensoM,
    avanceHorizontalM: report.avanceHorizontalM,
    descensoM: report.descensoM,
    aterrizajeCompleto: report.aterrizajeCompleto,
    cameraBlocked: finalInfo.camera.blocked,
    errors: finalInfo.errors,
    consoleErrors: consoleMessages.filter((m) => m.type === 'error' || m.type === 'pageerror')
  }, null, 2));
}

try { await main(); }
finally { if (server) server.kill(); }
