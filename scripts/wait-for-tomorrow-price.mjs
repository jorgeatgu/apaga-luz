// Espera a que ESIOS publique el PVPC de mañana antes de que Flat lo descargue.
// Lo usa .github/workflows/flat-tomorrow.yml. Con una sola consulta a las 20:20,
// si ESIOS iba con retraso la web se quedaba sin el dato hasta medianoche y el
// workflow terminaba en verde. A las 21:30 (Madrid), antes de la hora a la que
// más se consulta, avisa con una incidencia de GitHub, que llega por correo. Si
// no hay precios a las 23:45, sale con error.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';

const ESIOS_URL = 'https://api.esios.ree.es/archives/70/download_json';
const RETRY_MS = 2 * 60 * 1000;
const FETCH_TIMEOUT_MS = 30 * 1000;
const ALERT_AT = '21:30';
const DEADLINE = '23:45';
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

export async function waitForTomorrowPrice({
  fetchPrices,
  now,
  sleep,
  log,
  onLate = async () => {},
  onLateArrival = async () => {}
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
      if (isPublished(await fetchPrices(), tomorrow)) {
        logNow(`PVPC del ${tomorrow} publicado`);
        if (alerted) await notify(onLateArrival);
        return true;
      }
      logNow(`ESIOS aún no tiene el ${tomorrow}`);
    } catch (error) {
      logNow(`Fallo al consultar ESIOS: ${error.message}`);
    }
    if (isPast(DEADLINE)) return false;
    // Si el aviso falla, se vuelve a intentar en la siguiente vuelta
    if (!alerted && isPast(ALERT_AT)) alerted = await notify(onLate);
    await sleep(RETRY_MS);
  }
}

async function fetchEsios() {
  const response = await fetch(ESIOS_URL, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const gh = async (...args) => {
  const { stdout } = await promisify(execFile)('gh', args);
  return stdout.trim();
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  let issue;
  const found = await waitForTomorrowPrice({
    fetchPrices: fetchEsios,
    now: () => new Date(),
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
    log: console.log,
    onLate: async day => {
      issue = await gh(
        'issue',
        'create',
        '--title',
        `ESIOS no ha publicado el PVPC del ${day} a las ${ALERT_AT}`,
        '--body',
        `@${OWNER} /precio-luz-manana/ sigue sin los precios definitivos del ${day}. ` +
          'Si OMIE ya publicó los suyos, la página muestra los provisionales.\n\n' +
          `Se consulta ESIOS cada 2 minutos hasta las ${DEADLINE}. Esta incidencia ` +
          'se cierra sola cuando lleguen los precios.'
      );
    },
    onLateArrival: day =>
      gh(
        'issue',
        'close',
        issue,
        '--comment',
        `ESIOS ya tiene el PVPC del ${day}. La web se actualiza en unos minutos.`
      )
  });
  if (!found) {
    console.log(
      `::error::ESIOS no ha publicado el PVPC de mañana antes de las ${DEADLINE}`
    );
    process.exit(1);
  }
}
