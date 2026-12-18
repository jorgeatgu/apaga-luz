// De un solo uso (Sprint 08, fase 8). Pone el nombre y el correo de contacto en
// la línea de créditos del pie, que es idéntica en todas las páginas.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url);
const EXPECTED = 43;

const OLD_LINE =
  '<p class="footer-texto">Hecho en Zaragoza con mucha maña por un <a class="footer-links" href="https://jorgeatgu.com">maño</a> 2021 - 2026</p>';
const NEW_LINE =
  '<p class="footer-texto">Hecho en Zaragoza con mucha maña por un maño, <a class="footer-links" href="https://jorgeatgu.com">Jorge Aznar</a> · <a class="footer-links" href="mailto:contacto@apaga-luz.com">contacto@apaga-luz.com</a> · 2021 - 2026</p>';

const files = execFileSync('git', ['ls-files', '*index.html'], {
  cwd: ROOT,
  encoding: 'utf8'
})
  .trim()
  .split('\n');

const changes = [];
for (const file of files) {
  const url = new URL(file, ROOT);
  const html = await readFile(url, 'utf8');
  if (html.split(OLD_LINE).length === 2) {
    changes.push([url, html.replace(OLD_LINE, NEW_LINE)]);
  }
}

// Se escribe todo o nada
if (changes.length !== EXPECTED) {
  throw new Error(
    `${changes.length} páginas con la línea, se esperaban ${EXPECTED}`
  );
}
await Promise.all(changes.map(([url, html]) => writeFile(url, html)));
console.log(`${changes.length} páginas actualizadas`);
