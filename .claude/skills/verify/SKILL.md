---
name: verify
description: Construye la web de apaga-luz, abre en un navegador las páginas que toca el cambio, en móvil y escritorio, y falla si algo se rompe. Úsalo antes de cada commit que cambie HTML, CSS, JavaScript o el build.
---

Los tests no abren la web. Esto sí: hace el build de producción, lo sirve y lo mira.

```bash
node .claude/skills/verify/verify.mjs /graficas/ /horas-baratas-luz/
```

1. Pasa las rutas que toca el cambio, con `/` al principio y al final. La portada va siempre.
   Si cambias algo común (navegación, pie, estilos base, `vite.config.js`, un plugin), añade
   `/precio-luz-manana/`, `/graficas/` y un artículo de `/noticias/`.
2. **Abre las capturas y míralas.** El script no sabe si algo queda feo o vacío.
3. Si el cambio es una interacción (ordenar, calcular, abrir el menú), pruébala además a mano con
   Playwright: el script solo carga la página.

Tarda unos 6 s con la portada y unos 10 s con seis rutas. Sale con 1 si hay una excepción, un error de
consola, un `h1` que no se ve, un marcador `<!--dd:` sin sustituir, desborde a lo ancho o una tabla de hoy sin
sus horas. Antes provoca un error para comprobar que lo detecta.

## Si falla

Mira si ya fallaba en `main` antes de tocar nada. Conocidos el 2026-12-28:

- `/graficas/`: `Unexpected token '<'` y `MNaN` en un `<path>`. Lo arregla la fase 1 del Sprint 09.
- `/horas-baratas-luz/` en móvil: `.consumption-table` se sale 33 px.

Quien los arregle, que borre su línea. Un fallo que no está aquí es del cambio hasta que se demuestre lo
contrario.

## Cuidado

- **Nunca cargues GA4 ni AdSense con un navegador automático**: el 19 nov 2026 metió unos 3.000 usuarios
  falsos en GA4. El script los bloquea; si usas otra herramienta, bloquéalos tú.
- **No vale `vite dev`** para comprobar datos: los del día solo se ponen en el build.
- El build oculta los `console.error` propios (`drop_console`). Se ven las excepciones y los errores del
  navegador.
- No mide INP. Eso es `npm run inp:measure`, que usa otro puerto y otra carpeta.
- Necesita `npm ci` y Chrome, o el Chromium de Playwright.
