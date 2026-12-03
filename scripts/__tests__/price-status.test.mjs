import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyPlaceholders } from '../vite-plugin-daily-data.mjs';
import { priceStatusText } from '../../source/javascript/price-status.js';

const page = readFileSync(
  new URL('../../precio-luz-manana/index.html', import.meta.url),
  'utf8'
);

// Texto visible de la línea de estado de los precios tras el build.
function statusLine(estado) {
  const ctx = {
    hoy: { hayDatos: false },
    manana: {
      estado,
      hayDatos: estado !== 'A',
      fechaLarga: 'viernes 4 de diciembre'
    }
  };
  const html = applyPlaceholders(page, ctx, () => {});
  const [, block] = html.match(
    /<div class="updated-timestamp">([\s\S]*?)<\/div>/
  );
  return block
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

test('la página dice la fuente y el estado de los precios, sin hora', () => {
  assert.equal(
    statusLine('C'),
    'Precios definitivos de ESIOS para el viernes 4 de diciembre'
  );
  assert.equal(
    statusLine('B'),
    'Precios provisionales de OMIE para el viernes 4 de diciembre'
  );
  assert.equal(
    statusLine('A'),
    'Precios todavía sin publicar para el viernes 4 de diciembre'
  );
});

test('al hidratar, el estado sale de la fuente de la tabla que se muestra', () => {
  assert.equal(priceStatusText('ESIOS'), 'Precios definitivos de ESIOS');
  assert.equal(priceStatusText('OMIE'), 'Precios provisionales de OMIE');
  assert.equal(priceStatusText(null), 'Precios todavía sin publicar');
});

test('el HTML del build y la hidratación usan los mismos textos', () => {
  for (const [estado, source] of [
    ['A', null],
    ['B', 'OMIE'],
    ['C', 'ESIOS']
  ]) {
    assert.ok(
      statusLine(estado).startsWith(`${priceStatusText(source)} para el `)
    );
  }
});
