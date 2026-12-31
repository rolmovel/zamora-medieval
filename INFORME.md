# Informe de verificación — Zamora medieval real

## HECHO

- Sustituida la versión procedural anterior por una escena Three.js construida desde datos descargados.
- Datos base descargados:
  - Catastro: 9.696 huellas antes de validar/limpiar geometría.
  - OSM: 1.533 vías, 1.568 trazados de muro, 11 elementos de agua, 47 singulares y 570 lugares.
  - IGN MDT05: rejilla 301×301, cota de referencia 648,24 m, desnivel relativo -28,24 a +10,10 m.
- Revisado `datos_zamora/control.png`: las huellas Catastro caen sobre los tejados de `orto.jpg`; no se detectó un desplazamiento global de zona UTM.
- Construidos sobre datos reales: terreno, calles, Duero, murallas con nombre OSM, catedral con cimborrio gallonado, castillo, Puente de Piedra con 16 arcos y 22 iglesias/ermitas singulares.
- Mantenidos la atribución visible Catastro/OSM/IGN/Three.js, el puente transitable, la catedral, el castillo, las murallas y el conmutador GX con medición en ms.

## Causa del «laberinto»

No era un corrimiento global de coordenadas: la superposición PNOA/Catastro/OSM está bien alineada en conjunto. La causa práctica era local y geométrica:

1. Las calles OSM se dibujaban encima del terreno, pero **no se restaban de las huellas catastrales**.
2. La colisión usaba directamente cada huella Catastro; una invasión de pocos decímetros ya estrechaba o cerraba una calle porque el jugador tiene radio 0,38 m.
3. En calles estrechas del casco, el eje OSM puede oscilar 1–2 m respecto a la fachada catastral/PNOA. Además se usaban anchos uniformes por tipo de vía.
4. Las plazas peatonales cerradas y las `living_street` no siempre coinciden con el borde real de fachada.
5. Resultado: visualmente algunas calzadas quedaban ocultas por muros y, a pie, el jugador encontraba pasadizos y fondos sin salida que no correspondían a la red viaria esperada.

Cuantificación previa al arreglo, con el corredor usado finalmente:

- 15.659,48 m² de huella catastral invadían corredores OSM.
- 1.701 huellas quedaron afectadas por algún solape.
- En un barrido independiente, unos 1.165 m de ejes `highway=pedestrian` caían dentro de huellas; el solape de `living_street` era sobre todo de buffer/anchura, no de eje.
- Los peores cuadrantes de 175 m del área catedral–casco–puente fueron `(-175,-175)` con 656,12 m², `(0,0)` con 553,42 m² y `(-175,0)` con 504,84 m² de invasión.

## Arreglo aplicado por cuadrantes

Añadido `limpiar_calles.py`. Procesa `webdatos/mapa.json` por cuadrantes de **175 m**:

- Une en cada cuadrante los corredores OSM próximos.
- Usa los anchos del juego y margen adicional de 0,45 m en vías normales o 0,22 m en `footway`/`steps`.
- Trata las plazas peatonales cerradas como superficie, no como línea.
- Resta ese corredor de las huellas Catastro con Shapely y descarta migajas geométricas pequeñas.
- Protege catedral y castillo para no abrir pasillos dentro de los monumentos si un eje OSM roza su huella.
- No despeja `path`, `track` ni `cycleway`, porque en este radio dominan senderos de ribera/huertas y abrirían zanjas artificiales fuera del casco.

Resultado medido en `webdatos/limpieza_calles.json`:

- 8.178 huellas válidas de entrada; 8.151 piezas publicadas.
- 1.701 huellas recortadas, 23 divididas y 35 descartadas.
- 15.801,53 m² de área edificada retirada, el 2,30 % del total.
- Invasión residual: 0,74 m², asociada al monumento protegido.
- Render final: 8.001 piezas de casas tras excluir 93 singulares/solapes monumentales.

También se ha redibujado la vía para que se lea a pie:

- Base/acera clara algo más ancha.
- Calzada central de empedrado oscuro.
- Cantos/bordes claros de piedra.
- Plazas peatonales con borde perimetral.

La comparación geométrica sobre PNOA/OSM del cuadrante principal está en `capturas/diagnostico_cuadrante_despeje_pnoa.png`: rojo = huellas actuales, verde = área retirada, cian = red OSM. También queda `capturas/diagnostico_cuadrante_comparacion.png` con el antes/después de huellas y ejes.

## Vuelo implementado

Controles exactos:

- `F`: activa vuelo; pulsando `F` otra vez inicia aterrizaje.
- En vuelo, `WASD` o flechas siguen la mirada, incluida la inclinación vertical.
- `Espacio`: subir.
- `C`: bajar. También baja `Ctrl` izquierdo/derecho, pero `C` es la tecla principal porque evita conflictos del navegador.
- `Shift`: boost suave.
- Sin doble salto: no se añadió porque `F` ya es directo y no rompe el modo a pie.
- En vuelo no hay colisión contra edificios; sí hay suelo mínimo para no atravesar terreno/puente y límite superior.
- Al desactivar vuelo se busca el punto libre más cercano en anillos de 2 a 48 m, se desciende suavemente y el modo a pie solo vuelve cuando el jugador está sobre suelo no bloqueado.
- HUD y botón siempre visibles: `VUELO OFF/ON (F)` y línea de controles exactos.
- Táctil: ya existían mitad izquierda para andar y mitad derecha para mirar. Añadidos botón de vuelo y botones circulares táctiles `▲`/`▼` para subir/bajar.

## Pasada de realismo web

Tras la revisión visual («aspecto Doom») se mantuvo WebGL2 y se aplicó una pasada explícita de realismo:

- Luz y cielo: sol bajo cálido, sombras PCF suaves, luz hemisférica fría, cielo con gradiente, disco solar y cirros suaves, niebla reducida a `0.00042` con GX ON y `0.00008` con GX OFF.
- Postproceso GX ON: MSAA ×4 en el render target, SSAO ajustado, bloom contenido, gradación cálida y viñeta suave. GX OFF conserva el render plano para comparación.
- Materiales: texturas PBR CC0 de Poly Haven aplicadas a piedra, encalado, teja, madera, empedrado/calzada, acera y bordes. Incluyen difuso, normal y rugosidad; los cuatro primeros juegos también incluyen AO. Procedencia e hashes en `texturas/texturas.json`.
- Fachadas: zócalo de piedra, imposta bajo alero, aleros salientes, canecillos, ventanas con marco/vidrio/carpintería, una variante con contraventanas, puertas con tablones/herrajes, balcones de madera con barandilla y variación cromática por huella.
- Calle y entorno: empedrado PBR, acera/borde contrastados, 600 farolas de época y 849 árboles instanciados en zonas verdes; Duero con `Reflector` y capa de rizado en GX.
- Instancing usado para ventanas, puertas, marcos, canecillos, balcones, barandillas, farolas y árboles, de modo que los detalles no añaden miles de draw calls.
- Revisión visual propia: el resultado sigue siendo una reconstrucción estilizada, no fotogrametría; aun así ya no se lee como una retícula plana de cajas y huecos negros en las capturas de calle/fachada revisadas.

Licencias nuevas: las cinco familias de texturas son CC0 1.0 Universal de Poly Haven (`medieval_blocks_05`, `medieval_wall_01`, `clay_roof_tiles_02`, `medieval_wood`, `cobblestone_floor_001`), optimizadas a 512 px. La atribución aparece en el HUD, `licencias.txt`, `webdatos/citas.txt` y `DISENO.md`.

## PROBADO

### Pruebas locales automáticas

`npm run verificar` en Chrome real local, viewport 960×540, GPU NVIDIA GTX 1650 SUPER:

- `ok: true`.
- Sin errores JavaScript ni errores de consola.
- Desplazamiento peatonal con `W` en 0,5 s: 2,257 m.
- Ruta peatonal puente → casco: `routeSuccess: true`.
- Escena completa con detalle urbano: 58.942 ventanas, 4.754 puertas, 4.614 balcones, 92.658 canecillos, 600 farolas y 849 árboles instanciados.
- Draw calls: 161–227 con GX ON; 36–82 con GX OFF.

| Vista | GX ON ms | GX OFF ms | Draw calls ON | Draw calls OFF |
|---|---:|---:|---:|---:|
| Puente/Duero/perfil | 11,32 | 4,62 | 227 | 82 |
| Catedral/cimborrio | 10,81 | 4,34 | 205 | 60 |
| Castillo/murallas | 11,07 | 4,61 | 161 | 36 |
| Rúa de los Francos | 11,47 | 5,56 | 205 | 73 |
| Vista general | 11,05 | 4,70 | 221 | 79 |

`node tools/verificar_vuelo_calles.mjs` en local:

- `ok: true`.
- 15 trazados reales muestreados cada 2,5 m quedaron transitables con el radio del jugador:
  - Rúa de los Francos (`living_street` y `pedestrian`).
  - Calle del Troncoso.
  - Accesos `living_street` de Plaza de la Catedral.
- Ascenso con `Espacio`: +50,42 m en 5 s.
- Avance horizontal con `W`: 9,70 m en 1 s.
- Descenso con `C`: -9,77 m en 1 s.
- Aterrizaje: completado, `flying=false`, `landing=false`, punto final no bloqueado.
- Medición en vista aérea GX ON: 11,17 ms.
- Sin errores JavaScript ni errores de consola.

Emulación táctil Chromium/Android 390×700:

- `body.tactil=true`.
- Botones `▲` y `▼` visibles.
- Tap en `VUELO OFF (F)` activa vuelo correctamente.

### Verificación pública en GitHub Pages

URL probada: `https://rolmovel.github.io/zamora-medieval/?v=live-21213e3-built`, sobre el despliegue del commit `21213e3`:

- La página pública carga los módulos versionados y las 19 texturas PBR; `errors=[]` y consola sin errores.
- Stats en vivo: 8.001 casas renderizadas, 58.942 ventanas, 4.754 puertas, 4.614 balcones, 92.658 canecillos, 600 farolas y 849 árboles.
- Ruta peatonal puente → casco muestreada en vivo: `success=true`, 10/10 puntos libres.
- Vista de calle a 1280×800: GX ON 14,21 ms / 203 draw calls; GX OFF 6,37 ms / 72 draw calls.
- Vista en vuelo a 1280×800: GX ON 13,91 ms / 245 draw calls.
- Capturas live: `capturas/live_calle_gx1.png`, `capturas/live_calle_gx0.png` y `capturas/live_vuelo_gx1.png`.
- Se detectó y corrigió una mezcla de caché de GitHub Pages añadiendo query de versión a `index.html` y a todos los imports locales.

### Capturas revisadas visualmente

- `capturas/comparativa_troncoso_antes_despues.png`: antes una fachada cerraba el paso de Troncoso; ahora se ve el paso abierto. Esta es la comparación más clara del problema.
- `capturas/comparativa_calle_antes_despues.png`: comparación en Rúa de los Francos/casco.
- `capturas/06_calle_libre_gx1.png`: calle a pie con calzada y bordes reconocibles, farolas y fachadas con detalle.
- `capturas/realismo_detalle_fachada_gx1.png`: detalle cercano de zócalo, marcos, balcones, aleros/canecillos y textura PBR.
- `capturas/07_vuelo_catedral_puente.png`: vuelo con catedral en primer plano, ciudad y Duero reflectante al fondo; HUD visible y sin pantalla negra.
- `capturas/04_calle_casco_gx0.png` y `capturas/04_calle_casco_gx1.png`: mismo encuadre plano vs GX.
- `capturas/realismo_antes_calle_gx1.png` frente a `capturas/06_calle_libre_gx1.png`: comparación visual antes/después de la pasada de realismo.
- `capturas/08_tras_aterrizaje.png`: modo a pie tras aterrizar, HUD en `VUELO OFF`.
- `capturas/diagnostico_cuadrante_despeje_pnoa.png`: comprobación PNOA/OSM del cuadrante de trabajo.
- `capturas/mediciones.json` y `capturas/verificacion_vuelo_calles.json`: datos completos.

## NO PROBADO / límites honestos

- Verificación pública hecha con el despliegue `21213e3`; cualquier cambio posterior requeriría repetirla.
- No se ha probado en un móvil físico. Solo hay emulación táctil en Chromium.
- No se ha probado en Firefox, Safari ni hardware de gama baja.
- No se migró a WebGPU: se mantuvo WebGL2 por compatibilidad.
- La medición de rendimiento es local a este PC y a 960×540; no garantiza 60 fps en otros equipos.
- El despeje viario es una transformación jugable: cuando OSM y Catastro discrepan, se abre el corredor OSM aunque eso recorte una fachada catastral real. No afirma propiedad ni anchura legal de calles.
- Las fachadas, ventanas, balcones, puertas y detalles medievales son procedurales sobre planta real, aunque usan texturas PBR CC0; no son documentación arquitectónica casa a casa.
- No existen interiores ni simulación de población/animales.
- `path`, `track` y `cycleway` no se despejan; algunos senderos no urbanos pueden seguir bloqueados.
- En vuelo se pueden atravesar edificios intencionadamente. El aterrizaje sí termina en suelo libre, pero el desplazamiento horizontal de descenso no evita volar sobre/por geometría intermedia.
- La selección de murallas depende de nombres OSM; otros muros urbanos modernos siguen descartados.
