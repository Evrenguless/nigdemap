"""Niğde merkezinin çizilmiş zemini için arazi, yüzey ve yol çizgisi verisi üretir.

Yol, park ve kaldırım OpenStreetMap/Overture'dan, toprak rengi ve yeşillik Sentinel-2'den gelir.
Yol genişliği ve kaldırım, yolun türüne göre tahmindir.

Kurulum: pip install duckdb pillow shapely rasterio scipy      Çalıştırma: python3 araclar/merkez_zemin.py
merkez_detay.py'den sonra çalıştırılmalı.
  zemin.bin   : 10 m aralıklı noktalar; yükseklik (dm, 16 bit), sonra renk ve yeşillik (4x8 bit)
  yuzey1.webp : kenara uzaklık; R asfalt, G kaldırım, B bina (dışarısı artı)
  yuzey2.webp : kenara uzaklık; R yeşil alan, G taş döşeme, B saha
  parsel.webp : R avlu türü x 30, G avluya özgü ton (0 = avlu değil)
  zemin.json  : ölçüler, yol çizgileri ve bahçe duvarları
Avlu sınırı, türü ve duvarlar tahmindir: her bina çevresindeki en yakın boş alanı alır.
"""
import json
import math
import random

import numpy as np
from PIL import Image
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from shapely import STRtree, clip_by_rect, coverage_simplify, make_valid, segmentize, union_all, voronoi_polygons
from shapely.geometry import LineString, MultiPoint, Polygon, box, shape
from shapely.ops import linemerge, unary_union

import merkez_detay as m
from anit_modelle import VERI, metre, rakim
from veri_indir import sorgu

ADIM = 10  # m, arazi ağı
OLCEK = (24, 24, 10)  # yüzey haritasında kanal başına, metre başına basamak
KALDIRIM = {"primary": 2.6, "secondary": 2.4, "tertiary": 2.0, "residential": 1.4, "living_street": 1.2, "unclassified": 1.2}
GENISLIK = {**m.GENISLIK, "primary": 10, "secondary": 9, "tertiary": 7.5, "residential": 6, "unknown": 4.5}
CIZGILI = ("primary", "secondary", "tertiary")
AVLU_PAYI = (4, 11)  # m; avlu, binayı çevreleyen köşeli alanın en çok bu kadar dışına taşar
TOPRAK, BAHCE, BETON, PARKE, ASFALT = 1, 2, 3, 4, 5


def parcala(g):
    return [k for k in getattr(g, "geoms", [g]) if not k.is_empty]


def avlular(binalar, bos, yesillik, rnd):
    """Her binaya en yakın boş alanı verir; [(alan, tür, ton)] ve duvar çizgilerini [x0, y0, x1, y1, boy (dm), tür] döndürür."""
    noktalar, sahip = [], {}
    for i, (p, _) in enumerate(binalar):
        ic = p.buffer(-0.15, join_style="mitre")  # bitişik binaların noktaları çakışmasın
        for k in segmentize((ic if ic.geom_type == "Polygon" and not ic.is_empty else p).exterior, 3).coords[:-1]:
            k = (round(k[0], 1), round(k[1], 1))  # üst üste binen kayıtlarda neredeyse aynı noktalar ağı bozar
            if k not in sahip:
                noktalar.append(k)
                sahip[k] = i
    hucreler = [make_valid(h) for h in voronoi_polygons(MultiPoint(noktalar)).geoms]
    nokta_agaci = STRtree(MultiPoint(noktalar).geoms)
    pay = [[] for _ in binalar]
    for h in hucreler:
        for k in nokta_agaci.query(h, predicate="contains")[:1]:
            pay[sahip[noktalar[k]]].append(h)
    pay = coverage_simplify([union_all(k, grid_size=0.01) for k in pay], 2.2)
    paylar = [p.buffer(0.45) for p, _ in binalar]
    pay_agaci = STRtree(paylar)
    cikti, duvar = [], []

    def duvar_ekle(g, boy, tur, bosluk=None):
        if g.is_empty:
            return
        g = g.difference(unary_union([paylar[k] for k in pay_agaci.query(g)]))
        if bosluk is not None:
            g = g.difference(bosluk)
        g = [k for k in parcala(g) if k.geom_type == "LineString"]
        if not g:
            return
        for h in parcala(linemerge(g) if len(g) > 1 else g[0]):
            h = h.simplify(0.25)
            if h.length < 2.5:
                continue
            for a, b in zip(h.coords, h.coords[1:]):
                n = max(1, math.ceil(math.dist(a, b) / 8))
                for i in range(n):
                    q = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n,
                         a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n]
                    if math.dist(q[:2], q[2:]) > 0.3:
                        duvar.append([round(v * 10) for v in q] + [boy, tur])

    sinir = bos.boundary.buffer(0.08)
    alanlar, dis, ev = [], [], []
    for (p, oz), c in zip(binalar, pay):
        kose = p.minimum_rotated_rectangle.buffer(rnd.uniform(*AVLU_PAYI), join_style="mitre")
        a = make_valid(c).intersection(kose)
        dis.append(kose.exterior)
        if not a.is_empty:
            a = a.intersection(make_valid(clip_by_rect(bos, *a.buffer(1).bounds)))
        alanlar.append(a)
        ev.append(oz["h"] < 7.5 and p.area < 260)
        if a.is_empty:
            cikti.append(None)
            continue
        y = yesillik(a)
        if p.area > 900:
            tur = ASFALT if y < 0.25 else BETON
        elif y > (0.27 if ev[-1] else 0.36):
            tur = BAHCE
        else:
            tur = rnd.choices((TOPRAK, BETON, PARKE, ASFALT), (5, 4, 1, 0) if ev[-1] else (2, 3, 5, 2))[0]
        cikti.append((a.difference(p), tur, rnd.randrange(60, 256)))
    agac = STRtree(pay)
    sinir_yakin = lambda a: clip_by_rect(sinir, *a.buffer(1).bounds)
    for i, a in enumerate(alanlar):
        if a.is_empty:
            continue
        tur = rnd.randrange(3)
        for j in agac.query(pay[i], predicate="touches"):
            if j > i and (ev[i] or ev[j] or rnd.random() < 0.35):
                ortak = pay[i].boundary.intersection(pay[j].boundary).intersection(a.buffer(0.1))
                duvar_ekle(ortak, rnd.choice((12, 14, 16)) if ev[i] else 9, tur)
        if ev[i]:  # boş arsaya bakan kenar
            duvar_ekle(a.boundary.intersection(dis[i].buffer(0.05)).difference(sinir_yakin(a)), 13, tur)
        # Sokak tarafı: kapı boşluğu binaya en yakın yerde
        if rnd.random() < (0.75 if ev[i] else 0.4):
            on = a.boundary.intersection(sinir_yakin(a))
            if on.length > 5:
                kapi = on.interpolate(on.project(binalar[i][0].centroid)) if on.geom_type == "LineString" else on.centroid
                duvar_ekle(on, rnd.choice((10, 13, 15)) if ev[i] else 7, tur, kapi.buffer(1.4 if ev[i] else 3))
    return [c for c in cikti if c], duvar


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

    binalar, avlu_bina = [], []
    for f in json.loads((VERI / "binalar.geojson").read_text(encoding="utf-8"))["features"]:
        g = shape(f["geometry"])
        for k in getattr(g, "geoms", [g]):
            p = m.yerel(Polygon(k.exterior))
            if p.is_valid and p.intersects(alan):
                binalar.append(p)
                avlu_bina.append((p, f["properties"]))
    bina = union_all(binalar, grid_size=0.01)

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

    # Avlular
    def yesillik(a):
        c = a.representative_point()
        n = [c.coords[0], *((c.x + q, c.y + r) for q, r in ((8, 0), (-8, 0), (0, 8), (0, -8)))]
        ij = [(min(max(round((y - y0) / ADIM), 0), ny - 1), min(max(round((x - x0) / ADIM), 0), nx - 1)) for x, y in n]
        return float(np.mean([ndvi[k] for k in ij]))

    bos = alan.difference(union_all([make_valid(g) for g in (kaldirim, asfalt, tas.buffer(0.2), yesil, saha)], grid_size=0.01))
    avlu, duvar = avlular(avlu_bina, bos, yesillik, random.Random(51))
    t = from_origin(x0, y0 + boy, 1, 1)
    tur = rasterize([(g, k * 30) for g, k, _ in avlu if not g.is_empty], (boy, en), transform=t)
    ton = rasterize([(g, k) for g, _, k in avlu if not g.is_empty], (boy, en), transform=t)
    Image.fromarray(np.dstack([tur, ton, 0 * ton]).astype("uint8")).save(VERI / "parsel.webp", lossless=True, method=6)
    print(len(avlu), "avlu,", len(duvar), "duvar parçası", f"{(VERI / 'parsel.webp').stat().st_size / 1e6:.2f} MB")

    # Yol çizgileri: [x, y, açı, boy, en (dm), tür]; tür 0 beyaz çizgi, 1 balast, 2 ray, 3 rögar kapağı, 4 asfalt yaması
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

    rnd = random.Random(7)
    for t, g in yol:
        if t in ("pedestrian", "service", "unknown"):
            continue
        for h in parcala(g):
            for d in np.arange(rnd.uniform(5, 40), h.length - 2, 38):
                p, a = h.interpolate(d), yon(h, d)
                e = rnd.uniform(-0.25, 0.25) * GENISLIK[t]
                ekle(type(p)(p.x - math.sin(a) * e, p.y + math.cos(a) * e), a, 0.75, 0.75, 3)
                if rnd.random() < 0.6:
                    p, a = h.interpolate(min(d + rnd.uniform(4, 15), h.length)), yon(h, d)
                    e = rnd.uniform(-0.3, 0.3) * GENISLIK[t]
                    ekle(type(p)(p.x - math.sin(a) * e, p.y + math.cos(a) * e), a + rnd.choice((0, 0, math.pi / 2)),
                         rnd.uniform(1.5, 6), rnd.uniform(0.8, 1.6), 4)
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
    (VERI / "zemin.json").write_text(json.dumps({"x0": x0, "y0": y0, "nx": nx, "ny": ny, "adim": ADIM, "olcek": OLCEK, "cizgi": cizgi, "duvar": duvar},
                                                separators=(",", ":")))
    print(nx, "x", ny, "nokta;", len(cizgi), "çizgi")


if __name__ == "__main__":
    main()
