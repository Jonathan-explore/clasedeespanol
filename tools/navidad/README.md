# Navidad — notas para retomar

El 2026-12-02 el usuario pidió vestir toda la web de Navidad para los alumnos,
pensada sobre todo para el **móvil**. Quería que fuera **hygge, mona y divertida**,
sin poner el foco en aprender español: «les encanta el jul, también son niños».

## Qué hay

| Qué | Dónde |
|---|---|
| Estilos (todo cuelga de `html.jul`) | `navidad.css` |
| Fechas, nieve, guirnalda, vela, nisser, campanita, «Find nissen» | `navidad.js` |
| Tema claro/oscuro de temporada | `script.js` → `initTheme()` y `mini.js` → `initTheme()` (miran `window.JUL`) |

- **Fechas**: se enciende sola del 1 de diciembre al 6 de enero (Día de Reyes) y
  se apaga sola el 7 de enero. **No hay que quitar nada en enero.**
- **Hyggeaften**: en temporada, por defecto todos ven el tema oscuro. Es una noche
  cálida con estrellas, luz de vela, dorado, rojo y verde abeto. Con ☀️ se pasa al
  claro, con acentos rojo y verde.
  - La elección se guarda en `localStorage 'theme-jul'`, sin tocar `'theme'`. Así,
    en enero cada alumno vuelve a lo que tenía.
- **Nieve**: 18 copos en el móvil y 32 en el escritorio. Es solo CSS (`transform`),
  así que no gasta casi nada.
  - Se esconde dentro de LinguaStrike (`body.spil-active`).
  - Con «reducir movimiento» no cae.
- **Guirnalda**: bombillas que parpadean y *flettede julehjerter* que se mecen.
  - En la portada cuelga de la barra de arriba.
  - En las demás páginas va arriba, detrás del contenido.
- **Portada**:
  - El logo pasa a ser 🎄; al tocarlo, campanita y chispas.
  - Tarjeta con el *kalenderlys*: la vela es más corta cada día. Va con
    «¡Feliz Navidad! · Glædelig jul» y «Kun N dage til juleaften». El texto cambia
    solo en lillejuleaften, juleaften, juleferie, nytår y Helligtrekonger.
  - El tema de la semana va envuelto como un regalo, con cinta y lazo.
  - Las demás tarjetas llevan nieve encima.
  - El **nisse guía** está sentado encima del regalo. Al tocarlo salta, suena la
    campanita y dice cosas en danés: explica el juego y cuántos llevas.
- **Find nissen**: un nisse pequeño escondido en cada página de la lista `NISSER`
  (`navidad.js`).
  - Cada visita se sienta en un sitio al azar: un bloque, una cabecera, el pie…
  - Al tocarlo se apunta en `localStorage 'jul-nisser-AÑO'` y sale un aviso.
  - El contador «🧑‍🎄 3/10» va en la barra de la portada; en las demás páginas,
    arriba a la derecha. Al tocarlo se abre un panel con la lista de páginas y
    enlaces a las que faltan.
  - Al encontrarlos todos hay fiesta, y el contador se pone dorado (⭐).
- **Campanita**: se hace con WebAudio, sin archivos. **Solo suena al tocar algo**,
  nunca sola, porque en clase hay 25 móviles.
- `pasarela.html` lo carga con `data-modo="mini"`: solo nieve y su nisse escondido.
  No cambia sus colores y no lleva guirnalda ni contador.

## Recetas

- **Tema nuevo** (`temaN.html` desde `_plantilla-tema.html`): la plantilla ya trae
  las dos líneas de Navidad. Para que tenga nisse, añade
  `{ id:'temaN', navn:'Tema N', href:'temaN.html' }` a `NISSER` en `navidad.js`.
- **Página nueva**: en el `<head>`, después de los CSS, pon
  `<link rel="stylesheet" href="navidad.css" />` y `<script src="navidad.js"></script>`
  (sin `defer`). En `index.html` va después del script del tema.
- **Pendiente**: `quien-es.html` todavía no lo tiene, porque otra sesión lo estaba
  tocando. Hay que añadirle esas dos líneas y meterlo en `NISSER`.
- **Otro año**: no hay que hacer nada; la clave de los nisser lleva el año.

## Cómo probarla

Con el servidor local (`python -m http.server 8765 --bind 127.0.0.1`):

| URL | Para |
|---|---|
| `index.html?jul=1` / `?jul=0` | encender o apagar fuera de fecha (se recuerda en la pestaña) |
| `index.html?jul-fecha=2026-12-24` | ver el texto y la vela de otro día |

Scripts de esta carpeta (`playwright-core` con el Chrome instalado). Se usan igual
que los de `tools/portada`: cópialos fuera del repo, ejecuta `npm i playwright-core`
y lánzalos desde allí.

| Script | Qué hace |
|---|---|
| `node capturas.js <carpeta> [pagina] [light] [ancho]` | Hace capturas en el móvil: arriba, la página entera, el nisse tocado, el guía y el panel. Comprueba también que no haya errores ni scroll lateral. |
| `node prueba.js` | Recorre los casos: apagado, fechas (1 dic … 7 ene), ☀️/🌙 en temporada, LinguaStrike sin nieve, «reducir movimiento» y la fiesta con los 10 nisser. |
