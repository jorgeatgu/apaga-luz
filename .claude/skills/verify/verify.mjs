// Comprueba la web construida en un navegador. Uso y límites, en SKILL.md.
//
//   node .claude/skills/verify/verify.mjs [/ruta/ …] [--out carpeta]
//
// Construye en una carpeta temporal (no toca `build/`), abre cada ruta en móvil y en escritorio, y
// sale con 1 si algo falla. Antes comprueba que el detector ve un error provocado.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const VITE = join(ROOT, 'node_modules/vite/bin/vite.js');
const VIEWPORTS = {
  movil: { width: 390, height: 844 },
  escritorio: { width: 1280, height: 900 }
};
// GA4 y AdSense no se cargan nunca: una pasada automática contaría como visitas.
const THIRD_PARTIES =
  /googletagmanager|google-analytics|analytics\.google|googlesyndication|doubleclick|adtrafficquality|fundingchoicesmessages/;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: join(tmpdir(), 'apaga-luz-verify') }
  }
});
const routes = [...new Set(['/', ...positionals])];
const out = resolve(values.out);
process.chdir(ROOT);

const freePort = () =>
  new Promise((done, fail) => {
    const probe = createServer().once('error', fail);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });

function build(outDir) {
  return new Promise((done, fail) => {
    const child = spawn(
      process.execPath,
      [VITE, 'build', '--outDir', outDir, '--emptyOutDir'],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );
    // El build da miles de avisos de CSS conocidos: solo se enseña el final si falla.
    let log = '';
    child.stderr.setEncoding('utf8').on('data', text => (log += text));
    child.once('error', fail);
    child.once('close', code =>
      code === 0
        ? done()
        : fail(new Error(`vite build salió con ${code}\n${log.slice(-3000)}`))
    );
  });
}

async function serve(outDir) {
  const port = await freePort();
  const child = spawn(
    process.execPath,
    [
      VITE,
      'preview',
      '--outDir',
      outDir,
      '--port',
      String(port),
      '--strictPort',
      '--open',
      'false'
    ],
    { stdio: 'ignore' }
  );
  const origin = `http://localhost:${port}`;
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && child.exitCode === null) {
    if (
      await fetch(origin).then(
        r => r.ok,
        () => false
      )
    )
      return { origin, child };
    await new Promise(r => setTimeout(r, 100));
  }
  child.kill();
  throw new Error('vite preview no responde');
}

// El Chromium de Playwright cambia con cada versión y puede no estar descargado: entonces, Chrome.
const launch = () =>
  chromium.launch(
    existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }
  );

// Abre una ruta y devuelve los fallos que ve. `breakIt` mete un error a propósito.
async function check(
  browser,
  origin,
  route,
  viewport,
  { breakIt = false } = {}
) {
  const failures = [];
  const context = await browser.newContext({
    viewport: VIEWPORTS[viewport],
    hasTouch: viewport === 'movil'
  });
  const page = await context.newPage();
  await page.route(THIRD_PARTIES, r => r.abort());
  page.on('pageerror', e => failures.push(`excepción: ${e.message}`));
  page.on('console', m => {
    const { url } = m.location();
    if (m.type() === 'error' && !THIRD_PARTIES.test(url))
      failures.push(`consola: ${m.text()} ${url.replace(origin, '')}`);
  });
  if (breakIt)
    await page.addInitScript(() =>
      setTimeout(() => {
        throw new Error('a propósito');
      })
    );

  try {
    await page.goto(origin + route, { waitUntil: 'load' });
    await page
      .waitForLoadState('networkidle', { timeout: 10000 })
      .catch(() => {});
    if (!(await page.locator('h1').first().isVisible()))
      failures.push('no se ve el h1');
    const html = await page.content();
    if (html.includes('<!--dd:'))
      failures.push('quedan marcadores <!--dd: sin sustituir');
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    if (overflow > 1)
      failures.push(`la página se desborda ${overflow} px a lo ancho`);
    if (route === '/') {
      const hours = await page
        .locator('.container-table-price-element')
        .count();
      // 23 o 25 en los cambios de hora.
      if (hours < 23 || hours > 25)
        failures.push(`la tabla de hoy tiene ${hours} horas`);
    }
    if (!breakIt) {
      const name = route.replaceAll('/', '-').replace(/^-|-$/g, '') || 'home';
      const file = join(out, `${name}-${viewport}.png`);
      await page.screenshot({ path: file, fullPage: true });
      console.log(`captura: ${file}`);
    }
  } catch (error) {
    failures.push(error.message.split('\n')[0]);
  } finally {
    await context.close();
  }
  return failures;
}

const buildDir = mkdtempSync(join(tmpdir(), 'apaga-luz-verify-build-'));
let server;
let browser;
try {
  mkdirSync(out, { recursive: true });
  await build(buildDir);
  // `vite preview` responde con la portada a una ruta que no existe: se mira en el build.
  const missing = routes.filter(
    r => !existsSync(join(buildDir, r, 'index.html'))
  );
  if (missing.length)
    throw new Error(`no están en el build: ${missing.join(', ')}`);

  [server, browser] = await Promise.all([serve(buildDir), launch()]);

  const provoked = await check(browser, server.origin, '/', 'escritorio', {
    breakIt: true
  });
  if (!provoked.some(f => f.includes('a propósito')))
    throw new Error(
      'el detector no ve un error provocado: esta comprobación no vale'
    );

  // De tres en tres rutas, cada una en los dos tamaños: más a la vez satura el portátil.
  const pending = [...routes];
  const worker = async () => {
    for (let route = pending.shift(); route; route = pending.shift()) {
      const current = route;
      const results = await Promise.all(
        Object.keys(VIEWPORTS).map(async v => [
          v,
          await check(browser, server.origin, current, v)
        ])
      );
      for (const [viewport, failures] of results) {
        console.log(`${failures.length ? '✗' : '✓'} ${current} ${viewport}`);
        for (const f of new Set(failures)) console.log(`    ${f}`);
        if (failures.length) process.exitCode = 1;
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
} catch (error) {
  console.error(`✗ ${error.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server?.child.kill();
  rmSync(buildDir, { recursive: true, force: true });
}
