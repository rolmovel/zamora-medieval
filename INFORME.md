# INFORME.md — Zamora medieval, trozo jugable

Fecha de la verificación final: 2026-12-30. Estado: **entrega local verificada y publicada en GitHub Pages** con autorización expresa del encargo.

## 1. Qué se construyó

Un escenario recorrible en primera persona de la Zamora medieval comprimida a una zona de unos 240 x 200 m:

- Puente de Piedra procedural sobre el Duero, con arcos apuntados, pretiles, empedrado y tajamares triangulares.
- Río Duero con lámina de agua, ondas procedurales y reflejo planar cuando GX está activado.
- Muralla con cubos semicirculares, almenas instanciadas y puerta sur transitable con batientes abiertos.
- Casco antiguo con calle empedrada en cuesta, casas de piedra/yeso, tejados de teja, esquinales, puertas y ventanas.
- Iglesia románica menor con ábside semicircular.
- Catedral con nave, crucero, tambor de 16 ventanas, cúpula gallonada con textura procedural de escamas, cupulines, portada y Torre del Salvador.
- Castillo de planta romboidal con torres poligonales, torre del homenaje, almenas y banda de foso seco que sigue el terreno.
- Loma procedural de semilla fija sobre el río. No se usó IGN MDT05, decisión ya indicada en `DISENO.md`.
- Vegetación de ribera, hierba, guijarros, almenas, tajamares y tejas de cumbrera mediante `InstancedMesh`.
- Cielo procedural visible + entorno PMREM, sol direccional cálido, sombras PCFSoft y niebla de distancia.
- Materiales PBR `MeshStandardMaterial` con color/normal/rugosidad horneados en canvas al arrancar. Piedra, teja, madera, empedrado, tierra y escamas se distinguen con la misma luz.
- Movimiento WASD + ratón con pointer lock, Shift para correr, soporte táctil básico y colisión de cápsula circular contra cajas/cilindros/segmentos.
- Objetivo lineal siempre en pantalla: puente → puerta → calle → plaza → cimborrio.
- Interruptor global `GX={v:1}` con tecla G o botón. GX=1 usa SSAO, bloom, gradación/viñeta, reflejo planar, haces volumétricos suaves y polvo; GX=0 renderiza directo la imagen base y oculta los efectos caros.

No se usó Blender ni Unity. Todo el contenido visible es procedural en JavaScript/Three.js.

## 2. Cómo servirlo

Desde la carpeta del proyecto:

```bash
python -m http.server 8123 --bind 127.0.0.1
```

Abrir:

```text
http://127.0.0.1:8123/index.html
```

No hace falta instalar nada para jugar; `node_modules` solo se usa para repetir la verificación automática con:

```bash
npm run verificar
```

## 2bis. Publicación

- Repositorio público: <https://github.com/rolmovel/zamora-medieval>
- URL pública GitHub Pages: <https://rolmovel.github.io/zamora-medieval/>
- Pages activado desde rama `master`, raíz `/`.
- Último despliegue comprobado en la verificación local inicial: commit `468c05a17f62a32ea18152982655f3ac4024c99b`, estado `built` antes de añadir esta nota de publicación.
- Comprobación pública en vivo antes de actualizar este documento: HTTP **200** y `window.ZAMORA.info().ready === true` en navegador, sin errores en `errors`.


## 3. Verificación en vivo realizada

Navegador real usado: `C:/Program Files/Google/Chrome/Application/chrome.exe`, headless, viewport **960 x 540**, `deviceScaleFactor=1`.

GPU reportada por WebGL:

```text
ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 SUPER (0x00002187) Direct3D11 vs_5_0 ps_5_0, D3D11)
```

Resultados comprobados en la ejecución final:

- La página **cargó y renderizó** correctamente.
- `window.ZAMORA.info().errors`: **vacío**.
- Mensajes de consola capturados: **ninguno** (sin errores y sin warnings en la pasada final).
- Entrada real de teclado: al mantener W durante 0,5 s, el jugador se desplazó **2,187 m** sobre el puente.
- Recorrido puente → puerta → calle → plaza/catedral: **superado**.
- GX on/off alterna y la diferencia se ve en las capturas: cambian SSAO/contacto, bloom/gradación, cielo percibido, volumétrica y reflejo del agua.

### Matiz honesto sobre la prueba de recorrido

La ruta completa se verificó con una simulación síncrona a 60 pasos/s que usa exactamente `Jugador.update`, la misma cápsula y los mismos colisionadores del juego. No fue una partida manual humana de 5 minutos. Todas las piernas llegaron a su waypoint:

| tramo | resultado | tiempo simulado |
|---|---:|---:|
| inicio puente → antes de la puerta | ok | 16,23 s |
| antes de la puerta → dentro de muralla | ok | 2,85 s |
| puerta → tramo bajo de calle | ok | 3,13 s |
| tramo bajo → tramo medio | ok | 3,63 s |
| tramo medio → subida alta | ok | 2,78 s |
| subida alta → entrada de plaza | ok | 1,28 s |
| entrada de plaza → punto de cimborrio | ok | 1,88 s |

Total aproximado del trayecto simulado: **31,78 s** sin detenerse a mirar. Además se comprobó desplazamiento con evento real de teclado, como se indica arriba.

## 4. Capturas guardadas

Seis sitios fijos con GX=1 y tres de ellos también con GX=0:

| sitio | captura |
|---|---|
| Puente mirando a la catedral GX=1 | `capturas/01_puente_catedral_gx1.png` |
| Puente mirando a la catedral GX=0 | `capturas/01_puente_catedral_gx0.png` |
| Calle del casco GX=1 | `capturas/02_calle_casco_gx1.png` |
| Calle del casco GX=0 | `capturas/02_calle_casco_gx0.png` |
| Puerta de muralla GX=1 | `capturas/03_puerta_muralla_gx1.png` |
| Puerta de muralla GX=0 | `capturas/03_puerta_muralla_gx0.png` |
| Castillo GX=1 | `capturas/04_castillo_gx1.png` |
| Plaza y catedral GX=1 | `capturas/05_plaza_catedral_gx1.png` |
| Duero y arcos GX=1 | `capturas/06_rio_duero_gx1.png` |

Los datos completos están en `capturas/mediciones.json`.

## 5. Medición de milisegundos

Método exacto implementado en `window.ZAMORA.measureFrames(18, 6)`:

1. Se pintan 6 fotogramas de calentamiento.
2. Se miden 18 renders consecutivos con `performance.now()`.
3. Después de cada render se ejecuta `gl.readPixels` de 1 x 1 píxel para obligar a esperar a la GPU/cola de comandos WebGL.
4. Se reportan media, mediana, mínimo y máximo.

Esto **incluye CPU JS + serialización/espera de GPU**, pero no es un framerate de VSYNC ni una medición aislada pura de GPU. Tampoco incluye compositor del sistema. La tabla usa media/mediana en ms por fotograma.

Los draw calls y triángulos de `renderer.info` están contados con `renderer.info.autoReset=false` durante **todo el fotograma serializado**. Por tanto incluyen pases de sombras y, con GX=1, también reflejo planar, SSAO y postprocesado; no son solo draw calls de la cámara principal.

| sitio fijo | GX=1 media/mediana | GX=0 media/mediana | coste GX aprox. | llamadas GX1/GX0 | triángulos GX1/GX0 |
|---|---:|---:|---:|---:|---:|
| puente_catedral | **8,27 / 8,4 ms** | **2,74 / 2,6 ms** | +5,53 ms | 1992 / 619 | 403.866 / 124.048 |
| calle_casco | **6,27 / 5,6 ms** | **2,42 / 2,4 ms** | +3,85 ms | 1203 / 435 | 387.096 / 119.987 |
| puerta_muralla | **8,23 / 7,8 ms** | **2,69 / 2,6 ms** | +5,54 ms | 1934 / 607 | 401.970 / 123.664 |
| castillo | **5,28 / 4,9 ms** | **2,28 / 2,2 ms** | +3,00 ms | 972 / 414 | 363.674 / 116.906 |
| plaza_catedral | **5,84 / 5,3 ms** | **3,05 / 3,1 ms** | +2,79 ms | 920 / 405 | 369.388 / 119.587 |
| rio_duero | **7,25 / 7,1 ms** | **2,78 / 2,6 ms** | +4,47 ms | 1872 / 589 | 401.306 / 123.408 |

Peores máximos puntuales medidos: 12,5 ms en puerta con GX=1; 5,3 ms en plaza con GX=0. Todos los sitios quedan muy por debajo del presupuesto de **33 ms/fotograma** en este PC y resolución.

Observación de rendimiento: el recuento total de llamadas es alto porque el reflejo y las sombras vuelven a dibujar parte de la escena. La imagen final sigue fluida en esta GPU, pero en equipos más débiles el primer ajuste debería ser reducir resolución del reflejo/SSAO y limitar sombras de piezas pequeñas.

## 6. Notas 1-10 por escena

Escala usada: 10 excelente, 8 bueno, 7 suficiente para este trozo procedural, 6 exigiría corrección antes de seguir. No se puntúa lo no visto.

Abreviaturas: DA dirección artística, C composición, M modelado, T texturas, Ma materiales, L luz, IF imagen final, R rendimiento.

| escena | DA | C | M | T | Ma | L | IF | R |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| puente_catedral | 8 | 8 | 7 | 7 | 7 | 8 | 8 | 10 |
| calle_casco | 7 | 7 | 7 | 7 | 7 | 8 | 7 | 10 |
| puerta_muralla | 8 | 8 | 7 | 7 | 7 | 8 | 8 | 10 |
| castillo | 7 | 8 | 7 | 7 | 7 | 8 | 8 | 10 |
| plaza_catedral | 8 | 8 | 7 | 7 | 7 | 8 | 8 | 10 |
| rio_duero | 8 | 8 | 7 | 7 | 8 | 8 | 8 | 10 |

### Defectos concretos observados que quedan dentro del nivel 7

- **Empedrado:** las juntas aún son algo oscuras y los cantos grandes en primer plano; se corrigió desde una versión peor de lunares/polvosidad, pero una versión final debería variar tamaño y desgastar las juntas.
- **Árboles:** copas procedurales agrupadas, reconocibles pero low-poly y demasiado redondas para un acabado realista.
- **Casas:** ya tienen esquinales, zócalos y ventanas; aun así son bloques simples y repetitivos si se miran de cerca.
- **Catedral:** la silueta y el cimborrio son reconocibles, pero portada, frontones y arquillos están simplificados; no es una reproducción arqueológica.
- **Castillo:** la vista fija es elevada para poder leer la planta; a pie de calle la muralla oculta buena parte del rombo.
- **Volumétrica:** deliberadamente suave para no ensuciar el cielo; se nota menos que el reflejo o el cambio de gradación.
- **Colisión:** cápsula 2D suficiente para el recorrido; no hay respuesta vertical compleja ni pendientes físicas reales.

### Defectos encontrados durante la inspección y corregidos antes de entregar

- Foso del castillo inicialmente flotaba por una transformación incorrecta → sustituido por banda que sigue el terreno.
- UVs de cajas deformaban la piedra y el puente → UV por cara según ejes principales y capa de empedrado independiente.
- Calle/plaza quedaban invertidas o tapadas por el terreno → corregido orden de triángulos, alzado y transición de tierra.
- La puerta parecía cerrada por un arco negro → sustituido por batientes abiertos.
- Casas tapaban las vistas de catedral/castillo → reordenadas.
- Tajamares cónicos excesivos → prismas triangulares más estrechos.
- Copas cónicas de dibujos → dos copas irregulares instanciadas por árbol.
- Warning de PMREM → eliminado; la consola final quedó vacía.

## 7. Qué está verificado y qué queda pendiente

Verificado en vivo en esta máquina:

- Carga real servida por HTTP, sin errores ni mensajes de consola en la pasada final.
- Render en GPU NVIDIA real a 960 x 540.
- Capturas reales guardadas en `capturas/`.
- Alternancia GX visible.
- Medición serializada CPU+GPU con `readPixels`.
- Entrada de teclado real y simulación completa de ruta con colisiones.

Pendiente, sin nota porque no se ha visto:

- Prueba en un teléfono físico. El soporte táctil existe, pero no se ha verificado en hardware táctil real.
- Partida manual humana completa de 5 minutos.
- Terreno IGN MDT05 real.
- Interior visitable de catedral, castillo o casas.
- Personajes, multitudes, audio, historia y acciones con botón «Usar».
- Optimización para GPU integrada/móvil y reducción de draw calls por lotes.
- Pruebas de usuarios reales sobre la URL pública ya publicada. Cualquier cambio de dominio, privacidad o nueva versión requeriría una orden nueva.

## 8. Veredicto

Cumple el criterio de aceptación local: carga, se puede recorrer la ruta puente-catedral con colisiones, GX alterna de forma visible, las capturas son reales, los ms están medidos con método explícito y el rendimiento GX=1 queda entre **5,28 y 8,27 ms de media**, muy por debajo de 33 ms en este PC.
