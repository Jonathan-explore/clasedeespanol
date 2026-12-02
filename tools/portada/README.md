# Portada — notas para retomar

La portada (`index.html`, vista `#view-home`) se reordenó el 2026-12-02 a petición
del usuario («que tenga lógica y no esté tan sucia, con los nombres en danés y
español»). Antes eran 13 tarjetas grandes en una sola rejilla, con temas, juegos y
ordbog mezclados y casi todo solo en danés. Ahora va en tres secciones, con cada
nombre en español · danés.

## Dónde está

| Qué | Dónde |
|---|---|
| HTML de la portada y el script del «Tema de la semana» | `index.html`, de `<div class="home-inner">` hasta el pie |
| Estilos (tema claro y oscuro, móvil) | `portada.css`. Solo la carga `index.html`, después de los demás CSS |
| Cómo añadir el tema de cada semana | `CLAUDE.md` → «El tema de cada semana» |

## Cómo está montada

- **Cabecera**: el distintivo «Español · Spansk · 8.–9. årgang», el título (sigue
  siendo `#title-trigger`: triple clic = login de admin) y «¿Qué hacemos hoy? · Hvad
  skal vi lave i dag?». Debajo, tres atajos (`.hs-jump`) que bajan con suavidad a
  cada sección sin cambiar la URL.
- `#sec-temas` — **Temas · Temaer**
  - `#tema-semana`: arriba, en grande, «Tema de la semana · Ugens tema». Lo rellena
    el `<script>` que hay justo después de `<nav class="hs">`. El script:
    - mueve ahí la **última** tarjeta de `#temas-grid` y le pone la clase `mc-hero`;
    - le añade la etiqueta y el botón «¡Vamos! · Kom i gang»;
    - pone debajo la `card-soon` («Próximamente · Snart»).
  - `#temas-grid`: los demás temas, del 1 en adelante, bajo «Temas anteriores ·
    Tidligere temaer». Dos columnas, una en el móvil.
- `#sec-juegos` — **Juegos · Spil**: Bingo, ¿Quién es?, Pasarela y LinguaStrike.
  Cada tarjeta lleva:
  - el título en español · danés;
  - qué se hace, en danés;
  - una etiqueta `hs-tag` con lo que practica: Escuchar · Lytte, Preguntar · Spørge,
    La ropa · Tøj, Repaso · Repetition.
- `#sec-herramientas` — **Herramientas · Værktøjer**: Diccionario · Ordbog (vista
  `ordbog` de la SPA).

## Reglas para no romperla

1. **Las tarjetas que abren una página son `<a href>`**. Las que abren una vista de
   la SPA son `<button data-view="…">`, que engancha `init()` de `script.js`. El viejo
   `data-href` sigue funcionando por si alguien lo usa.
2. **En `#temas-grid` solo van temas**, en orden, y la `card-soon` al final. El
   script toma como tema de la semana la última tarjeta que no sea `card-soon`.
3. **Textos**: el título va en español (`lang="es"`). Si se traduce, el danés va
   detrás en `<span class="hs-da">· …</span>` (salta de línea entero, nunca a
   medias). La descripción va en danés.
4. Las tarjetas conservan las clases de antes (`card-bg-glow`, `card-inner`,
   `card-icon-wrap`, `card-shine`…). Así siguen valiendo la inclinación al pasar el
   ratón (`script.js`) y los estilos del tema claro de `style.css`. Lo nuevo es
   `card-body`, la columna del texto.
5. `portada.css` usa variables de `style.css` y también `--fl-surface-2`, que está en
   `forloeb.css`. Si algún día se quita `forloeb.css` de `index.html`, hay que llevarse
   esa variable.
6. `.hs .card-inner{height:100%}` hace que las tarjetas de una misma fila midan lo
   mismo. Si se cambia, `prueba.js` lo detecta.

## Recetas

- **Tema nuevo**: ver `CLAUDE.md`. Solo se toca `#temas-grid`.
- **Juego nuevo**: copia una tarjeta de `.hs-grid-juegos` y cambia:
  - `href`, o `data-view` si es una vista de la SPA;
  - `id`, icono, título · danés, descripción y etiqueta.

  La rejilla es de dos columnas: si hay un número impar, la última se queda sola a
  la izquierda.
- **Volver a enseñar una actividad escondida** (Pinturillo, Pasapalabra, Kultur…):
  su vista sigue en `index.html`. Basta con añadir una tarjeta
  `<button class="menu-card" data-view="pinturillo">` en Juegos, o en Herramientas si
  es una herramienta.

## Qué se quitó

- La tira de «features» (Interaktive øvelser, Udtalehjælp, Spil på spansk,
  ES ↔ DA oversættelse). Era adorno y no llevaba a ningún sitio. Su CSS
  (`.features-strip`) sigue en `style.css`, sin uso.
- El subtítulo «Spansk · ét tema om ugen», que ahora es la línea de la sección Temas.
- El 🎄 repetido en el título de la tarjeta del Tema 7 (ya está en el icono).

## Cómo probarla

Servidor local desde la raíz del repo:

```bash
python -m http.server 8765 --bind 127.0.0.1
```

Los scripts de esta carpeta usan `playwright-core` con el Chrome instalado, como los
de `tools/linguastrike`. Para usarlos:

1. Cópialos a una carpeta temporal **fuera del repo**.
2. En esa carpeta, ejecuta `npm i playwright-core`.
3. Lánzalos desde allí.

| Script | Qué hace |
|---|---|
| `node prueba.js` | En móvil y en escritorio comprueba que: el tema de la semana es el de número más alto; los anteriores siguen en orden; hay 3 secciones; no hay ids repetidos; cada juego tiene su etiqueta; todos los enlaces existen; las filas miden lo mismo; no hay scroll lateral; los atajos bajan a su sección; LinguaStrike y la ordbog abren y «Menu» vuelve; el triple clic abre el admin; no hay errores de JS. |
| `node capturas.js <carpeta>` | Capturas de la portada entera en móvil, tablet y escritorio, con el tema claro y el oscuro. |

Los dos aceptan otra URL como último argumento (por defecto `http://127.0.0.1:8765/`).

En escritorio, el atajo «Juegos» no puede subir la sección hasta arriba del todo
porque la página se acaba antes. No es un error: `prueba.js` lo acepta.

## Pendiente / ideas

- En `bingo.html` y `quien-es.html`, el botón de volver dice «← Temaer». Ahora que la
  portada tiene juegos, «← Menu» encajaría mejor.
- Pinturillo sigue fuera de la portada a propósito (ver el commit 39b105e).
