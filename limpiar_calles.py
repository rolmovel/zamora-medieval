"""Recorta las huellas del Catastro que invaden la red viaria OSM.

Uso:
    python -X utf8 limpiar_calles.py webdatos/mapa.json webdatos/mapa.json webdatos/limpieza_calles.json

El recorte se calcula por cuadrantes de 175 m. Cada cuadrante une las calzadas
OSM próximas y sustrae ese espacio público de las huellas catastrales. Las
plazas peatonales cerradas se tratan como superficie, no como línea. El
resultado sigue siendo un derivative transformado de Catastro/OSM.
"""
import sys
import json
import math
import os
from shapely.geometry import Polygon, LineString, box
from shapely.ops import unary_union
from shapely.validation import make_valid

CUADRANTE = 175
EXPANSION_CORREDOR = 120
ANCHOS = {
    'pedestrian': 4.2,
    'living_street': 5.2,
    'residential': 5.4,
    'tertiary': 6.4,
    'secondary': 7.2,
    'primary': 8.0,
    'service': 3.2,
    'footway': 2.2,
    'steps': 2.0,
    'unclassified': 4.8,
}
# Son las vías que el juego promete como espacio paseable. Se excluyen path,
# track y cycleway porque en este radio suelen ser senderos de ribera o huertas
# y abrirían zanjas artificiales fuera del casco urbano.
TIPOS_DESPEJE = set(ANCHOS)
TIPOS_PLAZA = {'pedestrian', 'living_street'}
CATEDRAL_XY = (-392.82, 265.36)
CASTILLO_XY = (-514.85, 161.43)


def ancho(tipo):
    return ANCHOS.get(tipo, 3.8)


def margen(tipo):
    # El radio del jugador es 0,38 m; el margen evita que la colisión de una
    # fachada coma el borde útil de una calle aunque OSM oscile medio metro.
    return 0.22 if tipo in {'footway', 'steps'} else 0.45


def cerrada(pts):
    return len(pts) > 5 and math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 0.15


def geometria_via(via):
    pts = via.get('p', [])
    tipo = via.get('t', '')
    if len(pts) < 2:
        return None
    if cerrada(pts) and tipo in TIPOS_PLAZA:
        plaza = Polygon(pts)
        if plaza.is_valid and 60 < plaza.area < 12000:
            return plaza.buffer(margen(tipo), resolution=2)
    linea = LineString(pts)
    if linea.length < 0.5:
        return None
    return linea.buffer(ancho(tipo) / 2 + margen(tipo), cap_style=2, join_style=2, resolution=2)


def poligono_valido(pts):
    try:
        p = Polygon(pts)
        if not p.is_valid:
            p = make_valid(p)
        if p.geom_type == 'MultiPolygon':
            if not len(p.geoms):
                return None
            p = max(p.geoms, key=lambda g: g.area)
        if p.geom_type != 'Polygon' or p.is_empty or p.area < 4:
            return None
        return p
    except Exception:
        return None


def protegido(p):
    c = p.centroid
    dc = math.hypot(c.x - CATEDRAL_XY[0], c.y - CATEDRAL_XY[1])
    dk = math.hypot(c.x - CASTILLO_XY[0], c.y - CASTILLO_XY[1])
    # Estas dos huellas se modelan como monumentos singulares. No se les abren
    # pasillos internos aunque una línea OSM roce o corte su bbox por ruido.
    return (dc < 45 and p.area > 1200) or (dk < 35 and p.area > 900)


def exportar_exterior(p):
    # El motor actual extruye contornos simples. Si una diferencia deja un
    # agujero aislado dentro de una huella, se usa el exterior: un pasillo sin
    # conexión exterior no sería jugable ni estaría justificado por OSM.
    coords = []
    for x, z in list(p.exterior.coords)[:-1]:
        qx, qz = round(float(x), 2), round(float(z), 2)
        if not coords or math.hypot(qx - coords[-1][0], qz - coords[-1][1]) > 0.03:
            coords.append([qx, qz])
    if len(coords) > 1 and math.hypot(coords[0][0] - coords[-1][0], coords[0][1] - coords[-1][1]) < 0.05:
        coords.pop()
    if len(coords) < 3 or abs(Polygon(coords).area) < 3.5:
        return None
    return coords


def piezas(diferencia):
    if diferencia.is_empty:
        return []
    if diferencia.geom_type == 'Polygon':
        return [diferencia]
    if diferencia.geom_type == 'MultiPolygon':
        return list(diferencia.geoms)
    if diferencia.geom_type == 'GeometryCollection':
        return [g for g in diferencia.geoms if g.geom_type == 'Polygon']
    return []


def principal():
    if len(sys.argv) < 4:
        print(__doc__)
        return 2
    entrada, salida, informe = sys.argv[1:4]
    data = json.load(open(entrada, encoding='utf8'))

    vias = []
    for indice, via in enumerate(data.get('calles', [])):
        tipo = via.get('t', '')
        if tipo not in TIPOS_DESPEJE:
            continue
        g = geometria_via(via)
        if g and not g.is_empty:
            vias.append({'indice': indice, 'tipo': tipo, 'nombre': via.get('n', ''), 'geom': g, 'bounds': g.bounds})

    originales = []
    invalidas = 0
    for indice, casa in enumerate(data.get('casas', [])):
        p = poligono_valido(casa.get('p', []))
        if p is None:
            invalidas += 1
            continue
        qx = math.floor(p.centroid.x / CUADRANTE) * CUADRANTE
        qz = math.floor(p.centroid.y / CUADRANTE) * CUADRANTE
        originales.append({'indice': indice, 'casa': casa, 'geom': p, 'cuadrante': (qx, qz)})

    por_cuadrante = {}
    for r in originales:
        por_cuadrante.setdefault(r['cuadrante'], []).append(r)

    nuevas = []
    resumen = {
        'cuadranteM': CUADRANTE,
        'tiposDespeje': sorted(TIPOS_DESPEJE),
        'margenNormalM': 0.45,
        'margenFootwayStepsM': 0.22,
        'edificiosFuente': len(data.get('casas', [])),
        'huellasInvalidasOMenores': invalidas,
        'huellasValidas': len(originales),
        'piezasResultantes': 0,
        'edificiosRecortados': 0,
        'edificiosDivididos': 0,
        'edificiosDescartados': 0,
        'edificiosProtegidos': 0,
        'areaEdificadaAntesM2': 0.0,
        'areaEdificadaDespuesM2': 0.0,
        'invasionAntesM2': 0.0,
        'invasionResidualM2': 0.0,
        'cuadrantes': {}
    }

    for (qx, qz), registros in sorted(por_cuadrante.items()):
        region = box(qx - EXPANSION_CORREDOR, qz - EXPANSION_CORREDOR, qx + CUADRANTE + EXPANSION_CORREDOR, qz + CUADRANTE + EXPANSION_CORREDOR)
        locales = [v['geom'] for v in vias if not (
            v['bounds'][2] < region.bounds[0] or v['bounds'][0] > region.bounds[2] or
            v['bounds'][3] < region.bounds[1] or v['bounds'][1] > region.bounds[3]
        )]
        corredor = unary_union(locales) if locales else None
        qs = {
            'edificios': 0,
            'piezas': 0,
            'recortados': 0,
            'descartados': 0,
            'invasionAntesM2': 0.0,
            'invasionResidualM2': 0.0,
            'areaAntesM2': 0.0,
            'areaDespuesM2': 0.0
        }

        for reg in sorted(registros, key=lambda r: r['indice']):
            p = reg['geom']
            area0 = p.area
            qs['edificios'] += 1
            qs['areaAntesM2'] += area0
            resumen['areaEdificadaAntesM2'] += area0
            invasion = 0.0
            diferencia = p
            if corredor is not None and p.intersects(corredor):
                invasion = p.intersection(corredor).area
                if invasion > 0.05:
                    qs['invasionAntesM2'] += invasion
                    resumen['invasionAntesM2'] += invasion
                    if protegido(p):
                        resumen['edificiosProtegidos'] += 1
                        residual = invasion
                    else:
                        diferencia = p.difference(corredor)
                        residual = 0.0
                        resumen['edificiosRecortados'] += 1
                        qs['recortados'] += 1
                else:
                    residual = 0.0
            else:
                residual = 0.0

            partes = piezas(diferencia)
            if len(partes) > 1:
                # Quita migajas producidas por el corte, pero conserva siempre
                # la pieza principal para no borrar una casa entera por ruido.
                umbral = max(4.0, min(24.0, area0 * 0.15))
                fuertes = [g for g in partes if g.area >= umbral]
                if not fuertes:
                    fuertes = [max(partes, key=lambda g: g.area)]
                resumen['edificiosDivididos'] += 1
            else:
                fuertes = partes

            escritas = 0
            for numero, parte in enumerate(fuertes):
                contorno = exportar_exterior(parte)
                if contorno is None:
                    continue
                nueva = dict(reg['casa'])
                nueva['p'] = contorno
                if numero:
                    nueva['pieza'] = numero + 1
                nuevas.append(nueva)
                escritas += 1
                qs['piezas'] += 1
                qs['areaDespuesM2'] += parte.area
                resumen['areaEdificadaDespuesM2'] += parte.area
            if not escritas:
                resumen['edificiosDescartados'] += 1
                qs['descartados'] += 1
            if corredor is not None and residual > 0.05:
                qs['invasionResidualM2'] += residual
                resumen['invasionResidualM2'] += residual

        resumen['cuadrantes'][f'{qx},{qz}'] = {k: (round(v, 2) if isinstance(v, float) else v) for k, v in qs.items()}

    resumen['piezasResultantes'] = len(nuevas)
    for k in ('areaEdificadaAntesM2', 'areaEdificadaDespuesM2', 'invasionAntesM2', 'invasionResidualM2'):
        resumen[k] = round(resumen[k], 2)
    resumen['areaEdificadaRetiradaM2'] = round(resumen['areaEdificadaAntesM2'] - resumen['areaEdificadaDespuesM2'], 2)
    resumen['porcentajeAreaEdificadaRetirada'] = round(100 * resumen['areaEdificadaRetiradaM2'] / max(1, resumen['areaEdificadaAntesM2']), 2)

    data['casas'] = nuevas
    data['limpiezaCalles'] = {
        'cuadranteM': CUADRANTE,
        'margenNormalM': 0.45,
        'margenFootwayStepsM': 0.22,
        'tiposDespeje': sorted(TIPOS_DESPEJE),
        'metodo': 'diferencia Shapely de huellas Catastro contra corredores OSM, por cuadrantes'
    }

    destino = salida + '.tmp'
    with open(destino, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(destino, salida)
    with open(informe, 'w', encoding='utf8') as f:
        json.dump(resumen, f, ensure_ascii=False, indent=2)
    print(json.dumps({k: resumen[k] for k in (
        'huellasValidas', 'piezasResultantes', 'edificiosRecortados', 'edificiosDivididos',
        'edificiosDescartados', 'invasionAntesM2', 'invasionResidualM2',
        'areaEdificadaRetiradaM2', 'porcentajeAreaEdificadaRetirada'
    )}, ensure_ascii=False, indent=2))
    return 0


if __name__ == '__main__':
    sys.exit(principal())
