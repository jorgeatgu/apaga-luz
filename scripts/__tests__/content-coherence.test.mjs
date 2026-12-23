import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  cifrasRespaldadas,
  franjasCentrales,
  horaMasBarata,
  horaMasCara
} from '../cifras-respaldadas.mjs';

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
const manana = readFileSync(
  new URL('../../precio-luz-manana/index.html', import.meta.url),
  'utf8'
);

// Cifras respaldadas (GLOSSARY.md) que cada página puede mostrar en su texto
// visible: salen de nuestros datos o de una fuente enlazada, y cada una lleva
// de dónde sale. La home no tiene ninguna.
const PERIODO_MANANA =
  'scripts/cifras-respaldadas.mjs sobre public/data/all_prices.json, ' +
  'entre diciembre de 2025 y noviembre de 2026';
const CIFRAS_RESPALDADAS = {
  'index.html': [],
  'precio-luz-manana/index.html': [
    // Precio medio por día de la semana frente a la media de lunes a viernes
    // (Sprint 08, fase 4). Se recalculan una vez al año con el script.
    { cifra: '2 %', fuente: `lunes (+2 %) y jueves (−2 %), ${PERIODO_MANANA}` },
    { cifra: '28 %', fuente: `sábado y domingo (−28 %), ${PERIODO_MANANA}` }
  ]
};

const cifras = page => CIFRAS_RESPALDADAS[page].map(({ cifra }) => cifra);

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

// Texto de un fragmento HTML: sin etiquetas, con entidades básicas y espacios
// normalizados.
const textOf = html =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&#37;|&percnt;/gi, '%')
    .replace(/\s+/g, ' ')
    .trim();

const visibleText = html => textOf(visibleHtml(html));

// Bloques JSON-LD de una página, ya parseados
function jsonLdOf(html) {
  return [
    ...html.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    )
  ].map(([, json]) => JSON.parse(json));
}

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
    percentages.filter(p => !cifras('index.html').includes(p)),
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
  const jsonLd = jsonLdOf(home).map(block => JSON.stringify(block));

  assert.ok(jsonLd.length > 0, 'no se ha encontrado JSON-LD en la home');
  assert.deepEqual(
    jsonLd.filter(json => /Dataset oficial/i.test(json)),
    []
  );
});

// --- Mañana (Sprint 08, fase 4) ---

test('mañana no muestra ningún porcentaje ni importe en euros fuera de las cifras respaldadas', () => {
  const text = visibleText(manana);
  const percentages = [...text.matchAll(/\d+(?:[.,]\d+)?\s?%/g)];
  // Importes en euros, sin contar los precios en €/kWh
  const euros = [
    ...text.matchAll(/\d+(?:[.,]\d+)?\s?(?:€|euros?\b)(?!\s*\/\s*kWh)/gi)
  ];

  assert.deepEqual(
    [...percentages, ...euros]
      .map(([match]) => match)
      .filter(cifra => !cifras('precio-luz-manana/index.html').includes(cifra)),
    []
  );
});

test('mañana enlaza de forma visible a ESIOS y a OMIE', () => {
  const visibleLinks = [
    ...visibleHtml(manana).matchAll(/<a\s[^>]*>([\s\S]*?)<\/a>/gi)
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

// --- Mañana, exactitud (Sprint 08, fase 6) ---

// Texto visible y JSON-LD: lo que leen las personas y lo que lee Google
const mananaTexts = {
  'texto visible': visibleText(manana),
  'JSON-LD': JSON.stringify(jsonLdOf(manana))
};

const allPrices = JSON.parse(
  readFileSync(
    new URL('../../public/data/all_prices.json', import.meta.url),
    'utf8'
  )
);
const DIAS_POR_TEMPORADA = horaMasBarata(allPrices);

test('mañana dice por temporada a qué hora es más barata la luz, con las cifras del script', () => {
  const verano = DIAS_POR_TEMPORADA['abril-octubre'];
  const invierno = DIAS_POR_TEMPORADA['noviembre-marzo'];

  for (const [where, text] of Object.entries(mananaTexts)) {
    // Cada cifra, con su temporada y su franja: al revés también sería falso
    for (const frase of [
      `de abril a octubre la hora más barata cayó casi siempre entre las 10:00 y las 18:00 (${verano.centrales} de ${verano.dias} días)`,
      `De noviembre a marzo cayó más a menudo de madrugada, antes de las 08:00 (${invierno.madrugada} de ${invierno.dias} días), pero también muchos días entre las 10:00 y las 18:00 (${invierno.centrales})`
    ]) {
      assert.ok(text.includes(frase), `falta «${frase}» en el ${where}`);
    }
  }
});

test('mañana no presenta el cálculo del PVPC como una subasta', () => {
  for (const [where, text] of Object.entries(mananaTexts)) {
    assert.doesNotMatch(
      text,
      /segunda subasta|dos subastas|subastas diarias|subastas? (?:de |diaria de )?(?:ESIOS|Red Eléctrica)|subastas OMIE/i,
      where
    );
  }
});

test('mañana no da un horario fijo de madrugada ni niega que afecte a las tarifas indexadas', () => {
  for (const [where, text] of Object.entries(mananaTexts)) {
    assert.doesNotMatch(
      text,
      /\b0?[1-7]:00\s?h?\s?(?:-|y las|a)\s?0?[2-7]:00|medianoche y las|suelen estar en la madrugada|\(madrugada\)|no te afecta: tu precio|NO te afecta\./,
      where
    );
    assert.match(text, /indexada/, where);
  }
});

test('mañana no lleva HowTo y todas las entradas de su índice existen', () => {
  assert.deepEqual(
    jsonLdOf(manana).filter(block => block['@type'] === 'HowTo'),
    []
  );

  const toc = manana.match(/<ul class="toc-list">([\s\S]*?)<\/ul>/)?.[1] ?? '';
  const anchorIds = [...toc.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id);

  assert.ok(anchorIds.length > 0, 'el índice está vacío');
  assert.deepEqual(
    anchorIds.filter(id => !manana.includes(`id="${id}"`)),
    []
  );
});

// --- Home, recorte (Sprint 08, fase 5) ---

test('cada pregunta del FAQPage de la home tiene su H2 o H3 visible y su respuesta es un párrafo visible', () => {
  const faq = jsonLdOf(home).find(block => block['@type'] === 'FAQPage');
  assert.ok(faq, 'no se ha encontrado el FAQPage de la home');

  const visible = visibleHtml(home);
  const headings = [...visible.matchAll(/<(h[23])\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map(([, , text]) => textOf(text));
  const paragraphs = [...visible.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map(([, text]) => textOf(text));

  for (const question of faq.mainEntity) {
    assert.ok(
      headings.includes(question.name),
      `«${question.name}» no tiene un H2 ni un H3 visible con el mismo texto`
    );
    assert.ok(
      paragraphs.includes(textOf(question.acceptedAnswer.text)),
      `la respuesta de «${question.name}» no es un párrafo visible de la home`
    );
  }
});

test('la home tiene 6 tarjetas del blog, sin extracto ni enlace repetido, y una es la de Airbnb', () => {
  const cards = [...home.matchAll(/<a\s[^>]*class=["']blog-card[ "'][^>]*>/gi)]
    .map(([tag]) => attr(tag, 'href'));

  assert.equal(cards.length, 6);
  assert.equal(new Set(cards).size, cards.length, 'hay tarjetas con el mismo href');
  assert.ok(cards.includes('/noticias/sincronizar-calendario-airbnb/'));
  assert.doesNotMatch(home, /blog-card-(?:text|excerpt)/);
});

// Contenido de apoyo de la home: los <p data-apoyo>. Solo vigila los bloques
// marcados; un párrafo de apoyo nuevo sin la marca se le escapa.
const PRESUPUESTO_APOYO = 200;

test(`el contenido de apoyo de la home no pasa de ${PRESUPUESTO_APOYO} palabras`, () => {
  const blocks = [...visibleHtml(home).matchAll(/<p\b[^>]*\sdata-apoyo\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map(([, text]) => textOf(text));
  const words = blocks.join(' ').split(/\s+/).filter(Boolean).length;

  assert.ok(blocks.length > 0, 'no hay ningún bloque con data-apoyo');
  assert.ok(words <= PRESUPUESTO_APOYO, `${words} palabras de apoyo`);
});

// --- Favoritos de Google (Sprint 08, fase 12) ---

const FAVORITOS_HREF =
  'https://www.google.com/preferences/favorites?q=apaga-luz.com';
const FAVORITOS_TEXTO = 'Añadir a favoritos en Google';

const root = new URL('../../', import.meta.url);

// HTML fuente de todas las páginas: la raíz, los artículos (ya leídos arriba) y
// el resto de carpetas del sitio. Fuera, las que no se publican desde aquí y las
// ocultas (.claude/worktrees tiene copias de los artículos).
const NO_SON_PAGINAS = ['node_modules', 'build', 'docs', 'drafts', 'public', 'noticias'];
const pages = [
  { file: 'index.html', html: home },
  ...articles,
  ...readdirSync(root, { withFileTypes: true })
    .filter(
      entry =>
        entry.isDirectory() &&
        !entry.name.startsWith('.') &&
        !NO_SON_PAGINAS.includes(entry.name)
    )
    .flatMap(({ name }) =>
      readdirSync(new URL(`${name}/`, root), { recursive: true })
        .filter(file => file === 'index.html' || file.endsWith('/index.html'))
        .map(file => ({
          file: `${name}/${file}`,
          html: readFileSync(new URL(`${name}/${file}`, root), 'utf8')
        }))
    )
];

test('los artículos con botones de compartir, horas baratas y gráficas enlazan una vez a Favoritos', () => {
  const withButton = pages.filter(
    ({ file, html }) =>
      (file.startsWith('noticias/') && html.includes('class="social-share"')) ||
      ['horas-baratas-luz/index.html', 'graficas/index.html'].includes(file)
  );
  const wrong = withButton.filter(({ html }) => {
    const texts = [
      ...visibleHtml(html).matchAll(/<a\s[^>]*>([\s\S]*?)<\/a>/gi)
    ]
      .filter(([tag]) => attr(tag, 'href') === FAVORITOS_HREF)
      .map(([, text]) => textOf(text));
    return texts.length !== 1 || texts[0] !== FAVORITOS_TEXTO;
  });

  // 34 artículos y las 2 páginas el 16 dic 2026
  assert.ok(withButton.length >= 36, `solo hay ${withButton.length} páginas`);
  assert.deepEqual(
    wrong.map(({ file }) => file),
    []
  );
});

test('ninguna página habla de «fuente preferida» ni usa su enlace o su imagen', () => {
  assert.deepEqual(
    pages
      .filter(({ html }) =>
        /fuentes? preferida|preferences\/source|preferred-source/i.test(html)
      )
      .map(({ file }) => file),
    []
  );
});

// --- Pie con nombre y contacto (Sprint 08, fase 8) ---

test('el pie de todas las páginas dice quién mantiene el sitio y cómo escribirle', () => {
  const email = 'contacto@apaga-luz.com';
  const missing = pages.filter(({ html }) => {
    const [, footer = ''] =
      visibleHtml(html).match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/i) ?? [];
    const hasEmail = [
      ...footer.matchAll(/<a\s[^>]*>([\s\S]*?)<\/a>/gi)
    ].some(
      ([tag, text]) =>
        attr(tag, 'href') === `mailto:${email}` && textOf(text) === email
    );
    return !textOf(footer).includes('Jorge Aznar') || !hasEmail;
  });

  // 43 páginas el 17 dic 2026
  assert.ok(pages.length >= 43, `solo hay ${pages.length} páginas`);
  assert.deepEqual(
    missing.map(({ file }) => file),
    []
  );
});

// --- Artículo de electrodomésticos (Sprint 08, fase 17) ---

const electrodomesticos = articles.find(
  ({ file }) => file === 'noticias/mejores-horas-electrodomesticos/index.html'
).html;

test('el artículo de electrodomésticos da las horas por temporada, con las cifras del script', () => {
  const text = visibleText(electrodomesticos);
  const verano = DIAS_POR_TEMPORADA['abril-octubre'];
  const invierno = DIAS_POR_TEMPORADA['noviembre-marzo'];
  const cara = horaMasCara(allPrices);
  const temporadas = Object.values(cara);
  const suma = key => temporadas.reduce((total, n) => total + n[key], 0);
  const num = n => n.toFixed(2).replace('.', ',');
  const kwh = mwh => (mwh / 1000).toFixed(2);
  const max = Object.values(cara).map(n => kwh(n.diferencia));
  const centrales = Object.values(franjasCentrales(allPrices));
  const [tarde, mediodia] = ['14-18', '10-14'].map(franja =>
    centrales.map(season => num(+kwh(season[franja])))
  );
  const sabado = cifrasRespaldadas(allPrices).porDia[5].diferencia;

  for (const frase of [
    `De abril a octubre: casi siempre entre las 10:00 y las 18:00 (${verano.centrales} de ${verano.dias} días)`,
    `De noviembre a marzo: más a menudo de madrugada, antes de las 08:00 (${invierno.madrugada} de ${invierno.dias} días), pero también muchos días entre las 10:00 y las 18:00 (${invierno.centrales})`,
    `La hora más cara: todo el año, casi siempre entre las 18:00 y las 23:00 (${suma('tarde')} de ${suma('dias')} días)`,
    `${num(+max[0])} €/kWh de abril a octubre y de ${num(+max[1])} €/kWh de noviembre a marzo`,
    // Una lavadora de 2 kWh
    `unos ${num(2 * max[0])} € o ${num(2 * max[1])} €`,
    `de 14:00 a 18:00 el kWh costó ${tarde[0]} € de abril a octubre y ${tarde[1]} € de noviembre a marzo; de 10:00 a 14:00, ${mediodia[0]} € y ${mediodia[1]} €`,
    `un ${-sabado} % más baratos que de lunes a viernes`
  ]) {
    assert.ok(text.includes(frase), `falta «${frase}»`);
  }
});

test('la tabla de electrodomésticos no manda a la madrugada en verano ni a las horas caras', () => {
  const table = electrodomesticos.match(
    /id="horarios-electrodomesticos"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/
  )[1];
  const rows = [...table.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
    [...row.matchAll(/<td>([\s\S]*?)<\/td>/g)].map(([, cell]) => textOf(cell))
  );

  assert.equal(rows.length, 7);
  for (const [aparato, verano, invierno] of rows) {
    assert.match(verano, /^(?:Enfría la casa de )?14:00 (?:-|a) 18:00$/, aparato);
    assert.match(
      invierno,
      /^(?:Antes de las 08:00 o |Calienta la casa de )?14:00 (?:-|a) 18:00$/,
      aparato
    );
  }
});

test('el artículo de electrodomésticos no promete ahorros ni fija horarios de madrugada', () => {
  // Cuerpo, JSON-LD y <head>; fuera, las tarjetas de otros artículos
  const body = visibleHtml(electrodomesticos).split('class="related-posts"')[0];
  const text = `${textOf(body)} ${JSON.stringify(
    jsonLdOf(electrodomesticos)
  )} ${electrodomesticos.match(/<head>[\s\S]*?<\/head>/)[0]}`;

  // Los únicos importes son los que comprueba el test de las cifras
  assert.deepEqual(
    [...text.matchAll(/(\d+(?:[.,]\d+)?)\s?€/g)]
      .map(([, amount]) => amount)
      .filter(
        amount =>
          !['0,24', '0,16', '0,48', '0,32', '0,08', '0,13', '0,15', '0,18'].includes(amount)
      ),
    []
  );
  assert.doesNotMatch(
    text,
    /ahorro estimado|ahorros? (?:reales|específicos)|cientos de euros|€ anuales|70-80\s?%|35\s?% mensual/i
  );
  assert.doesNotMatch(
    text,
    /\b0?[0-7]:00\s?h?\s?(?:-|y las|a)\s?0?[1-8]:00|a las 0?[1-7]:00|(?:lavadora|lavavajillas|secadora) 0?[1-7]:00/i
  );
});
