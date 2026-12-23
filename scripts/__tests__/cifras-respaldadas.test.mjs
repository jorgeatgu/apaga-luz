import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cifrasRespaldadas,
  franjasCentrales,
  horaMasBarata,
  horaMasCara
} from '../cifras-respaldadas.mjs';

// Fixture de dos semanas, del lunes 2 al domingo 15 de noviembre de 2026, con
// pocas horas por día (el método es la media simple de las horas de cada día).
// Resultado calculado a mano:
//   media diaria: lunes 140 y 140; martes a viernes 100 (semana 1) y 120
//   (semana 2); sábado 60 y 80; domingo 55 y 55.
//   media por día: lunes 140; martes a viernes 110; sábado 70; domingo 55.
//   media de lunes a viernes (los 10 días): (2·140 + 4·100 + 4·120) / 10 = 116.
//   diferencia: lunes 140/116 − 1 = +20,69 % → +21; martes a viernes
//   110/116 − 1 = −5,17 % → −5; sábado 70/116 − 1 = −39,66 % → −40;
//   domingo 55/116 − 1 = −52,59 % → −53.
const day = (dia, ...precios) =>
  precios.map((precio, i) => ({
    dia,
    hora: `${String(i).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`,
    precio
  }));

const rows = [
  // Fuera del periodo, por los dos lados: no cuentan.
  ...day('01/11/2026', 999, 999),
  ...day('16/11/2026', 999),
  // Semana 1
  ...day('02/11/2026', 130, 150), // lunes, 140
  ...day('03/11/2026', 90, 110), // martes, 100
  ...day('04/11/2026', 100, 100, 100), // miércoles, 100
  ...day('05/11/2026', 80, 120), // jueves, 100
  ...day('06/11/2026', 100), // viernes, 100
  ...day('07/11/2026', 50, 70), // sábado, 60
  ...day('08/11/2026', 55, 55), // domingo, 55
  // Semana 2
  ...day('09/11/2026', 140, 140), // lunes, 140
  ...day('10/11/2026', 110, 130), // martes, 120
  ...day('11/11/2026', 120, 120), // miércoles, 120
  ...day('12/11/2026', 100, 140), // jueves, 120
  ...day('13/11/2026', 120, 120, 120), // viernes, 120
  ...day('14/11/2026', 80), // sábado, 80
  ...day('15/11/2026', 50, 60) // domingo, 55
];

const periodo = { desde: '2026-11-02', hasta: '2026-11-15' };

test('calcula la media de cada día de la semana y su diferencia frente a la media de lunes a viernes', () => {
  const result = cifrasRespaldadas(rows, periodo);

  assert.equal(result.desde, '2026-11-02');
  assert.equal(result.hasta, '2026-11-15');
  assert.equal(result.diasConDatos, 14);
  assert.deepEqual(result.diasSinDatos, []);
  assert.equal(result.mediaLaborable, 116);
  assert.deepEqual(
    result.porDia.map(({ dia, dias, media, diferencia }) => ({
      dia,
      dias,
      media,
      diferencia
    })),
    [
      { dia: 'lunes', dias: 2, media: 140, diferencia: 21 },
      { dia: 'martes', dias: 2, media: 110, diferencia: -5 },
      { dia: 'miércoles', dias: 2, media: 110, diferencia: -5 },
      { dia: 'jueves', dias: 2, media: 110, diferencia: -5 },
      { dia: 'viernes', dias: 2, media: 110, diferencia: -5 },
      { dia: 'sábado', dias: 2, media: 70, diferencia: -40 },
      { dia: 'domingo', dias: 2, media: 55, diferencia: -53 }
    ]
  );
});

test('una hora repetida no cuenta dos veces y un día sin datos se señala', () => {
  const result = cifrasRespaldadas(
    [
      ...day('02/11/2026', 130, 150),
      ...day('02/11/2026', 130), // 00-01 repetida
      ...day('03/11/2026', 100)
      // falta el miércoles 4
    ],
    { desde: '2026-11-02', hasta: '2026-11-04' }
  );

  assert.equal(result.diasConDatos, 2);
  assert.deepEqual(result.diasSinDatos, ['2026-11-04']);
  assert.equal(result.porDia[0].media, 140);
  assert.equal(result.mediaLaborable, 120);
});

// Precio de cada hora del día: `base` en todas y los valores de `cambios`
const dayByHour = (dia, base, cambios) =>
  Array.from({ length: 24 }, (_, i) => ({
    dia,
    hora: `${String(i).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`,
    precio: cambios[i] ?? base
  }));

test('cuenta por temporada en qué franja cae la hora más barata de cada día', () => {
  const result = horaMasBarata(
    [
      ...dayByHour('31/03/2026', 100, { 3: 10 }), // nov-mar, 00-08
      ...dayByHour('01/04/2026', 100, { 14: 10 }), // abr-oct, 10-18
      ...dayByHour('02/04/2026', 100, { 7: 10, 17: 10 }), // empate: la primera
      ...dayByHour('03/04/2026', 100, { 18: 10 }), // las 18-19 ya no cuentan
      ...dayByHour('31/10/2026', 100, { 10: 10 }), // abr-oct, 10-18
      ...dayByHour('31/10/2026', 100, { 2: 5 }), // día repetido: no cuenta
      ...dayByHour('01/11/2026', 100, { 8: 10 }), // nov-mar, otra
      ...dayByHour('02/11/2026', 100, { 12: 10 }) // fuera del periodo
    ],
    { desde: '2026-03-31', hasta: '2026-11-01' }
  );

  assert.deepEqual(result, {
    'abril-octubre': { dias: 4, madrugada: 1, centrales: 2, otras: 1 },
    'noviembre-marzo': { dias: 2, madrugada: 1, centrales: 0, otras: 1 }
  });
});

test('cuenta por temporada la hora más cara y la diferencia media con la más barata', () => {
  const result = horaMasCara(
    [
      ...dayByHour('01/04/2026', 100, { 3: 50, 18: 250 }), // tarde, 200
      ...dayByHour('02/04/2026', 100, { 22: 200 }), // tarde, 100
      ...dayByHour('03/04/2026', 100, { 23: 200, 5: 40 }), // las 23-24 no, 160
      ...dayByHour('01/11/2026', 100, { 8: 150, 20: 150 }), // empate: la primera, 50
      ...dayByHour('02/11/2026', 100, { 20: 900 }) // fuera del periodo
    ],
    { desde: '2026-04-01', hasta: '2026-11-01' }
  );

  assert.equal(result['abril-octubre'].dias, 3);
  assert.equal(result['abril-octubre'].tarde, 2);
  // (200 + 100 + 160) / 3
  assert.ok(Math.abs(result['abril-octubre'].diferencia - 460 / 3) < 1e-9);
  assert.deepEqual(result['noviembre-marzo'], {
    dias: 1,
    tarde: 0,
    diferencia: 50
  });
});

test('la media de las horas centrales cuenta solo los días de lunes a viernes', () => {
  const result = franjasCentrales(
    [
      ...dayByHour('01/04/2026', 100, { 10: 200, 14: 20 }), // mié: 125 y 80
      ...dayByHour('02/04/2026', 100, { 13: 300, 18: 900 }), // jue: 150 y 100
      ...dayByHour('04/04/2026', 1, {}), // sábado: no cuenta
      ...dayByHour('02/11/2026', 50, {}) // lun
    ],
    { desde: '2026-04-01', hasta: '2026-11-02' }
  );

  assert.deepEqual(result, {
    'abril-octubre': { '10-14': 137.5, '14-18': 90 },
    'noviembre-marzo': { '10-14': 50, '14-18': 50 }
  });
});
