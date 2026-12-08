import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const noticias = new URL('../../noticias/', import.meta.url);

// HTML fuente de cada index.html de noticias/, con su ruta relativa
const articles = readdirSync(noticias, { recursive: true })
  .filter(file => file === 'index.html' || file.endsWith('/index.html'))
  .map(file => ({
    file: `noticias/${file}`,
    html: readFileSync(new URL(file, noticias), 'utf8')
  }));

// Dominios de enlaces pagados (Sprint 08, fase 2). Excepción: los 2 enlaces a
// lodgify.com de noticias/sincronizar-calendario-airbnb/ van sin sponsored
// porque el acuerdo con el anunciante lo pide así; este test no los vigila.
const SPONSORED_DOMAINS = [
  'desokupademolition.com',
  'expressvpn.com',
  'bbva.com',
  'totalenergiesluzygas.es',
  'naturgy.es',
  'protenergia.com'
];

const attr = (tag, name) =>
  tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1];

function anchors() {
  return articles.flatMap(({ file, html }) =>
    [...html.matchAll(/<a\s[^>]*>/gi)].map(([tag]) => ({ file, tag }))
  );
}

function isSponsoredDomain(href) {
  let hostname;
  try {
    ({ hostname } = new URL(href, 'https://www.apaga-luz.com/'));
  } catch {
    return false;
  }
  return SPONSORED_DOMAINS.some(
    domain => hostname === domain || hostname.endsWith(`.${domain}`)
  );
}

test('cada enlace a un dominio pagado lleva sponsored en su rel', () => {
  const paid = anchors().filter(({ tag }) =>
    isSponsoredDomain(attr(tag, 'href') ?? '')
  );
  const unmarked = paid.filter(
    ({ tag }) => !(attr(tag, 'rel') ?? '').split(/\s+/).includes('sponsored')
  );

  assert.ok(paid.length > 0, 'no se ha encontrado ningún enlace pagado');
  assert.deepEqual(
    unmarked.map(({ file, tag }) => `${file}: ${tag}`),
    []
  );
});

test('ningún rel contiene dofollow, que no es un valor real', () => {
  const dofollow = articles.flatMap(({ file, html }) =>
    [...html.matchAll(/<[a-z]+\s[^>]*>/gi)]
      .map(([tag]) => ({ file, tag }))
      .filter(({ tag }) => /dofollow/i.test(attr(tag, 'rel') ?? ''))
  );

  assert.deepEqual(
    dofollow.map(({ file, tag }) => `${file}: ${tag}`),
    []
  );
});
