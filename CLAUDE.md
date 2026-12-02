# clasedeespanol — notas para trabajar aquí

Web de español de la ungdomsskole (8.–9. årgang). **Está en producción**: la usan
alumnos reales, así que lo que se sube a `main` se publica.

## Lo primero de todo

```bash
git pull
```

Esta carpeta **es** la copia de trabajo del repo
`https://github.com/Jonathan-explore/clasedeespanol`. Antes de tocar nada, `git pull`.

**No trabajes desde `C:\Users\Usuario\Desktop\pagina web undgom`.** Esa carpeta es
una línea antigua y distinta del proyecto (agosto 2026): no es un clon, va muy por
detrás, y trabajar allí ya provocó una vez que un cambio estuviera a punto de borrar
del repo la despedida, Pasapalabra, Pinturillo y Similar Words. Si el usuario te
señala esa carpeta, avísale antes de copiar nada.

## Cómo está montada la web

- `index.html` — portada + SPA. Las tarjetas con `data-view` abren vistas que pinta
  `script.js`; las que son `<a href>` (o llevan `data-href`) saltan a una página propia.
  La portada va en tres secciones — **Temas · Temaer**, **Juegos · Spil** y
  **Herramientas · Værktøjer** —, con cada nombre en español y en danés
  (`class="hs-da"`). Sus estilos están en `portada.css`; notas, reglas y pruebas en
  `tools/portada/README.md`.
- `script.js` (110 KB) — el motor de la SPA: admin, tablón, Supabase, ordbog.
  Arranca en `DOMContentLoaded` y **da error fuera de `index.html`**, porque espera
  el DOM de la SPA (`#back-btn`, las secciones `view-*`). No lo cargues en páginas
  sueltas.
- `mini.js` — la versión ligera (fondo, partículas, ordbog rápida, y el tema
  claro/oscuro guardado) para las páginas sueltas. Es lo que cargan las páginas de
  tema. Toda página que no sea `index.html` debe cargarlo, o saldrá siempre oscura.
- `tema1.html` … `tema5.html` + `tema.js` / `tema.css` — un tema por semana. Cada
  página define `window.TEMA = {...}` con su contenido y `tema.js` lo pinta. `tema.js`
  es autónomo, no depende de `script.js`.
- `pasarela.html` — juego de vestir, autocontenido en un solo archivo (SVG a mano).
- `bingo.html` — bingo de vocabulario, autocontenido. Dos pantallas en una página:
  la profesora canta (ella lee en voz alta, no el ordenador) y el alumno marca su
  cartón. **No hay conexión entre las dos**, a propósito. El cartón se genera a partir
  de su número con una semilla, así que escribiendo el número se reproduce el cartón
  exacto para comprobar un bingo. El QR va incrustado como SVG en data URI.
- `game.js` / `game.css` — LinguaStrike, dentro de la SPA (`view-spil`).

Actividades que ya no salen en el menú (Tablón, Kultur, Prøve, Pasapalabra,
Pinturillo, Despedida, Fremskridt, Lignende Ord, Stile, Yderligere, Temario):
**sus archivos y sus vistas siguen aquí a propósito**. Se quitaron de la portada en
agosto de 2026 para simplificarla, no se borraron. Volver a enseñar una es añadir
otra vez su tarjeta en `index.html`.

## El tema de cada semana

1. Copia `_plantilla-tema.html` a `temaN.html` (el siguiente número libre) y rellena
   `window.TEMA`.
2. En `index.html`, dentro de `#temas-grid`, copia la última tarjeta de tema, pégala
   justo debajo y cambia `href`, `id`, número, icono, título (en español) y
   descripción (en danés). Sube el número de la tarjeta `card-soon`.
3. Si el tema lleva hoja del alumno, ponla en `hoja:` para que salga el botón de
   descarga.

No hay que tocar nada más: un script pequeño en `index.html` (justo después de la
`<nav>` de la portada) sube la **última** tarjeta de `#temas-grid` a «Tema de la
semana · Ugens tema», en grande, con la de `card-soon` debajo. Las demás quedan en
«Temas anteriores», en dos columnas (una en el móvil).

## Cuidado con esto

- El repo es **público**. `scratch/pass.txt`, `scratch/downloads_analysis.csv` y
  `AGENTS.md` contienen datos personales y siguen visibles en GitHub — limpiarlos del
  historial está pendiente. No añadas nada de `scratch/` a un commit.
- Nada de librerías de terceros sin permiso expreso (ver `AGENTS.md`).
- Antes de un cambio grande en producción, enséñaselo al usuario en local
  (`python -m http.server`) antes de subirlo.
