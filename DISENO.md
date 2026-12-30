# DISENO.md — Zamora medieval

## Concepto

Un paseo jugable en primera persona, de 3-5 minutos, desde la margen sur del Duero hasta la catedral de Zamora: cruzar el Puente de Piedra, entrar por la muralla y subir por el casco antiguo hasta contemplar el cimborrio gallonado.

- Género: escenario recorrible / prototipo de aventura contemplativa.
- Público: jugadores de PC interesados en patrimonio y exploración.
- Plataforma: navegador web estático, Three.js.
- Duración del trozo: 3-5 minutos.
- Lo distinto: una silueta reconocible de Zamora construida proceduralmente, con recorrido guiado y comparación técnica GX on/off.

## Jugar

El jugador anda con WASD, mira con ratón tras pulsar la pantalla (pointer lock), corre con Shift y alterna GX con G o el botón superior. En pantalla hay siempre un único objetivo:

1. Cruza el Puente de Piedra.
2. Entra por la puerta de la muralla.
3. Sube por la calle empedrada.
4. Llega a la plaza de la catedral.
5. Acércate al cimborrio.

No hay inventario, enemigos, fabricación, economía ni multijugador. No hace falta botón «Usar» porque no hay acciones contextuales.

## Biblia visual

Concepto: tarde cálida de piedra dorada sobre el Duero, ciudad alta, compacta y defensiva.

Referencias públicas principales: RomanicoZamora y fichas turísticas/monumentales de la catedral, castillo y Puente de Piedra. Las fotos sirven solo como referencia de silueta/disposición; no se copian ni publican imágenes ajenas.

Paleta:

- Arenisca dorada Zamora: `#b98f55`, sombras `#6f5438`.
- Teja cerámica: `#9f4630` y `#c5653f`.
- Madera envejecida: `#5a351f`.
- Empedrado: grises cálidos `#777066`, `#4f4a43`.
- Duero: verde azulado profundo con reflejo de cielo.
- Cielo: azul cenital frío ahorquillado hacia horizonte ámbar.

Materiales: piedra arenisca granular, sillería oscura defensiva, teja con filas, madera con vetas, empedrado irregular, tierra/hierba. Todos son MeshStandardMaterial PBR con mapas de color, normal y rugosidad horneados proceduralmente al arrancar; cada material mezcla dos escalas de ruido para evitar repetición.

Luz: sol bajo de tarde, cálido y direccional; sombras frías, niebla azulada de distancia y entorno procedural PMREM. La luz guía hacia el norte: puente, puerta, calle y cimborrio.

Arquitectura: edificios fieles en silueta, no copia arqueológica piedra a piedra. Catedral con tambor de 16 ventanas, cúpula gallonada con escamas, cupulines y Torre del Salvador alta; murallas con cubos semicirculares y almenas; castillo romboidal con torres poligonales y foso seco; puente largo de arcos apuntados y tajamares triangulares.

Vegetación: chopos y hierba de ribera, poca vegetación dentro de la muralla.

Interfaz: texto superior legible, pequeño panel de controles y estado GX. Nada tapa el centro de la imagen.

Efectos GX=1: SSAO, bloom selectivo, gradación/viñeta, reflejo planar del agua, haces volumétricos suaves y polvo. GX=0: render base directo, agua simple sin reflejo caro ni volumétrica.

Forma de moverse: primera persona, cápsula simple contra cajas/segmentos/cilindros, altura por terreno o tablero del puente.

Lo que NO aparece: tráfico moderno, turistas, carteles, vehículos, antenas, mobiliario urbano actual, personajes, combate, interfaz de inventario, mini-mapa, cielo nocturno, lluvia, océano FFT, vóxeles, multitudes ni física avanzada.

## Zona y recorrido

Zona acotada de unos 240 x 200 m: el Duero cruza de oeste a este al sur; el Puente de Piedra une la orilla sur con la puerta de la muralla; el casco sube en loma hacia el norte; la catedral está en el extremo alto este y el castillo en el extremo alto oeste. La disposición es reconocible, comprimida para que el paseo dure minutos y no kilómetros.

## Técnica y presupuesto

- Three.js `0.170.0` fijado, módulos desde CDN jsDelivr.
- Página estática: `index.html` + `js/`; servidor `python -m http.server`.
- Sin Unity. Blender no se usa porque no se asume instalado y la geometría procedural basta para el trozo.
- Terreno: loma procedural con ruido de semilla fija; no se usa IGN MDT05 para evitar dependencia de descarga/procesado y mantener la zona comprimida.
- Interruptor global `GX={v:1}`; G/botón alternan postprocesado y efectos caros.
- Instancing para almenas, tejas de cumbrera, árboles, guijarros y hierba.
- Resolución de medición: 960 x 540, devicePixelRatio 1.
- Presupuesto objetivo: <=33 ms/fotograma en este PC; idealmente <200 dibujos y <250k triángulos. Se medirá serializando varios renders con `gl.readPixels` para esperar a GPU; el INFORME distinguirá lo que mide exactamente.

## Riesgos

1. SSAO + bloom + reflejo superan 33 ms: se comprueba pronto a 960 x 540 y se reducen resoluciones/radios.
2. El CDN o el navegador headless fallan: se prueba con carga real y Puppeteer/Chrome local; si bloquea, se reporta el error exacto.
3. Colisiones simples dejan pasar por puertas estrechas o esquinas: se recorre la ruta puente-catedral con posiciones de prueba y se ajustan colisionadores.

## Ficha de recursos principales

| nombre | para qué sirve | referencia pública | medidas aprox. en escena | triángulos | colisión | origen/licencia | estado |
|---|---|---:|---:|---:|---|---|---|
| puente_piedra | cruce inicial y vista del río | RomanicoZamora/Turismo Zamora: 16 arcos apuntados, tajamares triangulares; longitud real citada 180-280 m | 78 m comprimidos, 9 arcos, ancho 6,5 m | medio | tablero y pretil | geometría procedural propia, CC0 del proyecto | construido; nota en INFORME.md |
| catedral_zamora | hito visual y final del recorrido | RomanicoZamora: cimborrio gallonado con escamas, tambor de 16 ventanas; Torre del Salvador 45 m | iglesia 28 x 24 m, torre 32 m comprimida, cimborrio 12 m | medio-alto | cajas/cilindros | geometría procedural propia, CC0 del proyecto | construido; nota en INFORME.md |
| muralla_zamora | límite, puerta y lectura defensiva | murallas medievales de Zamora, cubos semicirculares | recinto comprimido 116 x 74 m, altura 7 m | medio | segmentos | geometría procedural propia, CC0 del proyecto | construido; nota en INFORME.md |
| castillo_zamora | hito oeste y contrapeso compositivo | RomanicoZamora/JCYL: planta romboidal, torres pentagonales/heptagonal, foso seco | rombo 42 x 38 m, torre 17 m | medio | segmentos/círculos | geometría procedural propia, CC0 del proyecto | construido; nota en INFORME.md |
| casco_cano | recorrido y escala humana | casas tradicionales de piedra y teja del casco antiguo | casas 6-11 m ancho, 4-7 m alto | bajo-medio | cajas | geometría procedural propia, CC0 del proyecto | construido; nota en INFORME.md |
| rio_duero | separación sur/norte y reflejo | Duero a su paso por Zamora | lámina 260 x 42 m | bajo | bloqueo por profundidad | shader/geometría propios, CC0 del proyecto | construido; nota en INFORME.md |

## Notas iniciales

Sin notas todavía: la skill exige puntuar mirando capturas reales y ms medidos. Las notas 1-10 y defectos concretos quedarán en `INFORME.md`.
