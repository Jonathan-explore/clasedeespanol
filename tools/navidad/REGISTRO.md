# Registro — Navidad 2026

Qué se hizo, cuándo y cómo deshacerlo si hace falta.

## 2026-12-02 · Navidad «hygge» en toda la web (subido a `main`)

**Pedido por el usuario**: web navideña para los alumnos, pensada para el móvil,
hygge, mona y divertida, sin centrarse en aprender español.

**Decisiones del usuario**:
- Ambiente «Hyggeaften» (oscuro) por defecto.
- Juego «Find nissen».
- Campanita suave solo al tocar.
- Que se encienda y se apague sola (1 dic – 6 ene).

**Archivos nuevos**
- `navidad.css` — todos los estilos, bajo `html.jul`.
- `navidad.js` — fechas, nieve, guirnalda, kalenderlys, nisser, campanita y «Find nissen».
- `tools/navidad/README.md`, `capturas.js`, `prueba.js`, `REGISTRO.md`.

**Archivos tocados**
- `index.html`: 4 líneas en el `<head>` (CSS + JS de Navidad, después del script del tema).
- `tema1–7.html`, `_plantilla-tema.html`, `bingo.html`: 2 líneas en el `<head>` de cada uno.
- `pasarela.html`: 3 líneas antes de `</head>` (`data-modo="mini"`: solo nieve y nisse).
- `script.js` → `initTheme()` e `idle()` del fondo, y `mini.js` → `initTheme()` y el
  bucle del fondo:
  - en temporada (`window.JUL`), el tema se guarda en `theme-jul`, oscuro por defecto;
  - el canvas azul no se pinta.
- `portada.css`: arreglo aparte. En móviles de 360–375 px, la etiqueta «Tema de la
  semana · Ugens tema» se salía de la tarjeta; ahora puede partirse en dos líneas.

**No tocado a propósito**
- `quien-es.html`, `adivino.js`, `CLAUDE.md` y `tools/build-famosos.py`, porque los
  estaba cambiando otra sesión.
- **Pendiente**: añadir la Navidad a `quien-es.html` y su nisse a `NISSER`.

**Pruebas hechas antes de subir** (Chrome headless, móvil de 360/375/390 px y escritorio)
- Portada, temas 1/4/7, bingo y pasarela: sin errores de JS y sin scroll lateral.
- `tools/portada/prueba.js`: todo OK, en el móvil y en el escritorio.
- `tools/navidad/prueba.js`:
  - apagado con `?jul=0`;
  - fechas del 30 nov al 7 ene, con encendido y apagado correctos;
  - ☀️/🌙 en temporada, que no pisa `theme`;
  - LinguaStrike sin nieve;
  - «reducir movimiento»;
  - la fiesta con los 10 nisser.

**Cómo deshacerlo**
- Apagarlo ya, sin esperar a enero: en `navidad.js`, justo después de calcular `on`,
  pon `on = false;`.
- Quitarlo del todo: `git revert <commit>` (el hash está más abajo).
- Probar en local: `?jul=1`, `?jul=0`, `?jul-fecha=2026-12-24`.

**Commit**: `4c815a8` (subido a `origin/main` el 2026-12-02). Para deshacerlo: `git revert 4c815a8`.
