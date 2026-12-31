# Zamora medieval con datos reales

## Concepto

Reconstrucción navegable en primera persona del casco de Zamora a partir de la planta real actual, reinterpretada visualmente como una ciudad medieval. El objetivo no es una maqueta histórica exacta año por año, sino que el jugador reconozca Zamora por su territorio y sus hitos: el Duero, el Puente de Piedra, la catedral con su cimborrio gallonado, el castillo, las murallas y el tejido estrecho del casco.

La versión anterior procedural queda sustituida en la misma URL pública.

## Datos y área

Comando usado para regenerar los datos base:

```bash
python -X utf8 mapa_real.py 41.5015 -5.7500 750 datos_zamora 1950
```

Centro: `41.5015, -5.7500`. Radio: `750 m`. Este área cubre catedral, castillo, Puente de Piedra, el cauce del Duero, el casco histórico y Plaza Mayor, además de parte del ensanche. Se eligió ese centro y radio para no cortar el puente ni dejar fuera el frente monumental occidental.

Tras copiar los datos ligeros a `webdatos`, la limpieza viaria se reproduce con:

```bash
python -X utf8 limpiar_calles.py webdatos/mapa.json webdatos/mapa.json webdatos/limpieza_calles.json
```

`limpiar_calles.py` necesita Shapely en el entorno Python de construcción; no es una dependencia del navegador.

La ejecución con año de corte `1950` descarga también los años de construcción del Catastro. Las huellas marcadas como posteriores a 1950 se limitan a 3 plantas; las no modernas se limitan a 4. El vestido de época se aplica a todas por igual.

Datos publicados en la web:

- `webdatos/mapa.json`: casas ya despejadas contra la red viaria, calles, agua, murallas, zonas verdes, singulares y lugares OSM.
- `webdatos/relieve.json`: rejilla MDT05 comprimida.
- `webdatos/limpieza_calles.json`: auditoría por cuadrantes del recorte viario.
- `webdatos/citas.txt`: atribuciones.

Los datos pesados de trabajo (`datos_zamora/mdt.tif`, GML del Catastro, OSM crudo y ortofoto PNOA) quedan fuera de Git y del despliegue mediante `.gitignore`.

Cifras de la versión actual:

- 9.696 huellas Catastro descargadas antes de validar geometría; 8.178 huellas válidas entran en la limpieza.
- 8.151 piezas publicadas tras el despeje viario; 8.001 se renderizan tras excluir 93 singulares/solapes monumentales.
- 1.701 huellas recortadas contra vías, 23 divididas en piezas y 35 descartadas por quedar sin geometría útil.
- 1.533 vías OSM, convertidas en 10.432 segmentos de calle.
- 1.568 trazados OSM etiquetados como muro; 11 corresponden a murallas identificadas por nombre y producen 540 tramos.
- 11 elementos de agua, 47 singulares y 199 zonas verdes.
- Relieve: cota de referencia 648,24 m; rango relativo de -28,24 a +10,10 m sobre una rejilla de 301×301 vértices (paso 5 m).

## Problema de red viaria y solución

La revisión de Rodrigo («parece un auténtico laberinto») tenía causa geométrica, no un error global de proyección. Las huellas Catastro están bien registradas sobre PNOA en conjunto, pero los ejes OSM oscilan localmente respecto a fachadas en calles estrechas. Antes las calles se pintaban sin recortar edificios y la colisión copiaba la huella completa; bastaban unos decímetros de solape para cerrar el paso útil.

Diseño actual:

1. Se procesa la ciudad por cuadrantes de 175 m.
2. En cada cuadrante se unen los corredores OSM cercanos con el ancho de juego y margen de seguridad.
3. Las plazas peatonales cerradas se consideran superficie completa.
4. Ese espacio público se sustrae de las huellas Catastro. Las piezas residuales minúsculas se eliminan.
5. Catedral y castillo quedan protegidos para no abrir calles artificiales dentro de los monumentos.
6. El resultado se audita en `webdatos/limpieza_calles.json` y visualmente sobre PNOA en `capturas/diagnostico_cuadrante_despeje_pnoa.png`.

Esta solución prioriza jugabilidad y reconocimiento urbano. No afirma la anchura legal real de una calle ni la propiedad exacta de cada fachada: cuando OSM y Catastro discrepan, el corredor OSM manda para que la red sea paseable.

No se aplicó LOD/anillos ni se redujo el radio porque el presupuesto de ms sigue muy por debajo de 33 ms en el PC de medición.

## Construcción

- **Relieve:** `relieve.json` se decodifica en `js/terreno.js`; la malla sigue el MDT05 suavizado por la herramienta. Bajo cada edificio se allana el terreno dentro de su huella para evitar que asome por el suelo.
- **Casas:** cada huella limpia se extruye y coloca sobre el punto más bajo de su perímetro. Altura: plantas × 2,8 m + 0,6 m. La geometría se fusiona por material; no hay una malla por casa. Las fachadas usan piedra o encalado PBR con variación determinista por huella, tejados de teja, zócalo de sillería, aleros con canecillos, ventanas y puertas instanciadas con marco/vidrio/carpintería, y balcones de madera con barandilla en una parte de las plantas altas. Las cubiertas se limitan explícitamente según planta, área y longitud de huella.
- **Calles:** las vías OSM se convierten en tres capas horizontales: base/acera clara, calzada oscura de empedrado y cantos de piedra. Las plazas cerradas se triangulan como superficie y reciben borde. Esta separación visual es deliberada para que la red se lea a pie aunque el terreno urbano tenga un color parecido.
- **Agua:** el Duero se deriva del trazado OSM de agua como una cinta ancha animada. En GX usa `Reflector`; sin GX usa una superficie translúcida.
- **Murallas:** solo se levantan los trazados OSM cuyo nombre contiene “muralla”, con almenas, puertas en pasos principales y colisión.
- **Singulares:** las huellas correspondientes se sacan del conjunto genérico para no duplicarlas.
  - Catedral: nave extruida sobre su huella, torre, tambor con ventanales, cúpula gallonada con escamas, linterna y torrecillas.
  - Castillo: recinto sobre su huella, muros almenados, torreones y torre principal sobre el espolón.
  - Puente de Piedra: polígono real OSM, tablero transitable, pretiles con colisión, 16 arcos, pilas y estribos macizos.
  - Iglesias románicas del radio: nave, cubierta, torre y ábside sencillo.

## Jugador y vuelo

Modo a pie:

- `WASD`/flechas + ratón con pointer lock.
- `Shift` corre.
- Ojos a 1,7 m, radio de colisión 0,38 m.
- Suelo sobre terreno o tablero del puente.
- Colisiones 2D contra huellas ya despejadas, murallas y pretiles.

Modo vuelo:

- `F` activa/desactiva.
- `WASD`/flechas siguen la mirada, incluida la vertical.
- `Espacio` sube.
- `C` baja; `Ctrl` también baja como alternativa, pero no es la tecla principal.
- `Shift` boost.
- Velocidad normal aproximada 10 m/s y boost 18 m/s, con aceleración/frenado suaves.
- Sin colisiones de edificios en vuelo; sí hay suelo mínimo y techo relativo.
- Al desactivar se busca suelo libre en anillos de hasta 48 m y se desciende de forma controlada antes de restaurar el modo a pie.
- En pantallas táctiles hay botón de vuelo y botones `▲`/`▼`; la mitad izquierda sigue siendo movimiento y la derecha mirada.

## GX

El interruptor `G` y el botón visible alternan:

- **GX ON:** sol bajo cálido con PCF suave, luz hemisférica fría, SSAO, MSAA ×4, bloom contenido, gradación cálida con viñeta, niebla ligera y agua reflectante con rizado.
- **GX OFF:** render base sin postproceso, sombras ni reflejo de agua para comparar plano vs GX.

El presupuesto era orientativo de 33 ms por fotograma. Las mediciones locales quedan muy por debajo; ver `INFORME.md`.

## Técnica y rendimiento

- Three.js `0.170.0` fijado por importmap desde jsDelivr.
- Sin bundler: módulos ES servidos directamente por GitHub Pages, con query de versión en los imports locales para evitar mezclas de caché tras publicar.
- Texturas PBR CC0 de Poly Haven en `texturas/`, optimizadas a 512 px por `tools/descargar_texturas.py`; ventanas y puertas usan texturas canvas específicas encima de esa base.
- Geometría fusionada con atributos de color y UV; ventanas, puertas, marcos, canecillos, balcones, farolas y árboles mediante instancing.
- Mundo de colisiones con hash espacial de 10 m.
- Medición por `window.ZAMORA.measureFrames()` con `gl.readPixels()` para esperar a la GPU.
- Verificación automatizada con `tools/medir.mjs` y `tools/verificar_vuelo_calles.mjs` usando Chrome real y Puppeteer.

## Riesgos y límites de diseño

- La planta y el trazado son reales y actuales; la apariencia medieval de fachadas, cubiertas, ventanas y mobiliario es procedural e inventada.
- Las fachadas no reproducen la arquitectura real edificio a edificio.
- No hay interiores.
- El despeje viario recorta datos catastrales para jugabilidad; no es un producto cartográfico/legal.
- `path`, `track` y `cycleway` no se despejan para evitar abrir corredores artificiales por ribera y huertas.
- La vegetación y el mobiliario urbano son esquemáticos e instanciados, no reproducciones individuales.
- El cauce MDT05/OSM es simplificado; la lámina de agua y los arcos aproximan la relación puente-río.
- La selección de murallas depende de los nombres OSM; otros `barrier=wall` modernos se descartan deliberadamente.

## Licencias y atribución

La atribución aparece visible en el HUD y está completa en `licencias.txt` y `webdatos/citas.txt`:

- Huellas y plantas: Dirección General del Catastro, transformadas.
- Calles, agua, murallas y lugares: © colaboradores de OpenStreetMap, ODbL 1.0, modificado; `mapa.json` derivado se ofrece con ODbL 1.0.
- Relieve: MDT05 IGN, CC BY 4.0 scne.es, transformado.
- PNOA: usada solo para comprobación, CC BY 4.0 scne.es; no se publica como textura.
- Texturas PBR: Poly Haven, CC0 1.0 Universal; detalle en `texturas/texturas.json`.
- Three.js 0.170.0: MIT.
