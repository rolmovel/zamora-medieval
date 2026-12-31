# Informe de verificación — catedral de Zamora en acuarela

Fecha de la iteración: 31 de diciembre de 2026.

## HECHO

- Cambiada la dirección artística de toda la escena a acuarela procedural:
  - papel cálido con fibra/grano;
  - lavados de pigmento con bordes orgánicos;
  - paleta desaturada de arenisca, yeso, teja, madera, oliva y azul-verde;
  - juntas y trazos irregulares tipo tinta en piedra, empedrado, teja, madera, escamas y vegetación;
  - postproceso GX con papel, floritura, viñeta irregular y contorno sepia suave;
  - cielo procedural pastel y agua con pinceladas, sin HDRI ni reflejo fotorrealista.
- Eliminado el uso runtime de las texturas PBR de la iteración anterior. Los archivos antiguos de Poly Haven permanecen archivados en `texturas/`, pero no se cargan.
- Recortada la escena a un cuadrante editorial de **350 × 350 m** centrado en la catedral:
  - X `-567.82` a `-217.82`;
  - Z `90.36` a `440.36`;
  - el terreno termina en borde de diorama.
- Mantenidas dentro del recorte la catedral con cimborrio, Plaza de la Catedral, Puerta del Obispo, Troncoso, murallas cercanas, castillo, San Isidoro y San Claudio.
- Rúa de los Francos queda fuera del cuadrante elegido y no se mantiene como recorrido objetivo. El Duero solo entra parcialmente por el extremo sur-sureste; el Puente de Piedra queda fuera.
- Nuevo spawn en la salida este de la catedral (`x=-348.75, z=251.8`), orientado hacia la plaza y con el personaje visible desde la carga.
- Sustituida la primera persona por tercera persona:
  - cámara suave detrás del personaje;
  - órbita con ratón/táctil;
  - distancia 4,7 m a pie y 6,2 m en vuelo;
  - colisión básica del boom contra edificios/muralla/terreno;
  - personaje gira hacia la dirección de movimiento.
- Añadido personaje medieval estilizado coherente con la acuarela: capa, capucha, túnica, extremidades y bastón. Animación procedural de pasos, brazos, rebote, capa y postura de vuelo.
- Mejorada la lectura de la catedral con contrafuertes, ventanales románicos instanciados, puerta este, torre, tambor, cimborrio gallonado, linterna y pináculos.
- Mantenido vuelo con `F`, subida con `Espacio`, bajada con `C`/`Ctrl`, boost con `Shift` y aterrizaje asistido.
- Mantenido `G`/botón GX con milisegundos medidos en HUD.
- Actualizados HUD y atribución visible: Catastro, OSM, IGN/scne.es y texturas procedurales.
- Reescritas las verificaciones automáticas para el nuevo cuadrante y la nueva cámara.

## Datos renderizados en el recorte

Medidos en la escena cargada:

- 301 huellas Catastro dentro del filtro.
- 296 casas genéricas renderizadas tras excluir monumentos/singulares.
- 149 vías recortadas y 765 segmentos/superficies visibles.
- 2 trazados de muralla medieval identificados por nombre OSM y 170 tramos construidos.
- 11 elementos singulares filtrados.
- Iglesias modeladas: San Isidoro y San Claudio de Olivares.
- 173 árboles y 87 farolas.
- 1.932 ventanas, 194 puertas y 178 balcones instanciados en casas.
- Relieve recortado a 4.900 vértices.

## PROBADO EN LOCAL

### `npm run verificar`

Chrome real local, viewport 960×540, GPU NVIDIA GTX 1650 SUPER:

- Resultado global: `ok=true`.
- Errores JavaScript: ninguno.
- Errores de consola: ninguno.
- Desplazamiento real al mantener `W` durante 0,5 s: **2,069 m**.
- Rutas reales muestreadas:
  - Calle del Troncoso, 30 puntos: **transitable**.
  - Acceso `living_street` de Plaza de la Catedral, 13 puntos: **transitable**.
  - Calle de la Puerta del Obispo, 38 puntos: **transitable**.
- Cámara de captura no bloqueada en la comprobación de vuelo.

### `npm run verificar:vuelo`

Chrome real local, teclas físicas sintetizadas por Puppeteer:

- `F` activa vuelo correctamente.
- Ascenso con `Espacio` durante 1,2 s: **+9,74 m**.
- Avance horizontal con `W` durante 0,8 s: **5,81 m**.
- Descenso con `C` durante 0,7 s: **-4,97 m**.
- Nueva pulsación de `F`: aterrizaje completo en suelo libre.
- Estado final: `flying=false`, `landing=false`.
- `cameraBlocked=false`.
- Errores JavaScript/consola: ninguno.

## Mediciones GX locales

Las cifras son milisegundos por frame medidos con `gl.readPixels()` en el PC indicado. No son una promesa universal de rendimiento.

| Vista | GX ON ms | GX OFF ms | Draw calls ON | Draw calls OFF |
|---|---:|---:|---:|---:|
| Salida catedral | 5,47 | 1,13 | 213 | 52 |
| Calle Troncoso | 4,34 | 0,99 | 199 | 46 |
| Vista general cuadrante | 4,23 | 2,69 | 241 | 81 |
| Plaza/cimborrio | 6,45 | 1,51 | 273 | 80 |
| Castillo/murallas | 4,15 | 1,54 | 219 | 51 |


## Verificación pública en GitHub Pages

URL verificada: `https://rolmovel.github.io/zamora-medieval/?live=86c48e8`, servida desde el commit runtime `86c48e8` en `master`. La verificación se hizo después de que GitHub Pages terminara la compilación (`status=built`).

### Navegación y rutas públicas

Chrome real contra la URL pública, viewport 960×540:

- Resultado global: `ok=true`.
- Errores JavaScript/consola: ninguno.
- Spawn público: `x=-348.75, z=251.8`, personaje visible y `cameraBlocked=false`.
- Desplazamiento real al mantener `W` durante 0,5 s: **2,134 m**.
- Calle del Troncoso, 30 puntos: **transitable**.
- Acceso `living_street` de Plaza de la Catedral, 13 puntos: **transitable**.
- Calle de la Puerta del Obispo, 38 puntos: **transitable**.

Además se abrió la URL en el navegador de vista previa a 1280×800: la escena cargó, el personaje apareció desde el primer frame visible en la salida/plaza, el HUD español y las atribuciones estaban presentes, no hubo entradas de consola y el HUD llegó a mostrar `GX=1 · 9.69 ms · 213 llamadas` en ese viewport.

### Vuelo público

Chrome real contra la URL pública, teclas sintetizadas por Puppeteer:

- `F` activa vuelo correctamente.
- Ascenso con `Espacio`: **+9,58 m**.
- Avance horizontal con `W`: **5,96 m**.
- Descenso con `C`: **-4,97 m**.
- Aterrizaje completo al pulsar de nuevo `F`.
- Estado final: `flying=false`, `landing=false`.
- `cameraBlocked=false`.
- Errores JavaScript/consola: ninguno.

### Mediciones GX públicas

Medición con `gl.readPixels()` contra la URL publicada; viewport 960×540, NVIDIA GTX 1650 SUPER:

| Vista | GX ON ms | GX OFF ms | Draw calls ON | Draw calls OFF |
|---|---:|---:|---:|---:|
| Salida catedral | 7,29 | 1,26 | 213 | 52 |
| Calle Troncoso | 5,53 | 2,03 | 199 | 46 |
| Vista general cuadrante | 4,48 | 1,41 | 241 | 81 |
| Plaza/cimborrio | 4,62 | 4,08 | 273 | 80 |
| Castillo/murallas | 4,04 | 1,65 | 219 | 51 |

Las capturas citadas abajo fueron regeneradas en esta ejecución pública. Los valores concretos oscilan con carga de GPU/red/composición del navegador; por eso se conservan los JSON completos.

## Capturas producidas

- `capturas/01_salida_catedral_gx1.png`: spawn de salida en tercera persona, GX ON.
- `capturas/01_salida_catedral_gx0.png`: mismo encuadre, GX OFF.
- `capturas/02_calle_troncoso_acuarela_gx1.png`: calle Troncoso, GX ON.
- `capturas/02_calle_troncoso_acuarela_gx0.png`: mismo encuadre, GX OFF.
- `capturas/03_vista_general_cuadrante_gx1.png`: vista general en vuelo del cuadrante, GX ON.
- `capturas/03_vista_general_cuadrante_gx0.png`: mismo encuadre, GX OFF.
- `capturas/04_plaza_catedral_cimborrio_gx1.png`: plaza y cimborrio.
- `capturas/05_castillo_murallas_gx1.png`: castillo/murallas.
- `capturas/06_vuelo_tercera_persona.png`: vuelo con personaje visible y cámara detrás.
- `capturas/mediciones.json`: datos completos de la ejecución de medición.
- `capturas/verificacion_vuelo_calles.json`: datos completos de vuelo/aterrizaje.

Las capturas `gx0` se tomaron sin teleportar de nuevo después de la captura `gx1`, conservando posición, orientación y encuadre salvo el propio cambio de HUD/estado GX.

## Verificación visual propia

Revisadas las capturas anteriores:

- El personaje se ve al cargar y no es una cápsula invisible.
- La cámara queda detrás y no atraviesa la fachada en el encuadre de salida.
- La catedral y el cimborrio se reconocen en la vista general/plaza.
- Troncoso se lee como calle transitable con empedrado, cantos, fachadas y vegetación en el mismo lenguaje.
- El conjunto ya no usa el contraste oscuro tipo shooter de la iteración PBR, aunque sigue siendo una simplificación ilustrada y no una acuarela pintada a mano.

## NO PROBADO / límites honestos

- No se ha probado en un móvil físico; los controles táctiles están implementados pero esta iteración no se ha validado en hardware táctil real.
- No se ha probado en Firefox, Safari ni hardware de gama baja.
- La animación es procedural básica. Es intencionadamente estilizada, pero no comparable a un modelo riggeado con animaciones capturadas.
- La colisión de cámara es básica y principalmente 2D. Reduce atravesar muros, pero no resuelve tejados, voladizos ni todos los casos de geometría vertical.
- En vuelo se atraviesan edificios intencionadamente; solo el aterrizaje busca suelo libre.
- La catedral es una interpretación procedural reconocible, no una reconstrucción arquitectónica exhaustiva.
- El recorte por centro de huella puede cortar edificios en el borde del diorama.
- El Duero aparece solo parcialmente; no hay Puente de Piedra en esta iteración.
- La plaza peatonal cerrada se usa como superficie visual, pero la prueba de transitabilidad se hace en accesos/ejes y no exige que cada punto del perímetro pegado a fachada sea caminable.
- Las mediciones dependen de este PC, viewport 960×540 y Chrome headless con GPU NVIDIA. La medición de 9,69 ms en vista previa usa además viewport 1280×800 y no es comparable directamente con la tabla de 960×540.
