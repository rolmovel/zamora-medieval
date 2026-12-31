#!/usr/bin/env python3
"""Descarga y optimiza texturas CC0 de Poly Haven para la versión web."""
import hashlib
import io
import json
import sys
import urllib.request
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parents[1]
SALIDA = RAIZ / 'texturas'
USER_AGENT = 'zamora-medieval/1.0 (https://rolmovel.github.io/zamora-medieval/; visualizacion educativa)'

# Todas son texturas CC0 de Poly Haven. Se optimizan a 512 px para que GitHub Pages y el arranque sigan ligeros.
ASSETS = {
    'piedra': 'medieval_blocks_05',
    'yeso': 'medieval_wall_01',
    'teja': 'clay_roof_tiles_02',
    'madera': 'medieval_wood',
    'empedrado': 'cobblestone_floor_001'
}
CANALES = {
    'diff': 'Diffuse',
    'nor': 'nor_gl',
    'rough': 'Rough',
    'ao': 'AO'
}
CALIDAD = {'diff': 86, 'nor': 90, 'rough': 84, 'ao': 84}


def descargar(url, max_bytes=8_000_000):
    req = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    with urllib.request.urlopen(req, timeout=45) as res:
        data = res.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise RuntimeError(f'respuesta demasiado grande: {url}')
    return data


def entrada(files, asset, canal, remoto):
    try:
        return files[remoto]['1k']['jpg']
    except KeyError as exc:
        raise RuntimeError(f'{asset} no tiene {remoto} 1k jpg') from exc


def main():
    SALIDA.mkdir(exist_ok=True)
    manifiesto = {
        'fuente': 'Poly Haven (https://polyhaven.com/), texturas CC0 1.0 Universal',
        'licencia': 'https://polyhaven.com/license',
        'optimizacion': 'descargadas a 1k JPG y reexportadas a 512 px JPG para web',
        'assets': {}
    }
    for local, asset in ASSETS.items():
        api = f'https://api.polyhaven.com/files/{asset}'
        files = json.loads(descargar(api, 2_000_000).decode('utf-8'))
        meta = {'id': asset, 'url': f'https://polyhaven.com/a/{asset}', 'mapas': {}}
        for sufijo, remoto in CANALES.items():
            try:
                info = entrada(files, asset, sufijo, remoto)
            except RuntimeError:
                if sufijo == 'ao':
                    continue
                raise
            original = descargar(info['url'])
            md5 = hashlib.md5(original).hexdigest()
            if md5 != info.get('md5'):
                raise RuntimeError(f'MD5 no coincide en {asset}/{sufijo}')
            img = Image.open(io.BytesIO(original)).convert('RGB')
            if img.size != (1024, 1024):
                img = img.resize((1024, 1024), Image.Resampling.LANCZOS)
            img = img.resize((512, 512), Image.Resampling.LANCZOS)
            nombre = f'{local}_{sufijo}.jpg'
            img.save(SALIDA / nombre, 'JPEG', quality=CALIDAD[sufijo], optimize=True, progressive=True)
            meta['mapas'][sufijo] = {
                'archivo': nombre,
                'md5_origen': md5,
                'bytes_origen': len(original),
                'bytes_web': (SALIDA / nombre).stat().st_size
            }
        manifiesto['assets'][local] = meta
        print(asset, '->', local)
    (SALIDA / 'texturas.json').write_text(json.dumps(manifiesto, ensure_ascii=False, indent=2), encoding='utf-8')
    print('OK', SALIDA)


if __name__ == '__main__':
    sys.exit(main())
