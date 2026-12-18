import { chromium } from '/home/claude/node_tools/node_modules/playwright/index.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const logs = []; page.on('pageerror', e => logs.push('ERR ' + e.message));
await page.goto('http://localhost:8765/?auto&calidad=baja&bots=1&pos=-66,11.9,0&yaw=0');
await page.waitForFunction(() => window.juego?.partida, null, { timeout: 90000 });
await page.waitForTimeout(3000);
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y, radiusX: 5, radiusY: 5, force: 1 })) });
const est = () => page.evaluate(() => { const j = juego.jugador; return { yaw: +(j.yaw * 180 / Math.PI).toFixed(2), pitch: +(j.pitch * 180 / Math.PI).toFixed(2), pos: j.pos.map(x => +x.toFixed(2)), mover: juego.entrada.mover.map(x => +x.toFixed(2)), dedos: juego.entrada._dedos.size, gatillo: juego.entrada.gatillo }; });
const r = [];
await page.evaluate(() => { juego.ajustes.asistencia = false; });
r.push(['inicio', await est()]);
// Dedo 1: stick (izquierda) empuja hacia arriba
await touch('touchStart', [[1, 150, 300]]);
for (let k = 1; k <= 8; k++) { await touch('touchMove', [[1, 150, 300 - k * 10]]); await page.waitForTimeout(30); }
r.push(['stick adelante', await est()]);
// Dedo 2: mira (derecha) arrastra 100 px a la derecha mientras el dedo 1 sigue apretado
await touch('touchMove', [[1, 150, 220], [2, 600, 200]]).catch(() => {});
await touch('touchStart', [[1, 150, 220], [2, 600, 200]]);
for (let k = 1; k <= 10; k++) { await touch('touchMove', [[1, 150, 220], [2, 600 + k * 10, 200]]); await page.waitForTimeout(30); }
await page.waitForTimeout(300);
r.push(['mira +100px (esperado ~-38°)', await est()]);
// Soltar el stick mientras la mira sigue: no debe saltar nada
await touch('touchEnd', [[2, 700, 200]]);
await page.waitForTimeout(200);
r.push(['suelta stick', await est()]);
for (let k = 1; k <= 5; k++) { await touch('touchMove', [[2, 700, 200 + k * 10]]); await page.waitForTimeout(30); }
await page.waitForTimeout(200);
r.push(['mira +50px abajo (esperado pitch ~-19°)', await est()]);
await touch('touchEnd', []);
await page.waitForTimeout(200);
r.push(['todo suelto', await est()]);
// Botón fuego + arrastre
const fuego = await page.evaluate(() => { const b = document.querySelector('[data-b="fuego"]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
await touch('touchStart', [[3, fuego[0], fuego[1]]]);
await page.waitForTimeout(100);
const g = await est();
for (let k = 1; k <= 5; k++) { await touch('touchMove', [[3, fuego[0] - k * 10, fuego[1]]]); await page.waitForTimeout(30); }
await page.waitForTimeout(200);
r.push(['fuego apretado', g]);
r.push(['fuego + arrastre 50px izq (esperado yaw +19°)', await est()]);
await touch('touchEnd', []);
await page.waitForTimeout(200);
r.push(['fin', await est(), await page.evaluate(() => juego.arma.disparos)]);
for (const x of r) console.log(JSON.stringify(x));
console.log(logs.join('\n'));
await page.screenshot({ path: '/tmp/tactil.png' });
await browser.close();
