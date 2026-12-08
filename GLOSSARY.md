# Glosario

Términos del dominio de apaga-luz que nombran piezas del código. Si un módulo se llama como uno de
estos términos, usa el término exacto.

## Rendimiento y terceros

**Medición de campo**: el módulo que mide los Core Web Vitals de los usuarios reales (CLS, LCP,
INP, FCP, TTFB) con la librería `web-vitals` y los envía a GA4, con la atribución del INP
(`inp_phase`, `load_state`, `top_script`…). Recibe la función de envío como dependencia. Es la
única medición del sitio: no hay otros observadores de Event Timing ni de tareas largas.
_Evitar_: RUM casero, monitor, optimizador.

**Módulo de terceros**: el único sitio que carga scripts de terceros (gtag de GA4 y AdSense) en
todas las páginas. Lo inyecta un plugin de Vite, que también pone la etiqueta de AdSense; los HTML
no llevan copias propias.
_Evitar_: cargador de GA4, snippet.

**Política de carga de terceros**: la regla que decide cuándo entra cada tercero (hoy, gtag al
primer gesto o a los 5 s, y AdSense con `defer`). Vive en el módulo de terceros (gtag) y en el
plugin que lo inyecta (la etiqueta de AdSense), y se cambia con datos de campo, no por intuición.

## Contenido

**Cifra respaldada**: un número publicado en el texto que sale de los datos del propio sitio, con el
periodo indicado, o de una fuente enlazada. Las cifras que no lo son no se publican.
_Evitar_: dato orientativo, estimación, «hasta un X %».

**Contenido de consulta**: lo que necesita quien entra a ver el precio de ahora, del día o de
mañana: el precio, las horas baratas y caras y cuándo se publica.
_Evitar_: texto útil, dato.

**Contenido de apoyo**: el texto que da contexto (qué es el PVPC, cómo se forma el precio,
consejos) y ayuda a posicionar.
_Evitar_: texto SEO, relleno.

**Guardarraíl**: la comprobación semanal que compara los clics de una página con los esperados y,
si quedan por debajo del umbral dos semanas seguidas, manda revisar y revertir el último cambio de
esa página.
_Evitar_: alerta, ventana de medición.
