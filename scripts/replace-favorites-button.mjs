// De un solo uso (Sprint 08, fase 12). Cambia el botón «fuente preferida» de los
// artículos por el de Favoritos de Google, que lo sustituye desde el 1 dic 2026.
import { readFile, writeFile, readdir } from 'node:fs/promises';

const NOTICIAS = new URL('../noticias/', import.meta.url);
const EXPECTED = 34;

const OLD_BUTTON =
  /<a href="[^"]*" class="social-share-button preferred-source"[\s\S]*?<\/a>/g;
const NEW_BUTTON =
  '<a href="https://www.google.com/preferences/favorites?q=apaga-luz.com" class="favorites-button" target="_blank" rel="noopener noreferrer">Añadir a favoritos en Google</a>';

const files = (await readdir(NOTICIAS, { recursive: true })).filter(file =>
  file.endsWith('index.html')
);

const changes = [];
for (const file of files) {
  const url = new URL(file, NOTICIAS);
  const html = await readFile(url, 'utf8');
  const found = html.match(OLD_BUTTON)?.length ?? 0;
  if (found > 1) throw new Error(`${file}: ${found} botones`);
  if (found === 1) changes.push([url, html.replace(OLD_BUTTON, NEW_BUTTON)]);
}

// Se escribe todo o nada
if (changes.length !== EXPECTED) {
  throw new Error(
    `${changes.length} artículos con botón, se esperaban ${EXPECTED}`
  );
}
await Promise.all(changes.map(([url, html]) => writeFile(url, html)));
console.log(`${changes.length} artículos actualizados`);
