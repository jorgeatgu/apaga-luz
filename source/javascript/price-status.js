// Estado de los precios de /precio-luz-manana/: dice de qué fuente es la tabla
// que se ve y si es definitiva. Sin hora: la del visitante no es la del dato.
// Mismos textos que los estados A, B y C de precio-luz-manana/index.html.
export function priceStatusText(source) {
  if (source === 'ESIOS') return 'Precios definitivos de ESIOS';
  if (source === 'OMIE') return 'Precios provisionales de OMIE';
  return 'Precios todavía sin publicar';
}
