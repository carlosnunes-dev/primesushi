#!/usr/bin/env python3
"""Cria a versão WebP (mais leve) de cada foto JPG em public/fotos/.

O servidor envia a .webp aos navegadores que a aceitam e a .jpg aos restantes.
Correr depois de juntar ou trocar fotos:  python3 scripts/fotos-webp.py
Requer Pillow (pip install Pillow). Só refaz as .webp em falta ou mais antigas que a .jpg.
"""
import os
import sys
from PIL import Image

pasta = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'fotos')
feitas = 0
for nome in sorted(os.listdir(pasta)):
    if not nome.lower().endswith(('.jpg', '.jpeg')):
        continue
    jpg = os.path.join(pasta, nome)
    webp = os.path.splitext(jpg)[0] + '.webp'
    if os.path.exists(webp) and os.path.getmtime(webp) >= os.path.getmtime(jpg):
        continue
    with Image.open(jpg) as img:
        img.convert('RGB').save(webp, 'WEBP', quality=80, method=6)
    feitas += 1
    print(f'{nome}: {os.path.getsize(jpg) // 1024} KB -> {os.path.getsize(webp) // 1024} KB')
print(f'{feitas} foto(s) convertida(s).', file=sys.stderr)
