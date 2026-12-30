# Zamora medieval con datos reales

## Concepto

Reconstrucción navegable en primera persona del casco de Zamora a partir de la planta real actual, reinterpretada visualmente como una ciudad medieval. El objetivo no es una maqueta histórica exacta año por año, sino que el jugador reconozca Zamora por su territorio y sus hitos: el Duero, el Puente de Piedra, la catedral con su cimborrio gallonado, el castillo, las murallas y el tejido estrecho del casco.

La versión anterior procedural queda sustituida en la misma URL pública.

## Datos y área

Comando usado para regenerar los datos:

```bash
python -X utf8 mapa_real.py 41.5015 -5.7500 750 datos_zamora 1950
```

Centro: `41.5015, -5.7500`. Radio: `750 m`. Este área cubre catedral, castillo, Puente de Piedra, el cauce del Duero, el casco histórico y Plaza Mayor, además de parte del ensanche. Se eligió ese centro y radio para no cortar el puente ni dejar fuera el frente monumental occidental.

La ejecución con año de corte `1950` descarga también los años de construcción del Catastro. Las huellas marcadas como posteriores a 1950 se limitan a 3 plantas; las no modernas se limitan a 4. El vestido de época se aplica a todas por igual.

Datos publicados en la web:

- `webdatos/mapa.json`: casas, calles, agua, murallas, zonas verdes, singulares y lugares OSM.
- `webdatos/relieve.json`: rejilla MDT05 comprimida.
- `webdatos/citas.txt`: atribuciones.

Los datos pesados de trabajo (`datos_zamora/mdt.tif`, GML del Catastro, OSM crudo y ortofoto PNOA) quedan fuera de Git y del despliegue mediante `.gitignore`.

Cifras cargadas:

- 9.696 huellas de edificios Catastro; 8.043 renderizadas tras excluir singulares y solapes del puente.
- 9.690 huellas con año; 6.448 marcadas como posteriores a 1950; 1.837 fueron efectivamente rebajadas por superar 3 plantas.
- 1.533 vías OSM, convertidas en 10.432 segmentos de calle.
- 1.568 trazados OSM etiquetados como muro; 11 corresponden a murallas identificadas por nombre y producen 540 tramos.
- 11 elementos de agua, 47 singulares y 199 zonas verdes.
- Relieve: cota de referencia 648,24 m; rango relativo de -28,24 a +10,10 m sobre una rejilla de 301×301 vértices (paso 5 m).

## Construcción

- **Relieve:** `relieve.json` se decodifica en `js/terreno.js`; la malla sigue el MDT05 suavizado por la herramienta. Bajo cada edificio se allana el terreno dentro de su huella para evitar que asome por el suelo.
- **Casas:** cada huella Catastro se limpia, extruye y coloca sobre el punto más bajo de su perímetro. Altura: plantas × 2,8 m + 0,6 m. La geometría se fusiona por material; no hay una malla por casa. Las fachadas usan piedra, encalado o entramado con variación determinista por huella, tejados inclinados, ventanas y puertas instanciadas. Las cubiertas se limitan explícitamente según planta, área y longitud de huella (máximo 1,25 m en huellas grandes o muy alargadas) para evitar planos de teja desproporcionados.
- **Calles:** las vías OSM se convierten en bandas de empedrado/tierra sobre el relieve. Las plazas cerradas se triangulan cuando su geometría es válida.
- **Agua:** el Duero se deriva del trazado OSM de agua como una cinta ancha animada. En GX usa `Reflector`; sin GX usa una superficie translúcida.
- **Murallas:** solo se levantan los trazados OSM cuyo nombre contiene “muralla”, con almenas, puertas en pasos principales y colisión.
- **Singulares:** las huellas correspondientes se sacan del conjunto genérico para no duplicarlas.
  - Catedral: nave extruida sobre su huella, torre, tambor con ventanales, cúpula gallonada con escamas, linterna y torrecillas.
  - Castillo: recinto sobre su huella, muros almenados, torreones y torre principal sobre el espolón.
  - Puente de Piedra: polígono real OSM, tablero transitable, pretiles con colisión, 16 arcos, pilas y estribos macizos.
  - Iglesias románicas del radio: se modelan con nave, cubierta, torre y ábside sencillo.
- **Jugador:** WASD + ratón con pointer lock, Shift para correr, ojos a 1,7 m, terreno/puente como suelo y colisiones 2D contra huellas, murallas y pretiles.

## GX

El interruptor `G` y el botón visible alternan:

- **GX ON:** sombras suaves, SSAO, bloom, gradación de color, niebla y agua reflectante.
- **GX OFF:** render base sin postproceso ni reflejo de agua.

El presupuesto era orientativo de 33 ms por fotograma. Las mediciones locales quedan muy por debajo; ver `INFORME.md`.

## Técnica y rendimiento

- Three.js `0.170.0` fijado por importmap desde jsDelivr.
- Sin bundler: módulos ES servidos directamente por GitHub Pages.
- Texturas PBR procedurales horneadas en canvas (`js/materiales.js`); no se publica la ortofoto como textura.
- Geometría fusionada con atributos de color y UV; ventanas/puertas mediante instancing.
- Mundo de colisiones con hash espacial de 10 m.
- Medición por `window.ZAMORA.measureFrames()` con `gl.readPixels()` para esperar a la GPU.

## Riesgos y límites de diseño

- La planta y el trazado son reales y actuales; la apariencia medieval de fachadas, cubiertas, ventanas y mobiliario es procedural e inventada.
- Las fachadas no reproducen la arquitectura real edificio a edificio.
- No hay interiores.
- La vegetación sigue siendo esquemática, aunque la ribera y las huertas usan tonos verdes/oliváceos diferenciados del casco.
- El cauce MDT05/OSM es simplificado; la lámina de agua y los arcos aproximan la relación puente-río.
- La selección de murallas depende de los nombres OSM; otros `barrier=wall` modernos se descartan deliberadamente.

## Licencias y atribución

La atribución aparece visible en el HUD y está completa en `licencias.txt` y `webdatos/citas.txt`:

- Huellas y plantas: Dirección General del Catastro, transformadas.
- Calles, agua, murallas y lugares: © colaboradores de OpenStreetMap, ODbL 1.0, modificado; `mapa.json` derivado se ofrece con ODbL 1.0.
- Relieve: MDT05 IGN, CC BY 4.0 scne.es, transformado.
- PNOA: usada solo para comprobación, CC BY 4.0 scne.es; no se publica como textura.
- Three.js 0.170.0: MIT.
