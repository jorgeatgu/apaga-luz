// Cifras respaldadas de /precio-luz-manana/ (Sprint 08, fase 4): precio medio
// por día de la semana y su diferencia frente a la media de lunes a viernes,
// sobre public/data/all_prices.json (PVPC de Península, en €/MWh).
//
// Método: media simple de las horas de cada día; media de esas medias diarias
// por día de la semana; diferencia frente a la media de las medias diarias de
// lunes a viernes. Las horas repetidas (mismo día y hora) cuentan una vez.
//
// También cuenta, por temporada, en qué franja cae la hora más barata de cada
// día (Sprint 08, fase 6). Si hay empate, la primera.
//
// Se lanza a mano, una vez al año, y sus cifras se copian como texto fijo en
// precio-luz-manana/index.html y en CIFRAS_RESPALDADAS de
// scripts/__tests__/content-coherence.test.mjs:
//
//   node scripts/cifras-respaldadas.mjs [desde] [hasta]   (AAAA-MM-DD)

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const PERIODO = { desde: '2025-12-01', hasta: '2026-11-30' };

const DIAS = [
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
  'domingo'
];

const LABORABLES = DIAS.slice(0, 5);

const mean = values => values.reduce((a, b) => a + b, 0) / values.length;

// "DD/MM/AAAA" → "AAAA-MM-DD"
const isoDate = dia => dia.split('/').reverse().join('-');

// 0 = lunes … 6 = domingo, sin depender de la zona horaria
function weekday(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

function* datesBetween(desde, hasta) {
  const [y, m, d] = desde.split('-').map(Number);
  for (let t = Date.UTC(y, m - 1, d); ; t += 86_400_000) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (iso > hasta) return;
    yield iso;
  }
}

// Precio de cada hora por día del periodo, sin repetir horas
function pricesByDay(rows, { desde, hasta }) {
  const hours = new Map();
  for (const { dia, hora, precio } of rows) {
    const iso = isoDate(dia);
    if (iso < desde || iso > hasta) continue;
    if (!hours.has(iso)) hours.set(iso, new Map());
    if (!hours.get(iso).has(hora)) hours.get(iso).set(hora, precio);
  }
  return hours;
}

// Días de cada temporada cuya hora más barata empieza de 00 a 07 (madrugada),
// de 10 a 17 (centrales) o a otra hora
export function horaMasBarata(rows, periodo = PERIODO) {
  const empty = () => ({ dias: 0, madrugada: 0, centrales: 0, otras: 0 });
  const seasons = { 'abril-octubre': empty(), 'noviembre-marzo': empty() };

  for (const [iso, prices] of pricesByDay(rows, periodo)) {
    const byHour = [...prices].sort(([a], [b]) => a.localeCompare(b));
    const min = Math.min(...prices.values());
    const start = Number.parseInt(
      byHour.find(([, precio]) => precio === min)[0],
      10
    );
    const month = Number(iso.slice(5, 7));
    const season =
      seasons[month >= 4 && month <= 10 ? 'abril-octubre' : 'noviembre-marzo'];

    season.dias += 1;
    if (start < 8) season.madrugada += 1;
    else if (start >= 10 && start < 18) season.centrales += 1;
    else season.otras += 1;
  }
  return seasons;
}

export function cifrasRespaldadas(rows, { desde, hasta } = PERIODO) {
  const hours = pricesByDay(rows, { desde, hasta });

  const dailyMeans = DIAS.map(() => []);
  const diasSinDatos = [];
  for (const iso of datesBetween(desde, hasta)) {
    if (!hours.has(iso)) {
      diasSinDatos.push(iso);
      continue;
    }
    dailyMeans[weekday(iso)].push(mean([...hours.get(iso).values()]));
  }

  const mediaLaborable = mean(
    LABORABLES.flatMap((_, i) => dailyMeans[i])
  );

  return {
    desde,
    hasta,
    diasConDatos: hours.size,
    diasSinDatos,
    mediaLaborable,
    porDia: DIAS.map((dia, i) => {
      const media = dailyMeans[i].length ? mean(dailyMeans[i]) : null;
      const exacta = media === null ? null : (media / mediaLaborable - 1) * 100;
      return {
        dia,
        dias: dailyMeans[i].length,
        media,
        diferenciaExacta: exacta,
        // Redondeo al entero; Math.round(-x) daría -0 o redondearía hacia arriba
        // los negativos en ,5: se redondea el valor absoluto.
        diferencia:
          exacta === null
            ? null
            : Math.sign(exacta) * Math.round(Math.abs(exacta)) || 0
      };
    })
  };
}

const fmt = (n, digits) =>
  n.toLocaleString('es-ES', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });

const signed = (n, digits) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n), digits)}`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [desde = PERIODO.desde, hasta = PERIODO.hasta] = process.argv.slice(2);
  const rows = JSON.parse(
    readFileSync(new URL('../public/data/all_prices.json', import.meta.url), 'utf8')
  );
  const result = cifrasRespaldadas(rows, { desde, hasta });

  console.log(`Periodo: ${result.desde} a ${result.hasta}`);
  console.log(
    `Días con datos: ${result.diasConDatos}` +
      (result.diasSinDatos.length
        ? ` (sin datos: ${result.diasSinDatos.join(', ')})`
        : '')
  );
  console.log(
    `Media de lunes a viernes: ${fmt(result.mediaLaborable / 1000, 4)} €/kWh`
  );
  console.log('');
  for (const { dia, dias, media, diferenciaExacta, diferencia } of result.porDia) {
    console.log(
      `${dia.padEnd(10)} ${String(dias).padStart(3)} días  ` +
        `media ${fmt(media / 1000, 4)} €/kWh  ` +
        `${signed(diferenciaExacta, 1).padStart(6)} %  → ${signed(diferencia, 0)} %`
    );
  }

  console.log('\nHora más barata del día, por temporada:');
  for (const [season, n] of Object.entries(
    horaMasBarata(rows, { desde, hasta })
  )) {
    console.log(
      `${season.padEnd(16)} ${n.dias} días: ${n.madrugada} de 00 a 08 h, ` +
        `${n.centrales} de 10 a 18 h, ${n.otras} a otras horas`
    );
  }
}
