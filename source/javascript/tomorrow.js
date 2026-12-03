import './../styles/styles.css';
import { madridTomorrow, tomorrowSource } from './tomorrow-notice.js';
import data_tomorrow from '/public/data/tomorrow_price.json';
import data_tomorrow_omie from '/public/data/omie_data.json';
import { table_price_tomorrow, remove_tables_tomorrow } from './table.js';
import { is_week_end } from './utils.js';
import { omie_hourly_prices } from './omie.js';
import { initNavigation } from './navigation.js';
import { priceStatusText } from './price-status.js';

/*
Prices are published at 20:15,
at 20:30 I publish the next day's data,
this table will only be available until 00:00.
*/

// Mañana en Madrid, también para quien entra desde otra zona horaria.
const madrid_tomorrow = madridTomorrow();
const tomorrow = new Date(
  madrid_tomorrow.year,
  madrid_tomorrow.month - 1,
  madrid_tomorrow.day,
  12
);

const options = {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric'
};
const formattedDate = tomorrow.toLocaleDateString('es-ES', options);

// Actualizar todos los elementos que muestran la fecha
document.querySelectorAll('.tomorrow-date').forEach(element => {
  element.textContent = formattedDate;
});

// La fuente la decide el dato, no el reloj (misma regla que el plugin de build).
const data_source = tomorrowSource(
  data_tomorrow,
  data_tomorrow_omie,
  madrid_tomorrow
);

let filter_data_tomorrow =
  data_source === 'ESIOS'
    ? data_tomorrow
    : omie_hourly_prices(data_tomorrow_omie);

const data_source_element = document.getElementById('table-next-day-data');

filter_data_tomorrow = filter_data_tomorrow.sort(
  ({ price: a }, { price: b }) => a - b
);

const container_table_tomorrow = document.querySelector('.table-next-day');
// Create a map for price-based color assignment
const priceColorMap = new Map();
filter_data_tomorrow.forEach((item, index) => {
  let priceColor;
  if (index < 8) {
    priceColor = 'price-green'; // 8 cheapest - green
  } else if (index < 16) {
    priceColor = 'price-yellow'; // 8 middle - yellow
  } else {
    priceColor = 'price-red'; // 8 most expensive - red
  }
  priceColorMap.set(Number(item.hour), priceColor);
});

filter_data_tomorrow = filter_data_tomorrow.map(({ price, hour, ...rest }) => {
  return {
    price: price.toFixed(3),
    hour,
    priceColor: priceColorMap.get(Number(hour)),
    ...rest
  };
});

for (let element of filter_data_tomorrow) {
  if (element.hour >= 0 && element.hour < 8 && !is_week_end(tomorrow)) {
    element.tramo = 'valle';
  } else if (
    (element.hour >= 8 && element.hour < 10 && !is_week_end(tomorrow)) ||
    (element.hour >= 14 && element.hour < 18 && !is_week_end(tomorrow)) ||
    (element.hour >= 22 && element.hour < 24 && !is_week_end(tomorrow))
  ) {
    element.tramo = 'llano';
  } else {
    element.tramo = 'punta';
  }

  if (is_week_end(tomorrow)) {
    element.tramo = 'valle';
  }
}

// El build deja la tabla ya pintada en el HTML (plugin daily-data); se vacía
// antes de hidratar para no duplicar filas.
remove_tables_tomorrow();
order_table_tomorrow_by_price();
document.querySelector('.price-status').textContent =
  priceStatusText(data_source);
if (data_source) {
  container_table_tomorrow.style.display = 'grid';
  data_source_element.textContent = `Los datos de los precios son de la subasta de: ${data_source}`;
  data_source_element.style.display = 'block';
} else {
  const get_warning_id = document.getElementById('warning-tomorrow-data');
  get_warning_id.textContent = `Todavía no hay datos disponibles para el precio de la luz mañana: ${tomorrow.toLocaleDateString(
    'es-ES',
    options
  )}`;
  container_table_tomorrow.style.display = 'none';
}

function order_table_tomorrow_by_price() {
  filter_data_tomorrow = filter_data_tomorrow.sort(
    ({ price: a }, { price: b }) => a - b
  );

  table_price_tomorrow(
    filter_data_tomorrow.slice(0, 12),
    '.table-next-day-grid-left'
  );
  table_price_tomorrow(
    filter_data_tomorrow.slice(12, 24),
    '.table-next-day-grid-right'
  );
}

function order_table_tomorrow_by_hour() {
  filter_data_tomorrow = filter_data_tomorrow.sort(
    ({ hour: a }, { hour: b }) => a - b
  );
  table_price_tomorrow(
    filter_data_tomorrow.slice(0, 12),
    '.table-next-day-grid-left'
  );
  table_price_tomorrow(
    filter_data_tomorrow.slice(12, 24),
    '.table-next-day-grid-right'
  );
}

// Usar debounce para mejorar INP
function debounce(func, delay) {
  let timeoutId;
  return function (...args) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(this, args), delay);
  };
}

const debouncedOrderByPrice = debounce(() => {
  requestAnimationFrame(() => {
    remove_tables_tomorrow();
    order_table_tomorrow_by_price();
  });
}, 200);

const debouncedOrderByHour = debounce(() => {
  requestAnimationFrame(() => {
    remove_tables_tomorrow();
    order_table_tomorrow_by_hour();
  });
}, 200);

document
  .getElementById('order-price-next')
  .addEventListener('click', debouncedOrderByPrice, { passive: true });
document
  .getElementById('order-hour-next')
  .addEventListener('click', debouncedOrderByHour, { passive: true });

const text_whatsApp = `whatsapp://send?text=Aquí puedes consultar el precio de la luz de mañana ${tomorrow.toLocaleDateString(
  'es-ES',
  options
)} https://www.apaga-luz.com/precio-luz-manana/?utm_source=whatsapp_mnn`;
const button_whatsApp = document.getElementById('btn-whatsapp-manana');
button_whatsApp.href = text_whatsApp;

// Inicializar navegación usando el módulo centralizado
document.addEventListener(
  'DOMContentLoaded',
  function () {
    initNavigation();
  },
  { once: true }
);
