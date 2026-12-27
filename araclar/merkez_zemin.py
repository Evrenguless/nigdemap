"""Niğde merkezinin çizilmiş zemini için arazi, yüzey ve yol çizgisi verisi üretir.

Yol, park ve kaldırım OpenStreetMap/Overture'dan, toprak rengi ve yeşillik Sentinel-2'den gelir.
Yol genişliği ve kaldırım, yolun türüne göre tahmindir.

Kurulum: pip install duckdb pillow shapely rasterio scipy      Çalıştırma: python3 araclar/merkez_zemin.py
merkez_detay.py'den sonra çalıştırılmalı.
  zemin.bin   : 10 m aralıklı noktalar; yükseklik (dm, 16 bit), sonra renk ve yeşillik (4x8 bit)
  yuzey1.webp : kenara uzaklık; R asfalt, G kaldırım, B bina (dışarısı artı)
  yuzey2.webp : kenara uzaklık; R yeşil alan, G taş döşeme, B saha
  zemin.json  : ölçüler ve yol çizgileri
"""
import json
import math

import numpy as np
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from shapely import STRtree
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import unary_union

import merkez_detay as m
from anit_modelle import VERI, metre, rakim
from veri_indir import sorgu

ADIM = 10  # m, arazi ağı
OLCEK = (24, 24, 10)  # yüzey haritasında kanal başına, metre başına basamak
KALDIRIM = {"primary": 2.6, "secondary": 2.4, "tertiary": 2.0, "residential": 1.4, "living_street": 1.2, "unclassified": 1.2}
GENISLIK = {**m.GENISLIK, "primary": 10, "secondary": 9, "tertiary": 7.5, "residential": 6, "unknown": 4.5}
CIZGILI = ("primary", "secondary", "tertiary")


def main():
    x0, y0 = (math.floor(v) for v in metre((m.BATI, m.GUNEY)))
    x1, y1 = metre((m.DOGU, m.KUZEY))
    nx, ny = math.ceil((x1 - x0) / ADIM) + 1, math.ceil((y1 - y0) / ADIM) + 1
    en, boy = (nx - 1) * ADIM, (ny - 1) * ADIM
    alan = box(x0, y0, x0 + en, y0 + boy)

    surum = json.loads((VERI / "bilgi.json").read_text())["surum"]
    al = lambda tema, tur: [(s, m.yerel(shape(json.loads(s["geo"])))) for s in sorgu(surum, tema, tur, "class as tur, subtype")]
    segment = [(s["tur"], s["subtype"], g) for s, g in al("transportation", "segment") if g.intersects(alan)]
    kullanim = [(s["tur"], g) for s, g in al("base", "land_use") + al("base", "land") if g.intersects(alan)]
    altyapi = [(s["tur"], g) for s, g in al("base", "infrastructure") if g.intersects(alan)]

    binalar = []
    for f in json.loads((VERI / "binalar.geojson").read_text(encoding="utf-8"))["features"]:
        g = shape(f["geometry"])
        for k in getattr(g, "geoms", [g]):
            p = m.yerel(Polygon(k.exterior))
            if p.is_valid and p.intersects(alan):
                binalar.append(p)
    bina = unary_union(binalar)

    yol = [(t, g) for t, alt, g in segment if alt == "road" and t in GENISLIK]
    alanlar = lambda *t: [g for k, g in kullanim if k in t and "Polygon" in g.geom_type]
    # Dar sokaklarda asfalt binaların içine girmesin
    asfalt = unary_union([g.buffer(GENISLIK[t] / 2) for t, g in yol if t != "pedestrian"]).difference(bina.buffer(0.9))
    kaldirim = unary_union([g.buffer(GENISLIK[t] / 2 + KALDIRIM.get(t, 0)) for t, g in yol] + [asfalt])
    tas = unary_union(alanlar("pedestrian", "plaza", "school", "commercial", "playground")
                      + [g for t, g in altyapi if t == "parking" and "Polygon" in g.geom_type]
                      + [g.buffer(1.3) for t, _, g in segment if t in ("footway", "path", "steps")]
                      + [g.buffer(3) for t, g in yol if t == "pedestrian"])
    yesil = unary_union(alanlar("grass", "park", "garden", "cemetery", "wood", "forest", "orchard", "vineyard"))
    saha = unary_union(alanlar("pitch", "track"))

    # Kenara uzaklık haritaları: 1 m'lik piksel, araları doldurulunca keskin kenar verir
    def uzaklik(g, olcek):
        t = from_origin(x0, y0 + boy, 0.5, 0.5)
        v = np.zeros((boy * 2, en * 2), "uint8") if g.is_empty else rasterize([g], (boy * 2, en * 2), transform=t)
        d = (distance_transform_edt(v) - distance_transform_edt(1 - v)) * 0.5
        d = d.reshape(boy, 2, en, 2).mean((1, 3))
        return np.clip(np.round(128 + d * olcek), 0, 255).astype("uint8")

    def kaydet(ad, *k):
        Image.fromarray(np.dstack([uzaklik(g, o) for g, o in zip(k, OLCEK)])).save(VERI / ad, lossless=True, method=6)
        print(ad, f"{(VERI / ad).stat().st_size / 1e6:.2f} MB")

    kaydet("yuzey1.webp", asfalt, kaldirim, box(*alan.bounds).difference(bina))
    kaydet("yuzey2.webp", yesil, tas, saha)

    # Arazi ağı: yükseklik, çatı ve yol karışmamış toprak rengi, bitki örtüsü
    nokta = [(x0 + i * ADIM, y0 + j * ADIM) for j in range(ny) for i in range(nx)]
    yuk = np.array([round(rakim(p) * 10) for p in nokta], "<i2")

    def ornekle(g):
        p = np.array(g.piksel(nokta)).T - 0.5
        return [map_coordinates(b, p[::-1], order=1, mode="nearest").reshape(ny, nx) for b in g.v]

    renk = np.array(ornekle(m.uydu(surum[:4])))
    kirmizi, yakin = ornekle(m.uydu(surum[:4], "red", 3))[0], ornekle(m.uydu(surum[:4], "nir", 3))[0]
    ndvi = (yakin - kirmizi) / np.maximum(yakin + kirmizi, 1)
    t = from_origin(x0 - ADIM / 2, y0 + (ny - 0.5) * ADIM, 1, 1)
    ortu = rasterize([bina.buffer(2)], (ny * ADIM, nx * ADIM), transform=t)
    ortu = ortu.reshape(ny, ADIM, nx, ADIM).mean((1, 3))[::-1]
    w = np.clip(1 - gaussian_filter(ortu, 0.7) * 1.6, 0.002, 1) ** 2
    s = 1.6
    toprak = np.stack([gaussian_filter(b * w, s) / gaussian_filter(w, s) for b in renk], -1)
    v = np.concatenate([np.clip(toprak, 0, 255), np.clip(ndvi[..., None] * 255, 0, 255)], -1).round().astype("uint8")
    (VERI / "zemin.bin").write_bytes(yuk.tobytes() + v.tobytes())
    print("yeşillik ortanca/üst:", np.percentile(ndvi, [50, 90]).round(2), "toprak ort.", toprak.mean((0, 1)).round())

    # Yol çizgileri: [x, y, açı, boy, en (dm), tür]; tür 0 beyaz çizgi, 1 balast, 2 ray
    cizgi = []
    hatlar = [g for _, g in yol]
    agac = STRtree(hatlar)

    def yon(g, d):
        a, b = g.interpolate(max(d - 1, 0)), g.interpolate(min(d + 1, g.length))
        return math.atan2(b.y - a.y, b.x - a.x)

    def ekle(p, a, l, w, tur):
        if alan.contains(p):
            cizgi.append([round(p.x * 10), round(p.y * 10), round(math.degrees(a), 1), round(l * 10), round(w * 10), tur])

    def kavsak(k, p, a):
        for i in agac.query(p.buffer(9), predicate="intersects"):
            if i != k:
                g = hatlar[i]
                if abs(math.sin(yon(g, g.project(p)) - a)) > 0.4:
                    return True
        return False

    parcala = lambda g: list(getattr(g, "geoms", [g]))
    for k, (t, g) in enumerate(yol):
        if t in CIZGILI:
            for h in parcala(g):
                for d in np.arange(3, h.length - 3, 7.5):
                    p, a = h.interpolate(d), yon(h, d)
                    if not kavsak(k, p, a):
                        ekle(p, a, 3, 0.15, 0)
    for t, g in altyapi:
        if t == "crossing" and g.geom_type == "Point":
            i = agac.query_nearest(g)[0]
            h, w = hatlar[i], GENISLIK[yol[i][0]]
            d = h.project(g)
            p, a = h.interpolate(d), yon(h, d)
            for e in np.arange(-w / 2 + 0.6, w / 2 - 0.3, 1):
                q = LineString([p, (p.x - math.sin(a) * 50, p.y + math.cos(a) * 50)]).interpolate(abs(e))
                if e < 0:
                    q = LineString([p, (p.x + math.sin(a) * 50, p.y - math.cos(a) * 50)]).interpolate(-e)
                ekle(q, a, 3.2, 0.5, 0)
    for _, alt, g in segment:
        if alt == "rail":
            for h in parcala(g):
                for tur, w, kay in ((1, 3.4, (0,)), (2, 0.12, (-0.72, 0.72))):
                    for d in np.arange(2.5, h.length, 5):
                        p, a = h.interpolate(d), yon(h, d)
                        for e in kay:
                            ekle(type(p)(p.x - math.sin(a) * e, p.y + math.cos(a) * e), a, 5.1, w, tur)
    (VERI / "zemin.json").write_text(json.dumps({"x0": x0, "y0": y0, "nx": nx, "ny": ny, "adim": ADIM, "olcek": OLCEK, "cizgi": cizgi},
                                                separators=(",", ":")))
    print(nx, "x", ny, "nokta;", len(cizgi), "çizgi")


if __name__ == "__main__":
    main()
