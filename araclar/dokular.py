"""Poly Haven'ın CC0 (kamu malı) doku fotoğraflarından docs/veri/dokular.webp şeridini üretir.

Kurulum: pip install pillow numpy      Çalıştırma: python3 araclar/dokular.py
Her doku 512x512; renk ortalaması griye çekilir (asıl rengi gölgelendirici verir), saydamlık kanalı yüzey yüksekliğidir.
Sıra, docs/golgelendirici.js içindeki DOKU ile aynı olmalı.
"""
import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

from anit_modelle import VERI

BOY = 512
DOKULAR = ["asphalt_04", "asphalt_02", "concrete_pavers", "ground_grey", "dry_ground_rocks", "gravel_ground_01", "grass_ground",
           "leafy_grass", "cracked_concrete", "concrete_pavement", "clay_roof_tiles_03", "yellow_stone_wall"]


def al(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "nigde-harita"}), timeout=60).read()


def doku(ad):
    d = json.loads(al(f"https://api.polyhaven.com/files/{ad}"))
    ac = lambda k, bicim: Image.open(io.BytesIO(al(d[k]["1k"]["jpg"]["url"]))).convert(bicim).resize((BOY, BOY), Image.LANCZOS)
    renk = np.asarray(ac("Diffuse", "RGB"), "float32")
    yuk = np.asarray(ac("Displacement", "L"), "float32")
    renk = np.clip(renk / renk.mean((0, 1)) * 128, 0, 255)
    a, b = np.percentile(yuk, [1, 99])
    yuk = np.clip((yuk - a) / max(b - a, 1), 0, 1) * 235 + 20  # sıfır saydamlık rengi bozar
    return np.dstack([renk, yuk]).astype("uint8")


def main():
    with ThreadPoolExecutor(6) as h:
        hepsi = list(h.map(doku, DOKULAR))
    yol = VERI / "dokular.webp"
    Image.fromarray(np.vstack(hepsi), "RGBA").save(yol, quality=80, alpha_quality=70, method=6, exact=True)
    print(len(hepsi), "doku", f"{yol.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
