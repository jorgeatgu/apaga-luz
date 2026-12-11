import { test } from 'node:test';
import assert from 'node:assert/strict';

import { startFieldMetrics } from '../../source/javascript/field-metrics.js';

const PROD = {
  hostname: 'www.apaga-luz.com',
  search: '',
  pathname: '/precio-luz-manana/'
};

// `onX` falsos: guardan el callback para dispararlo a mano con métricas de ejemplo.
function fakeLibrary() {
  const callbacks = {};
  const options = {};
  const library = {};
  for (const name of ['CLS', 'LCP', 'INP', 'FCP', 'TTFB']) {
    library[`on${name}`] = (callback, opts) => {
      callbacks[name] = callback;
      options[name] = opts;
    };
  }
  return { library, callbacks, options };
}

function spySend() {
  const sent = [];
  const send = (name, params) => sent.push({ name, params });
  return { sent, send };
}

test('CLS se envía ×1000 con el formato de evento de siempre', () => {
  const { library, callbacks } = fakeLibrary();
  const { sent, send } = spySend();
  startFieldMetrics({ ...library, send, location: PROD });

  callbacks.CLS({ name: 'CLS', value: 0.0734, rating: 'good', delta: 0.0034 });

  assert.deepEqual(sent, [
    {
      name: 'CLS',
      params: {
        value: 73,
        metric_rating: 'good',
        metric_delta: 0.0034,
        non_interaction: true,
        page_path: '/precio-luz-manana/'
      }
    }
  ]);
});

const INP = {
  name: 'INP',
  value: 312,
  rating: 'poor',
  delta: 312,
  attribution: {
    interactionTarget: 'button.menu-toggle',
    inputDelay: 201.6,
    processingDuration: 8.2,
    presentationDelay: 102.2,
    loadState: 'dom-content-loaded',
    longestScript: {
      entry: {
        sourceURL: 'https://www.googletagmanager.com/gtag/js?id=G-E9V8ZPM3P0',
        invoker: 'https://www.googletagmanager.com/gtag/js?id=G-E9V8ZPM3P0',
        invokerType: 'classic-script'
      },
      subpart: 'input-delay',
      intersectingDuration: 190
    }
  }
};

test('INP lleva los siete parámetros de atribución con sus nombres actuales', () => {
  const { library, callbacks } = fakeLibrary();
  const { sent, send } = spySend();
  startFieldMetrics({ ...library, send, location: PROD });

  callbacks.INP(INP);

  assert.deepEqual(sent, [
    {
      name: 'INP',
      params: {
        value: 312,
        metric_rating: 'poor',
        metric_delta: 312,
        non_interaction: true,
        page_path: '/precio-luz-manana/',
        metric_target: 'button.menu-toggle',
        inp_phase: 'input_delay',
        input_delay: 202,
        processing_duration: 8,
        presentation_delay: 102,
        load_state: 'dom-content-loaded',
        top_script: 'https://www.googletagmanager.com/gtag/js?id=G-E9V8ZPM3P0'
      }
    }
  ]);
});

test('registra las cinco métricas y no muestrea: 100 de 100 envíos', () => {
  const { library, callbacks } = fakeLibrary();
  const { sent, send } = spySend();
  startFieldMetrics({ ...library, send, location: PROD });

  assert.deepEqual(Object.keys(callbacks).sort(), [
    'CLS',
    'FCP',
    'INP',
    'LCP',
    'TTFB'
  ]);
  for (let visit = 0; visit < 20; visit++) {
    callbacks.CLS({ name: 'CLS', value: 0.01, rating: 'good', delta: 0.01 });
    callbacks.LCP({ name: 'LCP', value: 1800, rating: 'good', delta: 1800 });
    callbacks.FCP({ name: 'FCP', value: 900, rating: 'good', delta: 900 });
    callbacks.TTFB({ name: 'TTFB', value: 200, rating: 'good', delta: 200 });
    callbacks.INP({ ...INP, rating: 'good', value: 40 });
  }
  assert.equal(sent.length, 100);
});

test('en localhost no se registra nada salvo con ?debug=true', () => {
  for (const hostname of ['localhost', '127.0.0.1']) {
    const { library, callbacks } = fakeLibrary();
    const { send } = spySend();
    const started = startFieldMetrics({
      ...library,
      send,
      location: { hostname, search: '', pathname: '/' }
    });
    assert.equal(started, false);
    assert.deepEqual(callbacks, {});
  }

  const { library, callbacks, options } = fakeLibrary();
  const { send } = spySend();
  const started = startFieldMetrics({
    ...library,
    send,
    location: { hostname: 'localhost', search: '?debug=true', pathname: '/' }
  });
  assert.equal(started, true);
  assert.equal(Object.keys(callbacks).length, 5);
  // En debug se ve cada interacción, no solo la del final de la visita.
  assert.deepEqual(options.INP, { reportAllChanges: true });
});

test('INP sin script largo: top_script es none y la fase dominante sale de los tiempos', () => {
  const { library, callbacks } = fakeLibrary();
  const { sent, send } = spySend();
  startFieldMetrics({ ...library, send, location: PROD });

  callbacks.INP({
    ...INP,
    value: 40,
    attribution: {
      interactionTarget: '#tramos',
      inputDelay: 2,
      processingDuration: 5,
      presentationDelay: 26,
      loadState: 'complete',
      longAnimationFrameEntries: []
    }
  });

  assert.equal(sent[0].params.inp_phase, 'presentation');
  assert.equal(sent[0].params.top_script, 'none');
});

test('atribución incompleta: mismos valores por defecto que la medición anterior', () => {
  const { library, callbacks } = fakeLibrary();
  const { sent, send } = spySend();
  startFieldMetrics({ ...library, send, location: PROD });

  callbacks.INP({
    ...INP,
    // 10,4 frente a 10,2: sin redondear gana input_delay; redondeados empatan (10 y 10) y
    // gana la primera fase, como antes.
    attribution: { inputDelay: 10.2, processingDuration: 10.4 }
  });

  const {
    metric_target,
    inp_phase,
    input_delay,
    presentation_delay,
    load_state,
    top_script
  } = sent[0].params;
  assert.deepEqual(
    {
      metric_target,
      inp_phase,
      input_delay,
      presentation_delay,
      load_state,
      top_script
    },
    {
      metric_target: 'unknown',
      inp_phase: 'input_delay',
      input_delay: 10,
      presentation_delay: 0,
      load_state: 'unknown',
      top_script: 'none'
    }
  );
});

// Nodos falsos con lo que lee el selector de web-vitals: tipo, nombre, id, clases y padre.
function fakeNode(
  nodeName,
  { id = '', classes = [], parent = null, isConnected = true } = {}
) {
  return {
    nodeType: 1,
    nodeName,
    id,
    classList: classes,
    parentNode: parent,
    isConnected
  };
}
const DOCUMENT = { nodeType: 9, nodeName: '#document' };

test('INP sin objetivo: el selector sale del click del mismo frame, con el formato de web-vitals', () => {
  // En /precio-luz-manana/ Chromium deja vacío el `target` de pointerdown y pointerup (la página no
  // tiene manejadores de puntero) y web-vitals se queda sin objetivo; el click sí lo trae.
  const html = fakeNode('HTML', { parent: DOCUMENT });
  const body = fakeNode('BODY', { classes: ['container-table'], parent: html });
  const main = fakeNode('MAIN', { parent: body });
  const { library, callbacks } = fakeLibrary();
  const { sent, send } = spySend();
  startFieldMetrics({ ...library, send, location: PROD });

  callbacks.INP({
    ...INP,
    attribution: {
      ...INP.attribution,
      interactionTarget: '',
      processedEventEntries: [
        { name: 'pointerdown', target: null },
        { name: 'pointerup', target: null },
        { name: 'click', target: main }
      ]
    }
  });

  assert.equal(sent[0].params.metric_target, 'html>body.container-table>main');
});

test('INP sin objetivo y sin ninguna entrada con objetivo: unknown', () => {
  const { library, callbacks } = fakeLibrary();
  const { sent, send } = spySend();
  startFieldMetrics({ ...library, send, location: PROD });

  callbacks.INP({
    ...INP,
    attribution: {
      ...INP.attribution,
      interactionTarget: '',
      processedEventEntries: [{ name: 'pointerdown', target: null }]
    }
  });

  assert.equal(sent[0].params.metric_target, 'unknown');
});

test('INP sin objetivo cuyo nodo ya no está en el DOM: unknown, no un selector a medias', () => {
  // Al ordenar mañana se borran las filas; el selector se calcula al enviar, con la página oculta.
  const cell = fakeNode('SPAN', { isConnected: false });
  const { library, callbacks } = fakeLibrary();
  const { sent, send } = spySend();
  startFieldMetrics({ ...library, send, location: PROD });

  callbacks.INP({
    ...INP,
    attribution: {
      ...INP.attribution,
      interactionTarget: '',
      processedEventEntries: [{ name: 'click', target: cell }]
    }
  });

  assert.equal(sent[0].params.metric_target, 'unknown');
});

test('el selector de respaldo para en el primer #id y no pasa de 100 caracteres, como web-vitals', () => {
  const html = fakeNode('HTML', { parent: DOCUMENT });
  const section = fakeNode('SECTION', { id: 'tabla', parent: html });
  const button = fakeNode('BUTTON', {
    classes: ['btn-order'],
    parent: section
  });
  const longClasses = Array.from({ length: 12 }, (_, i) => `clase-larga-${i}`);
  const deep = fakeNode('DIV', {
    classes: ['b'],
    parent: fakeNode('DIV', { classes: longClasses, parent: html })
  });

  const sentFor = target => {
    const { library, callbacks } = fakeLibrary();
    const { sent, send } = spySend();
    startFieldMetrics({ ...library, send, location: PROD });
    callbacks.INP({
      ...INP,
      attribution: {
        ...INP.attribution,
        interactionTarget: '',
        processedEventEntries: [{ name: 'click', target }]
      }
    });
    return sent[0].params.metric_target;
  };

  assert.equal(sentFor(button), '#tabla>button.btn-order');
  // El padre con clases largas no cabe: se queda solo la parte que entra.
  assert.equal(sentFor(deep), 'div.b');
});
