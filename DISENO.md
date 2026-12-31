# Zamora medieval — catedral en acuarela

## Concepto de esta iteración

Reconstrucción navegable del entorno monumental de la catedral de Zamora usando la planta territorial real actual, reinterpretada como una **ilustración de acuarela jugable**. No pretende ser una maqueta histórica exacta de una fecha concreta ni una reproducción arquitectónica casa por casa. Pretende que el jugador reconozca el lugar por la catedral y su cimborrio, la plaza, Troncoso, la muralla, el castillo, la ruptura del terreno hacia el Duero y el tejido estrecho del casco.

La iteración anterior cubría toda la ciudad con acabado PBR. Esta versión reduce deliberadamente el área y cambia la dirección artística: menos extensión, más concentración visual y una lectura de papel, pigmento y tinta.

## Recorte geográfico

Cuadrante elegido: **350 × 350 m**, centrado en la catedral (`-392.82, 265.36` en las coordenadas locales derivadas de la proyección del mapa):

- X: `-567.82` a `-217.82`.
- Z: `90.36` a `440.36`.
- Lado exacto: 350 m.

Entra:

- Catedral y Plaza de la Catedral.
- Puerta del Obispo y Calle del Corral de Campanas.
- Calle del Troncoso hasta el borde este del cuadrante.
- Castillo, aunque muy pegado al borde oeste.
- Murallas próximas, San Isidoro, San Claudio de Olivares y tejido del casco alrededor.
- El extremo del valle/cauce del Duero en la esquina sur-sureste; el río solo entra parcialmente en el recorte.

No entra:

- Rúa de los Francos completa: su trazado principal queda fuera al este. Por eso no se mantiene como objetivo de esta iteración.
- Puente de Piedra ni casco completo. El puente queda fuera del recorte y ya no se modela.
- El resto de la ciudad. El terreno termina en un borde vertical tipo diorama para hacer explícito el recorte en vez de simular una ciudad infinita.

Los datos base no se regeneran en el navegador: `js/terreno.js` recorta la rejilla MDT ya descargada y filtra/recorta las capas de `webdatos/mapa.json`. Las vías abiertas se recortan contra el rectángulo; las plazas peatonales cerradas que intersectan se conservan como superficie. Las huellas catastrales entran si su centro cae dentro del cuadrante, por lo que el borde es una decisión editorial de diorama, no una parcelación exacta.

Cifras actuales dentro del cuadrante:

- 301 huellas Catastro de entrada; 296 casas genéricas renderizadas tras separar monumentos/singulares.
- 149 vías recortadas, convertidas en 765 segmentos o superficies de calle.
- 2 trazados OSM identificados como muralla, convertidos en 170 tramos.
- 11 elementos singulares dentro del filtro; se modelan San Isidoro y San Claudio además de catedral y castillo.
- 173 árboles y 87 farolas instanciados.
- Relieve recortado: 70 × 70 celdas, 4.900 vértices, paso 5 m.

## Dirección artística: acuarela

El objetivo visual no es fotorealismo. La escena usa un mismo lenguaje en terreno, fachadas, cubiertas, vegetación, agua, cielo y personaje:

1. **Papel:** las texturas procedurales parten de una base cálida de papel con fibra y grano fino.
2. **Pigmento:** cada material aplica lavados translúcidos con manchas orgánicas, acumulación irregular y paleta cálida desaturada: arenisca, yeso, teja apagada, madera parda, verde oliva y azul-verde grisáceo para agua/cielo.
3. **Bordes irregulares:** piedra, empedrado, teja, escamas, madera y vegetación llevan juntas o trazos temblorosos dibujados en canvas, no mapas normales ni rugosidad PBR.
4. **Tinta suave:** el postproceso GX calcula un contorno luminoso moderado y lo mezcla con tinta sepia. Se evita el contorno negro de cómic para que siga pareciendo una ilustración.
5. **Postproceso papel:** grano, florituras, viñeta irregular y ligera desaturación cálida. GX OFF muestra el render base, que conserva las texturas acuarela pero no ese tratamiento final.
6. **Cielo:** gradiente pastel azul-grisáceo y horizonte cálido con lavado/noise procedural, sin fotografía ni HDRI.
7. **Agua:** lámina de color con pinceladas/ondas suaves. Se eliminó el `Reflector` fotorrealista de la iteración anterior.

Las texturas se generan en canvas en `js/materiales.js` durante la carga. Los archivos PBR antiguos de `texturas/` permanecen en el repositorio por trazabilidad de versiones previas, pero **no se usan en esta iteración**.

## Construcción del mundo

- **Terreno:** MDT05 recortado. Bajo los edificios se allana la huella para evitar intersecciones. El borde del recorte termina en una lámina vertical cálida, como una maqueta de papel.
- **Calles:** tres capas —base/acera, calzada de empedrado y cantos— siguiendo los ejes OSM recortados. Las plazas cerradas se triangulan como superficie.
- **Casas:** huellas catastrales ya despejadas contra calles en la fase de datos; extrusión por plantas, zócalo, imposta, aleros, tejados, ventanas/puertas/balcones instanciados y variación determinista de pigmento.
- **Catedral:** huella catastral extruida, torre, tambor con ventanales, cimborrio gallonado con escamas, linterna, pináculos, contrafuertes automáticos, ventanales románicos instanciados y puerta este orientada a la plaza.
- **Castillo:** recinto sobre su huella, muros almenados, torreones y torre principal.
- **Murallas:** solo trazados OSM cuyo nombre contiene “muralla”, con almenas y colisión.
- **Iglesias:** naves, cubierta, torre y ábside sencillos sobre las huellas singulares que entran.
- **Vegetación y farolas:** instanciadas en zonas verdes/calles dentro del cuadrante, con la misma paleta desaturada.

## Spawn, personaje y cámara

Punto de aparición: `x=-348.75, z=251.8`, frente a la salida este de la catedral y mirando hacia la plaza. Es una posición de juego ligeramente separada del muro para que la cámara trasera no arranque pegada a la fachada; sigue estando en el área inmediata de la puerta.

Personaje:

- Siempre visible a pie y en vuelo.
- Figura medieval estilizada, deliberadamente no realista: túnica, capa con caída, capucha, botas, brazos, piernas y bastón.
- Animación procedural básica: balanceo de piernas y brazos al caminar, rebote vertical, oscilación de capa, orientación suave hacia la dirección real de movimiento y postura recogida en vuelo/aterrizaje.
- No usa huesos ni modelo externo; es coherente con la acuarela y evita el “muñeco rígido” fotorrealista.

Cámara:

- Tercera persona detrás del personaje.
- El ratón con pointer lock orbita en yaw/pitch; en táctil la mitad derecha orbita.
- Distancia normal 4,7 m; 6,2 m en vuelo.
- Suavizado temporal de posición y objetivo.
- Colisión básica: muestrea el boom en XZ contra huellas/murallas y terreno, acortando la distancia para no meterse dentro de muros. No es un raycast vertical completo contra tejados/arcos.

## Controles exactos

A pie:

- `WASD` o flechas: andar.
- `Shift`: correr.
- Clic en el canvas: capturar ratón.
- Ratón: orbitar alrededor del personaje.
- Táctil: mitad izquierda para andar, mitad derecha para orbitar.

Vuelo:

- `F`: activar vuelo; otra vez para iniciar aterrizaje.
- En vuelo, `WASD`/flechas siguen la mirada, incluida la vertical.
- `Espacio`: subir.
- `C`: bajar; `Ctrl` también baja como alternativa.
- `Shift`: boost.
- En vuelo la cámara también queda detrás del personaje.
- El vuelo no colisiona con edificios; el aterrizaje busca suelo libre y devuelve el modo a pie.
- En táctil aparecen botones `▲`/`▼`.

GX:

- `G` o botón: GX ON/OFF.
- El HUD muestra el estado y una medición en milisegundos.

## GX

- **GX ON:** sombras PCF, niebla cálida, SSAO, MSAA en composer, bloom suave, granulado/papel/contorno de tinta/viñeta y mayor rizado visible del agua.
- **GX OFF:** render directo sin composer, sombras ni tratamiento de papel final. Las texturas procedurales de acuarela siguen presentes, así que la comparación es de iluminación/postproceso y no de otro estilo artístico distinto.

## Técnica y rendimiento

- Three.js `0.170.0` fijado por importmap desde jsDelivr.
- Sin bundler: módulos ES servidos directamente por GitHub Pages.
- Imports locales con query de versión para reducir mezclas de caché.
- Geometría fusionada por material y uso intensivo de instancing.
- Colisiones peatonales 2D en hash espacial de 10 m.
- Medición con `gl.readPixels()` para espe
- Medición con `gl.readPixels()` para esperar GPU en `window.ZAMORA.measureFrames()`.
- Verificación automática en Chrome real con `tools/medir.mjs` y `tools/verificar_vuelo_calles.mjs`.

## Riesgos y límites de diseño

- La planta y la red son reales y actuales; el vestido medieval y la arquitectura de cada casa son interpretación procedural.
- La catedral es reconocible por masa, puerta, torre y cimborrio, pero no reproduce toda su arqueología ni ornamentación real.
- El castillo queda dentro, pero cerca del borde oeste; parte del contexto exterior queda deliberadamente cortado.
- No hay interiores.
- El vuelo atraviesa edificios intencionadamente.
- La colisión de cámara es básica y 2D; puede acortar demasiado en calles estrechas o no resolver voladizos/tejados.
- La animación es procedural simple, no una animación esquelética capturada.
- El cuadrante usa datos reales, pero el recorte de huellas por centro puede cortar edificios limítrofos de forma editorial.
- El Duero solo entra parcialmente en el extremo sur-sureste; no se intenta meter el puente porque rompería el límite de 350 m.

## Licencias y atribución

La atribución visible aparece en el HUD y está completa en `licencias.txt` y `webdatos/citas.txt`:

- Huellas y plantas: Dirección General del Catastro, transformadas.
- Calles, agua, murallas y lugares: © colaboradores de OpenStreetMap, ODbL 1.0, modificado.
- Relieve: MDT05 IGN, CC BY 4.0 scne.es, transformado.
- PNOA: solo comprobación territorial, CC BY 4.0 scne.es; no se publica como textura.
- Texturas de esta iteración: procedurales en canvas, generadas para esta obra.
- Texturas PBR antiguas de Poly Haven: permanecen archivadas en `texturas/` pero no se usan; ver `texturas/texturas.json`.
- Three.js 0.170.0: MIT.
