import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  madridTomorrow,
  resolveTomorrowSource,
  tomorrowSource
} from '../../source/javascript/tomorrow-notice.js';

const tomorrow = { year: 2026, month: 9, day: 20, weekday: 0 };

function loader(files) {
  return async url => files[url] ?? null;
}

test('ESIOS gana cuando tomorrow_price.json ya trae el día de mañana', async () => {
  const source = await resolveTomorrowSource(
    tomorrow,
    loader({
      '/data/tomorrow_price.json': [{ day: '20/09/2026', hour: '00-01' }],
      '/data/omie_data.json': [{ year: '2026', month: '09', day: '20' }]
    })
  );
  assert.equal(source, 'ESIOS');
});

test('OMIE cuando ESIOS aún tiene el día de hoy', async () => {
  const source = await resolveTomorrowSource(
    tomorrow,
    loader({
      '/data/tomorrow_price.json': [{ day: '19/09/2026', hour: '00-01' }],
      '/data/omie_data.json': [{ year: '2026', month: '09', day: '20' }]
    })
  );
  assert.equal(source, 'OMIE');
});

test('nada cuando ningún fichero contiene mañana', async () => {
  const source = await resolveTomorrowSource(
    tomorrow,
    loader({
      '/data/tomorrow_price.json': [{ day: '19/09/2026' }],
      '/data/omie_data.json': [{ year: '2026', month: '09', day: '19' }]
    })
  );
  assert.equal(source, null);
});

test('nada con ficheros ausentes, vacíos o mal formados', async () => {
  assert.equal(await resolveTomorrowSource(tomorrow, loader({})), null);
  assert.equal(
    await resolveTomorrowSource(
      tomorrow,
      loader({ '/data/tomorrow_price.json': [], '/data/omie_data.json': {} })
    ),
    null
  );
  assert.equal(
    await resolveTomorrowSource(
      tomorrow,
      loader({ '/data/tomorrow_price.json': [{ day: 20 }] })
    ),
    null
  );
});

test('la fuente de la tabla la decide el dato: ESIOS, si no OMIE, si no nada', () => {
  const esios = [{ day: '20/09/2026' }];
  const esiosDeHoy = [{ day: '19/09/2026' }];
  const omie = [{ year: '2026', month: '09', day: '20' }];
  assert.equal(tomorrowSource(esios, omie, tomorrow), 'ESIOS');
  assert.equal(tomorrowSource(esiosDeHoy, omie, tomorrow), 'OMIE');
  assert.equal(tomorrowSource(esiosDeHoy, [], tomorrow), null);
});

test('mañana es el de Madrid, no el del visitante', () => {
  // 23:30 del día 2 en Canarias, 00:30 del día 3 en Madrid.
  const { year, month, day } = madridTomorrow(new Date('2026-12-02T23:30:00Z'));
  assert.deepEqual([year, month, day], [2026, 12, 4]);
});
