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

// --- Home (Sprint 08, fase 1) ---

const home = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

// Cifras respaldadas (GLOSSARY.md) que cada página puede mostrar en su texto
// visible: salen de nuestros datos o de una fuente enlazada. La home no tiene
// ninguna.
const CIFRAS_RESPALDADAS = {
  'index.html': []
};

// HTML del <body> sin <script>, <style> ni comentarios: lo que se ve, con sus
// etiquetas. Los placeholders <!--dd:…--> son comentarios; su texto por
// defecto queda fuera de ellos y cuenta como visible.
function visibleHtml(html) {
  const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? '';
  return body
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

const visibleText = html =>
  visibleHtml(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&#37;|&percnt;/gi, '%')
    .replace(/\s+/g, ' ');

function hostnameOf(href) {
  try {
    return new URL(href, 'https://www.apaga-luz.com/').hostname;
  } catch {
    return '';
  }
}

test('la home no muestra ningún porcentaje fuera de las cifras respaldadas', () => {
  const percentages = [
    ...visibleText(home).matchAll(/\d+(?:[.,]\d+)?\s?%/g)
  ].map(([match]) => match);

  assert.deepEqual(
    percentages.filter(p => !CIFRAS_RESPALDADAS['index.html'].includes(p)),
    []
  );
});

test('la home enlaza de forma visible a ESIOS y a OMIE', () => {
  const visibleLinks = [
    ...visibleHtml(home).matchAll(/<a\s[^>]*>([\s\S]*?)<\/a>/gi)
  ]
    .filter(([, text]) => text.replace(/<[^>]+>/g, '').trim() !== '')
    .map(([tag]) => hostnameOf(attr(tag, 'href') ?? ''));

  for (const domain of ['esios.ree.es', 'omie.es']) {
    assert.ok(
      visibleLinks.some(host => host === domain || host.endsWith(`.${domain}`)),
      `falta un enlace visible a ${domain}`
    );
  }
});

test('ningún enlace de la home apunta a desokupa', () => {
  const hrefs = [...home.matchAll(/\shref\s*=\s*["']([^"']*)["']/gi)]
    .map(([, href]) => href)
    .filter(href => /desokupa/i.test(href));

  assert.deepEqual(hrefs, []);
});

test('el JSON-LD de la home no se presenta como «Dataset oficial»', () => {
  const jsonLd = [
    ...home.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    )
  ].map(([, json]) => json);

  assert.ok(jsonLd.length > 0, 'no se ha encontrado JSON-LD en la home');
  assert.deepEqual(
    jsonLd.filter(json => /Dataset oficial/i.test(json)),
    []
  );
});
