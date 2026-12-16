import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPublished,
  tomorrowInMadrid,
  waitForTomorrowPrice
} from '../wait-for-tomorrow-price.mjs';

const MINUTE = 60_000;

// Fichero de ESIOS con las horas de un día (dd/mm/aaaa)
const esios = (day, hours = 24) => ({
  PVPC: Array.from({ length: hours }, () => ({ Dia: day }))
});

// Reloj falso: sleep adelanta la hora en vez de esperar
function fakeClock(start) {
  let time = new Date(start).getTime();
  return {
    now: () => new Date(time),
    sleep: async ms => {
      time += ms;
    }
  };
}

const silent = () => {};

test('mañana se calcula con la fecha de Madrid, no con la de UTC', () => {
  assert.equal(
    tomorrowInMadrid(new Date('2026-12-11T19:20:00Z')),
    '12/12/2026'
  );
  // 23:30 UTC ya es el día siguiente en Madrid
  assert.equal(
    tomorrowInMadrid(new Date('2026-12-11T23:30:00Z')),
    '13/12/2026'
  );
  assert.equal(
    tomorrowInMadrid(new Date('2026-12-31T19:20:00Z')),
    '01/01/2027'
  );
});

test('solo cuenta como publicado un día completo con la fecha esperada', () => {
  assert.equal(isPublished(esios('12/12/2026'), '12/12/2026'), true);
  assert.equal(isPublished(esios('11/12/2026'), '12/12/2026'), false);
  assert.equal(isPublished(esios('12/12/2026', 5), '12/12/2026'), false);
  assert.equal(isPublished({ message: 'No values' }, '12/12/2026'), false);
});

test('los días de cambio de hora tienen 23 o 25 horas', () => {
  assert.equal(isPublished(esios('28/03/2027', 23), '28/03/2027'), true);
  assert.equal(isPublished(esios('31/10/2027', 25), '31/10/2027'), true);
});

test('termina a la primera si los precios ya están', async () => {
  let calls = 0;
  const found = await waitForTomorrowPrice({
    ...fakeClock('2026-12-11T19:20:00Z'),
    fetchPrices: async () => {
      calls += 1;
      return esios('12/12/2026');
    },
    log: silent
  });

  assert.equal(found, true);
  assert.equal(calls, 1);
});

test('reintenta cuando ESIOS aún da los de hoy o falla, y acaba al publicarse', async () => {
  const answers = [
    async () => esios('11/12/2026'),
    async () => {
      throw new Error('ESIOS 503');
    },
    async () => esios('12/12/2026')
  ];
  const clock = fakeClock('2026-12-11T19:20:00Z');
  const found = await waitForTomorrowPrice({
    ...clock,
    fetchPrices: () => answers.shift()(),
    log: silent
  });

  assert.equal(found, true);
  assert.equal(answers.length, 0);
  assert.equal(clock.now().toISOString(), '2026-12-11T19:24:00.000Z');
});

test('se rinde a las 23:45 de Madrid, en invierno y en verano', async () => {
  for (const [start, deadline] of [
    ['2026-12-11T19:20:00Z', '2026-12-11T22:45:00Z'],
    ['2026-07-10T18:20:00Z', '2026-07-10T21:45:00Z']
  ]) {
    const clock = fakeClock(start);
    const found = await waitForTomorrowPrice({
      ...clock,
      fetchPrices: async () => ({ PVPC: [] }),
      log: silent
    });
    const late = clock.now() - new Date(deadline);

    assert.equal(found, false);
    assert.ok(late >= 0 && late < 2 * MINUTE, `terminó ${late} ms después`);
  }
});
