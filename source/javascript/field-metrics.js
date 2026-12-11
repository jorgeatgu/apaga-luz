// Atribución del INP (web-vitals/attribution v5) → parámetros del evento `INP` de GA4. En GA4
// están registrados como dimensiones de evento: metric_target, inp_phase, load_state y
// top_script; los tres tiempos van como métricas.
export function inpParams(attribution) {
  // Redondeados antes de elegir la fase dominante, como hacía la medición anterior.
  const phases = {
    input_delay: Math.round(attribution.inputDelay || 0),
    processing: Math.round(attribution.processingDuration || 0),
    presentation: Math.round(attribution.presentationDelay || 0)
  };
  const dominant = Object.keys(phases).reduce((best, phase) =>
    phases[phase] > phases[best] ? phase : best
  );
  const script = attribution.longestScript?.entry;
  const topScript =
    script && (script.sourceURL || script.invoker || script.invokerType);
  return {
    metric_target: interactionTarget(attribution).slice(0, 100),
    inp_phase: dominant,
    input_delay: phases.input_delay,
    processing_duration: phases.processing,
    presentation_delay: phases.presentation,
    load_state: attribution.loadState || 'unknown',
    top_script: topScript ? String(topScript).slice(0, 100) : 'none'
  };
}

// Si la página no tiene manejadores de puntero, Chromium deja vacío el `target` de los pointerdown
// y pointerup de Event Timing. web-vitals solo mira las entradas más largas de la interacción, así
// que se queda sin objetivo aunque el click o el touchstart del mismo frame lo traigan. Pasaba en
// /precio-luz-manana/ (docs/investigacion/inp-movil.md §2.3). El target se lee al enviar: si el
// nodo ya no está en el DOM, sigue saliendo 'unknown'.
function interactionTarget(attribution) {
  if (attribution.interactionTarget)
    return String(attribution.interactionTarget);
  const node = attribution.processedEventEntries?.find(
    entry => entry.target
  )?.target;
  return node ? getSelector(node) : 'unknown';
}

// Copia de getSelector de web-vitals (src/lib/getSelector.ts), para que el respaldo dé el mismo
// formato que `interactionTarget` y las filas de GA4 se junten.
const MAX_SELECTOR_LENGTH = 100;
function getSelector(node) {
  let selector = '';
  try {
    while (node?.nodeType !== 9) {
      const part = node.id
        ? '#' + node.id
        : [
            node.nodeName.toLowerCase(),
            ...Array.from(node.classList).sort()
          ].join('.');
      if (selector.length + part.length > MAX_SELECTOR_LENGTH - 1) {
        return selector || part;
      }
      selector = selector ? part + '>' + selector : part;
      if (node.id) break;
      node = node.parentNode;
    }
  } catch {
    // Igual que web-vitals: si algo falla, se devuelve lo que haya.
  }
  return selector || 'unknown';
}

export const isDebug = location =>
  new URLSearchParams(location.search).get('debug') === 'true';

// Medición de campo: registra las cinco métricas y entrega cada una a `send(nombre, parámetros)`.
// No importa la librería: recibe sus `onX`. En local solo arranca con `?debug=true`.
// Devuelve si ha arrancado.
export function startFieldMetrics({
  onCLS,
  onLCP,
  onINP,
  onFCP,
  onTTFB,
  send,
  location
}) {
  const local =
    location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const debug = isDebug(location);
  if (local && !debug) return false;

  const report = metric =>
    send(metric.name, {
      value: Math.round(
        metric.name === 'CLS' ? metric.value * 1000 : metric.value
      ),
      metric_rating: metric.rating,
      metric_delta: metric.delta,
      non_interaction: true,
      page_path: location.pathname,
      ...(metric.name === 'INP' ? inpParams(metric.attribution) : {})
    });
  // Todas las sesiones, sin muestreo: el p75 de GA4 tiene que poder compararse con CrUX.
  onCLS(report);
  onLCP(report);
  // En debug, cada interacción; si no, el INP de la visita al ocultar la página.
  onINP(report, { reportAllChanges: debug });
  onFCP(report);
  onTTFB(report);
  return true;
}
