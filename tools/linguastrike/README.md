# LinguaStrike — notas para retomar

El juego de disparos de la SPA (tarjeta **Spil**). Reescrito en diciembre de 2026 para
arreglar el bucle infinito de mejoras, el móvil y el joystick. Si aparecen bugs nuevos,
empieza leyendo esto.

## Dónde está

- `game.js` — todo el juego, en un IIFE que expone `window.LinguaStrike`
  (`start()`, `stop()`, `_game` para depurar).
- `game.css` — estilos del juego (solo afectan a `#view-spil` y `body.spil-active`).
- `index.html` — la sección `#view-spil` (HUD, overlays de START, subida de nivel,
  pausa y game over).
- `script.js` — solo lo carga: `loadGameScript()` carga `game.js` la primera vez,
  `renderSpil()` llama a `LinguaStrike.start()` y `showView()` llama a
  `LinguaStrike.stop()` al salir.

## Reglas que no hay que romper (cada una arregló un bug)

1. **Compactar los arrays en cada fotograma, siempre** (`compact()` al final de
   `_update`). El bucle infinito de mejoras venía de un `return` temprano que se saltaba
   la limpieza: las bolas de XP y los cofres ya recogidos se volvían a cobrar.
2. **Subida de nivel con freno**: `pendingLevelUp` + `nextLevelAt`. Como mínimo
   `CFG.xp.minLevelGapSec` (5 s) entre una y otra. Mientras espera, la XP se queda en
   1,5× la barra como mucho, y al subir solo se conserva el 50 %.
3. **Un solo modal a la vez** (`this.modal` = `'level'`, `'pause'` o `null`). Élites
   y cofres **no** paran el juego: salen como aviso (`_banner()`).
4. **Mundo en unidades lógicas**: el lado corto mide entre 540 y 760 unidades
   (`CFG.view`), con el lado largo como mucho el doble (`maxAspect`). `_resize()`
   calcula la escala; todo se dibuja con `VIEW.S`. No uses píxeles de pantalla en la
   lógica del juego.
5. **Zoom bloqueado solo mientras se juega**: `lockZoom()` y `unlockZoom()` cambian la
   meta viewport en `prepare()`/`halt()`. El input del alias va a 16px para que iOS no
   haga zoom.
6. **Joystick flotante** con pointer capture: aparece donde se pone el dedo y la base
   sigue al dedo.
7. **Calidad adaptativa**: si la media de frame pasa de 1/42 s, se quita el brillo y el
   dpr baja a 1.
8. Arrancar dos veces no crea dos bucles: `prepare()` y `halt()` paran siempre el rAF
   anterior.

## Dónde tocar

- **Dificultad**: `CFG` al principio de `game.js`:
  - `enemy.spawn*`: aparición continua según la oleada.
  - `enemy.hp*`: vida de los enemigos.
  - `elite`: cuándo y cuántas élites.
  - `xp.magnetRadius`: radio del imán de XP.
  - Curva de XP en `xpForLevel()`.
  - Tipos de enemigo en `ENEMY_TYPES` y élites en `ELITE_TIERS`.
- **Preguntas**: array `QUESTIONS`, con tipos `translate-to-es`, `translate-to-da`,
  `fill-blank` y `meaning`. `injectTablonVocab()` añade además vocabulario del tablón
  (Supabase).
- **Armas**: clases `OrbitalCrystals`, `RadialExplosion`, `BladeORang`, `GuidingHex`,
  `UwUBlasters`, `AniMines`, `VortexGlove`, `GatlingBunnyGuns` y `TornadoWeapon`. Las
  cartas salen de `weaponCards()`: «NY» si no la tienes, mejora hasta el nivel 8.
- **Ranking**: tabla Supabase `linguastrike_scores`. El récord personal se guarda en
  `localStorage` (`ls_best`).

## Cómo probar

Servidor local desde la raíz del repo:

```bash
python -m http.server 8765 --bind 127.0.0.1
```

Los scripts de esta carpeta usan `playwright-core` con el Chrome instalado. Es solo para
probar y **no** forma parte de la web. Para usarlos:

1. Cópialos a una carpeta temporal **fuera del repo**.
2. En esa carpeta, ejecuta `npm i playwright-core`.
3. Lánzalos desde allí.

| Script | Qué hace |
|---|---|
| `node sim.js 3 phone 0.5 0.6` | Un bot juega partidas enteras de 5 min a máxima velocidad. Argumentos: partidas, dispositivo, habilidad y acierto en el quiz. Saca cuándo sube de nivel, el máximo de enemigos y bolas, los NaN, el daño por fuente y el coste de `update`/`draw`. |
| `node ui.js out phone` | Recorre todo el flujo de la interfaz y hace capturas. Dispositivos: `phone`, `small`, `landscape` y `desktop`. |
| `node shot.js out phone 6` | Capturas rápidas jugando con el joystick simulado. |

Resultados de referencia de la versión de diciembre de 2026, con
`sim.js 3 phone 0.5 0.6`:

- 2 de 3 partidas llegan a los 5 min.
- Ninguna subida de nivel encadenada en menos de 1 s.
- Sin NaN.
- `update` tarda 0,3–0,6 ms; `draw` tarda 4–6 ms en headless.
- `NO PAGE ERRORS`.

## Sin probar todavía

- Un móvil real, sobre todo Safari en iPhone. Se probó con emulación de Chrome a
  390×664, 360×560 y 844×340 en horizontal, y en escritorio a 1366×768.
