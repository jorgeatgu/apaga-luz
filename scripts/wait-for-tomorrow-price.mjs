// Espera a que se publiquen los precios de mañana antes de que Flat los descargue:
//
//   node scripts/wait-for-tomorrow-price.mjs esios   (flat-tomorrow.yml, 20:20)
//   node scripts/wait-for-tomorrow-price.mjs omie    (omie.yml, 13:30)
//
// Con una sola consulta, si la fuente iba con retraso la web se quedaba sin el
// dato durante horas. Si a la hora de `alertAt` (Madrid) aún no está, avisa con
// una incidencia de GitHub, que llega por correo. Si no hay precios a la hora de
// `deadline`, sale con error.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const ESIOS_URL = 'https://api.esios.ree.es/archives/70/download_json';
const RETRY_MS = 2 * 60 * 1000;
const FETCH_TIMEOUT_MS = 30 * 1000;
const OWNER = 'jorgeatgu';

const madridDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid'
});
const madridTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Madrid',
  hour: '2-digit',
  minute: '2-digit'
});

// Fecha de mañana en Madrid con el formato de ESIOS: dd/mm/aaaa
export function tomorrowInMadrid(now) {
  const date = new Date(`${madridDate.format(now)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10).split('-').reverse().join('/');
}

// Un día tiene 23, 24 o 25 horas, según el cambio de hora
export function isPublished(data, day) {
  const hours = data?.PVPC ?? [];
  return hours.length >= 23 && hours.every(({ Dia }) => Dia === day);
}

const pad = n => String(n).padStart(2, '0');

// Fichero marginalpdbc: cabecera, filas «año;mes;día;periodo;precio;precio;» y
// un asterisco al final. Los periodos son cuartos de hora: 96, o 92 y 100 con el
// cambio de hora.
export function isOmiePublished(text, day) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const rows = lines.slice(1, -1).map(line => line.split(';'));
  return (
    lines.at(-1) === '*' &&
    rows.length >= 92 &&
    rows.every(([y, m, d]) => `${pad(d)}/${pad(m)}/${y}` === day)
  );
}

export function omieUrl(day) {
  const date = day.split('/').reverse().join('');
  return `https://www.omie.es/es/file-download?parents=marginalpdbc&filename=marginalpdbc_${date}.1`;
}

async function download(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

export const SOURCES = {
  esios: {
    name: 'ESIOS',
    fetchPrices: async () => (await download(ESIOS_URL)).json(),
    isPublished,
    alertAt: '21:30',
    deadline: '23:45',
    impact:
      'sigue sin los precios definitivos de mañana. Si OMIE ya publicó los suyos, la página muestra los provisionales'
  },
  omie: {
    name: 'OMIE',
    // Mientras el fichero no existe, OMIE responde 404
    fetchPrices: async day => (await download(omieUrl(day))).text(),
    isPublished: isOmiePublished,
    alertAt: '16:00',
    deadline: '19:00',
    impact:
      'no tiene ningún precio de mañana hasta que ESIOS publique a las 20:15'
  }
};

export async function waitForTomorrowPrice({
  source = SOURCES.esios,
  fetchPrices = source.fetchPrices,
  now,
  sleep,
  log,
  onLate = async () => {},
  onArrival = async () => {}
}) {
  const today = madridDate.format(now());
  const tomorrow = tomorrowInMadrid(now());
  const isPast = time =>
    madridDate.format(now()) !== today || madridTime.format(now()) >= time;
  const logNow = text => log(`${madridTime.format(now())} ${text}`);
  // Un aviso que falla no puede cortar la espera del dato
  const notify = async send => {
    try {
      await send(tomorrow);
      return true;
    } catch (error) {
      logNow(`Fallo al avisar: ${error.message}`);
      return false;
    }
  };
  let alerted = false;

  while (true) {
    try {
      if (source.isPublished(await fetchPrices(tomorrow), tomorrow)) {
        logNow(`${source.name} ya tiene el ${tomorrow}`);
        await notify(onArrival);
        return true;
      }
      logNow(`${source.name} aún no tiene el ${tomorrow}`);
    } catch (error) {
      logNow(`Fallo al consultar ${source.name}: ${error.message}`);
    }
    if (isPast(source.deadline)) return false;
    // Si el aviso falla, se vuelve a intentar en la siguiente vuelta
    if (!alerted && isPast(source.alertAt)) alerted = await notify(onLate);
    await sleep(RETRY_MS);
  }
}

const gh = async (...args) => {
  const { stdout } = await promisify(execFile)('gh', args);
  return stdout.trim();
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const source = SOURCES[process.argv[2]];
  if (!source) {
    console.log(`::error::Fuente desconocida: usa ${Object.keys(SOURCES)}`);
    process.exit(1);
  }
  const { name, alertAt, deadline, impact } = source;
  const title = day =>
    `${name} no ha publicado los precios del ${day} a las ${alertAt}`;
  // La incidencia se busca en GitHub y no en memoria: puede haberla abierto una
  // ejecución anterior que se rindió o se canceló.
  const findIssue = async day => {
    const issues = JSON.parse(
      await gh('issue', 'list', '--limit', '100', '--json', 'number,title')
    );
    return issues.find(issue => issue.title === title(day))?.number;
  };
  const found = await waitForTomorrowPrice({
    source,
    now: () => new Date(),
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
    log: console.log,
    onLate: async day => {
      if (await findIssue(day)) return;
      await gh(
        'issue',
        'create',
        '--title',
        title(day),
        '--body',
        `@${OWNER} /precio-luz-manana/ ${impact}.\n\n` +
          `Se consulta ${name} cada 2 minutos hasta las ${deadline}. Esta incidencia ` +
          'se cierra sola cuando lleguen los precios.'
      );
    },
    onArrival: async day => {
      const issue = await findIssue(day);
      if (!issue) return;
      await gh(
        'issue',
        'close',
        String(issue),
        '--comment',
        `${name} ya tiene los precios del ${day}. La web se actualiza en unos minutos.`
      );
    }
  });
  if (!found) {
    console.log(
      `::error::${name} no ha publicado los precios de mañana antes de las ${deadline}`
    );
    process.exit(1);
  }
}
