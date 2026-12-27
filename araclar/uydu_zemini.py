"""Bulutsuz Sentinel-2 görüntülerinden Niğde ve Bor için docs/veri/uydu.jpg zeminini üretir.

Kurulum: pip install pillow shapely rasterio duckdb      Çalıştırma: python3 araclar/uydu_zemini.py 2026
"""
import sys

import numpy as np
from PIL import Image
from rasterio.transform import from_bounds
from rasterio.warp import Resampling, reproject, transform_bounds

import merkez_detay as m
from veri_indir import BATI, DOGU, GUNEY, KUZEY


def main():
    # Goruntu sınıfı alanı bu modül değişkenlerinden okur
    pay = 0.01
    m.BATI, m.GUNEY, m.DOGU, m.KUZEY = BATI - pay, GUNEY - pay, DOGU + pay, KUZEY + pay
    g = m.uydu(sys.argv[1] if len(sys.argv) > 1 else "2026")
    k = transform_bounds("EPSG:4326", "EPSG:3857", BATI, GUNEY, DOGU, KUZEY)
    en = 2560
    boy = round(en * (k[3] - k[1]) / (k[2] - k[0]))
    v = np.zeros((3, boy, en), "float32")
    reproject(g.v.astype("float32"), v, src_transform=g.donusum, src_crs=g.crs,
              dst_transform=from_bounds(*k, en, boy), dst_crs="EPSG:3857", resampling=Resampling.cubic)
    # Parlak çatı ve toprak yanmasın diye açık tonları bastır
    v = 235 * (np.clip(v, 0, 255) / 255) ** 1.15
    yol = m.VERI / "uydu.jpg"
    Image.fromarray(v.transpose(1, 2, 0).astype("uint8")).save(yol, quality=82, progressive=True)
    print(en, "x", boy, f"{yol.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
