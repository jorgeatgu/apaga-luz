// Espera a que ESIOS publique el PVPC de mañana antes de que Flat lo descargue.
// Lo usa .github/workflows/flat-tomorrow.yml. Con una sola consulta a las 20:20,
// si ESIOS iba con retraso la web se quedaba sin el dato hasta medianoche y el
// workflow terminaba en verde. Si no llega a las 23:45 (Madrid), sale con error.
import { pathToFileURL } from 'node:url';

const ESIOS_URL = 'https://api.esios.ree.es/archives/70/download_json';
const RETRY_MS = 2 * 60 * 1000;
const FETCH_TIMEOUT_MS = 30 * 1000;
const DEADLINE = '23:45';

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

export async function waitForTomorrowPrice({ fetchPrices, now, sleep, log }) {
  const today = madridDate.format(now());
  const tomorrow = tomorrowInMadrid(now());
  const isLate = () =>
    madridDate.format(now()) !== today || madridTime.format(now()) >= DEADLINE;

  while (true) {
    try {
      if (isPublished(await fetchPrices(), tomorrow)) {
        log(`${madridTime.format(now())} PVPC del ${tomorrow} publicado`);
        return true;
      }
      log(`${madridTime.format(now())} ESIOS aún no tiene el ${tomorrow}`);
    } catch (error) {
      log(
        `${madridTime.format(now())} Fallo al consultar ESIOS: ${error.message}`
      );
    }
    if (isLate()) return false;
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

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const found = await waitForTomorrowPrice({
    fetchPrices: fetchEsios,
    now: () => new Date(),
    sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
    log: console.log
  });
  if (!found) {
    console.log(
      `::error::ESIOS no ha publicado el PVPC de mañana antes de las ${DEADLINE}`
    );
    process.exit(1);
  }
}
