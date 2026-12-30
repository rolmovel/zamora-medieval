# Informe de verificación — Zamora medieval real

## HECHO

- Sustituida la versión procedural anterior por una escena Three.js construida desde datos descargados.
- Descargados y publicados datos derivados:
  - Catastro: 9.696 huellas, de las que 8.043 se renderizan.
  - OSM: 1.533 vías, 1.568 trazados de muro, 11 elementos de agua, 47 singulares y 570 lugares.
  - IGN MDT05: rejilla 301×301, cota de referencia 648,24 m, desnivel relativo -28,24 a +10,10 m.
- Revisado `datos_zamora/control.png`: las huellas Catastro caen sobre los tejados de `orto.jpg`; no se detectó desplazamiento de zona UTM.
- Repetida la descarga con corte de año 1950: 9.690 huellas traen año, 6.448 son posteriores a 1950 y 1.837 fueron rebajadas a 3 plantas.
- Construidos sobre datos reales:
  - Terreno y edificios apoyados/allanados sobre el MDT.
  - Calles OSM empedradas o de tierra.
  - Duero animado desde trazado OSM.
  - Murallas OSM identificadas por nombre, con almenas y colisión.
  - Catedral con cimborrio gallonado, castillo, Puente de Piedra transitable con 16 arcos y 22 iglesias/ermitas singulares.
- Implementada primera persona con WASD, ratón, carrera con Shift, colisiones y suelo sobre terreno o tablero del puente.
- Implementado conmutador GX por tecla `G` y botón visible.
- Añadida atribución visible en la página y aviso si el CDN o WebGL impiden arrancar.
- Corregida la revisión visual: cubierta máxima limitada en huellas grandes/alargadas, arranque reencuadrado a ribera/puente/ciudad, HUD sin solape y con ms reales, ribera diferenciada en verde y ocultado el indicador de carga que dibujaba un óvalo central.

## PROBADO

Pruebas ejecutadas con `npm run verificar`, que lanza Chrome local mediante `puppeteer-core` y un servidor local en `http://127.0.0.1:8137/`.

Entorno de la medición:

- Chrome real instalado en `C:/Program Files/Google/Chrome/Application/chrome.exe`.
- GPU reportada por WebGL: NVIDIA GeForce GTX 1650 SUPER mediante ANGLE/Direct3D11.
- Viewport y resolución de medición: 960×540, `deviceScaleFactor: 1`.
- Medición: 18 fotogramas tras 6 de calentamiento; cada frame termina con `gl.readPixels()` para bloquear hasta GPU.

Último resultado (`capturas/mediciones.json`):

- `ok: true`
- Sin errores JavaScript ni mensajes de consola.
- Desplazamiento de tecla en 0,5 s: 2,187 m.
- Ruta peatonal sobre el Puente de Piedra y hasta el casco: `routeSuccess: true`; todos los puntos quedaron desbloqueados.
- Triángulos visibles: 1.641.636–1.649.248 con GX ON; 574.367–581.231 con GX OFF.
- Draw calls: 115–181 con GX ON; 22–68 con GX OFF.

| Vista | GX ON ms | GX OFF ms | Draw calls ON | Draw calls OFF |
|---|---:|---:|---:|---:|
| Puente/Duero/perfil | 5,58 | 2,19 | 181 | 68 |
| Catedral/cimborrio | 4,93 | 3,14 | 157 | 46 |
| Castillo/murallas | 4,16 | 2,07 | 115 | 22 |
| Rúa de los Francos | 5,13 | 2,04 | 159 | 59 |
| Vista general | 4,18 | 1,40 | 175 | 65 |

Las cifras están muy por debajo del presupuesto orientativo de 33 ms/fotograma en este PC.

## Capturas reales del juego

Generadas desde el juego corriendo en el navegador:

- `capturas/01_puente_catedral_gx1.png`
- `capturas/02_catedral_cimborrio_gx1.png`
- `capturas/03_castillo_murallas_gx1.png`
- `capturas/04_calle_casco_gx1.png`
- `capturas/05_vista_general_gx1.png`

Comparativa GX adicional:

- `capturas/01_puente_catedral_gx0.png`
- `capturas/04_calle_casco_gx0.png`

Mediciones completas:

- `capturas/mediciones.json`

## NO PROBADO / límites honestos

- No se ha probado en un móvil físico. Hay controles táctiles básicos implementados, pero no se afirma su calidad real.
- No se ha probado en Firefox, Safari ni en hardware de gama baja.
- La medición de rendimiento es local a este PC y a 960×540; no garantiza 60 fps en otros equipos.
- Fachadas, ventanas, entramados, puertas y detalles medievales son procedurales sobre la planta real, no documentación arquitectónica casa a casa.
- No existen interiores ni simulación de población/animales.
- La vegetación es mínima y el tramo fluvial usa una lámina simplificada.
- Las murallas solo usan trazados OSM con nombre de muralla; otros muros urbanos etiquetados como `barrier=wall` no se elevan para evitar confundir muros modernos con lienzo histórico.
- La vista desde la otra orilla sigue siendo modesta porque la cámara va a altura de peatón y la ciudad está a varios cientos de metros; se ve el perfil y el puente, pero sin teleobjetivo los singulares son pequeños.
- La verificación pública final queda registrada en el informe de entrega/conversación después del push, si Pages tarda en propagar.
