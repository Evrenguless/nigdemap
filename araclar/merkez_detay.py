"""Niğde merkezindeki binalar için çatı, cephe, ağaç ve gölge verisi üretir (görünüm temsilidir).

Kurulum: pip install duckdb pillow shapely      Çalıştırma: python3 araclar/merkez_detay.py
anit_modelle.py'den sonra çalıştırılmalı; ayrıntılı binaları binalar.geojson'da "d" ile işaretler.
Uzunluklar desimetre, konumlar O noktasına göre (doğu, kuzey).
"""
import json
import math
import random

from shapely import STRtree, force_2d, transform
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, shape
from shapely.ops import unary_union

from anit_modelle import O, VERI, derece, metre, rakim
from veri_indir import sorgu

BATI, GUNEY, DOGU, KUZEY = 34.664, 37.956, 34.692, 37.980
GENISLIK = {"motorway": 16, "trunk": 14, "primary": 13, "secondary": 12, "tertiary": 9, "residential": 7,
            "unclassified": 7, "living_street": 6, "service": 5, "pedestrian": 6}
GUNES = math.radians(35)  # gölgenin düştüğü yön (kuzeydoğu); haritadaki ışıkla aynı
KIREMIT, SAC, DUZ = 0, 1, 2


def yerel(g):
    return transform(force_2d(g), lambda k: [metre(p) for p in k])


def dikdortgenler(p):
    """Dik köşeli çokgenin içindeki en büyük dikdörtgenler; kırma çatıların birleşimi L ve T planlara oturur."""
    h = list(p.simplify(0.6).exterior.coords)[:-1]
    kenar = list(zip(h, h[1:] + h[:1]))
    a, b = max(kenar, key=lambda k: math.dist(*k))
    boy = math.dist(a, b)
    u = ((b[0] - a[0]) / boy, (b[1] - a[1]) / boy)
    for a, b in kenar:
        d = math.dist(a, b)
        if d > 1.2 and min(abs((b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1]),
                           abs((b[1] - a[1]) * u[0] - (b[0] - a[0]) * u[1])) > d * 0.22:
            return None
    q = [(x * u[0] + y * u[1], y * u[0] - x * u[1]) for x, y in h]

    def grupla(d):
        g = []
        for v in sorted(d):
            if g and v - g[-1][-1] < 1.0:
                g[-1].append(v)
            else:
                g.append([v])
        return [sum(k) / len(k) for k in g]

    X, Y = grupla([k[0] for k in q]), grupla([k[1] for k in q])
    if not 2 <= len(X) <= 9 or not 2 <= len(Y) <= 9:
        return None
    y = Polygon(q)
    ic = [[y.contains(Point((X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2)) for j in range(len(Y) - 1)]
          for i in range(len(X) - 1)]
    hepsi = [(i0, i1, j0, j1) for i0 in range(len(X) - 1) for i1 in range(i0 + 1, len(X))
             for j0 in range(len(Y) - 1) for j1 in range(j0 + 1, len(Y))
             if all(ic[i][j] for i in range(i0, i1) for j in range(j0, j1))]
    enb = [r for r in hepsi if not any(s != r and s[0] <= r[0] and s[1] >= r[1] and s[2] <= r[2] and s[3] >= r[3]
                                       for s in hepsi)]
    cikti = []
    for i0, i1, j0, j1 in enb:
        l, w = X[i1] - X[i0], Y[j1] - Y[j0]
        m, n = (X[i0] + X[i1]) / 2, (Y[j0] + Y[j1]) / 2
        o = (m * u[0] - n * u[1], m * u[1] + n * u[0])
        yon = u if l >= w else (-u[1], u[0])
        if min(l, w) > 1.5:
            cikti.append([round(o[0] * 10), round(o[1] * 10), round(math.degrees(math.atan2(yon[1], yon[0])), 1),
                          round(max(l, w) * 5), round(min(l, w) * 5)])
    return cikti or None


def golge(p, boy):
    dx, dy = math.sin(GUNES) * boy, math.cos(GUNES) * boy
    h = list(p.exterior.coords)
    s = [p]
    for a, b in zip(h, h[1:]):
        k = Polygon([a, b, (b[0] + dx, b[1] + dy), (a[0] + dx, a[1] + dy)])
        if k.is_valid and k.area > 0.05:
            s.append(k)
    return unary_union(s)


def main():
    rnd = random.Random(51)  # her çalıştırmada aynı şehir
    alan = box(*metre((BATI, GUNEY)), *metre((DOGU, KUZEY)))
    surum = json.loads((VERI / "bilgi.json").read_text())["surum"]
    yol_ham = sorgu(surum, "transportation", "segment", "class as tur, subtype")
    ortu_ham = sorgu(surum, "base", "land_use", "class as tur, subtype")
    agac_ham = sorgu(surum, "base", "land", "class as tur, subtype")

    yollar = []
    for s in yol_ham:
        if s["subtype"] == "road" and s["tur"] in GENISLIK:
            g = yerel(shape(json.loads(s["geo"])))
            if g.intersects(alan):
                yollar.append((g, GENISLIK[s["tur"]]))
    yol_agaci = STRtree([g for g, _ in yollar])
    yol_alani = unary_union([g.buffer(w / 2) for g, w in yollar])

    mekan = [Point(metre(k[2:4])) for k in json.loads((VERI / "arama.json").read_text(encoding="utf-8"))
             if k[1] not in ("yol", "bina")]
    mekan_agaci = STRtree(mekan)

    dosya = VERI / "binalar.geojson"
    veri = json.loads(dosya.read_text(encoding="utf-8"))
    binalar, tabanlar, golgeler = [], [], []
    for f in veri["features"]:
        oz = f["properties"]
        oz.pop("d", None)
        g = shape(f["geometry"])
        if g.geom_type == "MultiPolygon":
            g = max(g.geoms, key=lambda k: k.area)
        p = yerel(Polygon(g.exterior))
        if not p.is_valid or not alan.contains(p.centroid):
            continue
        tabanlar.append(p)
        golgeler.append(golge(p, min(oz["h"], 25) * 0.55))
        if oz.get("m"):
            continue
        oz["d"] = 1
        p = Polygon(p.simplify(0.15).exterior)
        if not p.exterior.is_ccw:
            p = Polygon(list(p.exterior.coords)[::-1])
        h = list(p.exterior.coords)[:-1]
        a = p.area
        dik = dikdortgenler(p)
        if oz.get("s") in ("industrial", "commercial", "school", "hospital", "university") or a > 900:
            cati = SAC if dik and rnd.random() < 0.6 else DUZ
        else:
            cati = KIREMIT if dik and rnd.random() < 0.86 else DUZ
        # Yola bakan cephe: balkon ve vitrin oraya konur
        on, dukkan = -1, 0
        yakin = yol_agaci.query_nearest(p.centroid)
        if len(yakin):
            y = yollar[yakin[0]][0]
            uygun = [i for i in range(len(h)) if math.dist(h[i], h[(i + 1) % len(h)]) > 5]
            if uygun:
                on = min(uygun, key=lambda i: LineString([h[i], h[(i + 1) % len(h)]]).centroid.distance(y))
        if len(mekan_agaci.query(p.buffer(6), predicate="intersects")):
            dukkan = 1
        binalar.append([round(min(rakim(k) for k in h) * 10), round(oz["h"] * 10), cati, on, dukkan, rnd.randrange(1000),
                        [round(v * 10) for k in h for v in k], dik if cati != DUZ else []])

    # Ağaçlar: parklarda sık, yol kenarı ve bahçelerde seyrek; haritada kayıtlı ağaçlar aynen
    engel = STRtree(tabanlar)
    agaclar = []

    def dene(x, y):
        n = Point(x, y)
        if alan.contains(n) and not len(engel.query(n.buffer(2.2), predicate="intersects")) and not yol_alani.contains(n):
            agaclar.append([round(x * 10), round(y * 10), round(rakim((x, y)) * 10), rnd.randrange(35, 85)])

    for s in agac_ham:
        if s["tur"] == "tree":
            dene(*metre(json.loads(s["geo"])["coordinates"]))
    kayitli = len(agaclar)
    yesil = [yerel(shape(json.loads(s["geo"]))) for s in ortu_ham if s["tur"] in ("park", "cemetery", "garden", "grass")]
    for g in yesil:
        if g.geom_type not in ("Polygon", "MultiPolygon") or not g.intersects(alan):
            continue
        x0, y0, x1, y1 = g.intersection(alan).bounds
        for _ in range(int((x1 - x0) * (y1 - y0) / 75)):
            n = Point(rnd.uniform(x0, x1), rnd.uniform(y0, y1))
            if g.contains(n):
                dene(n.x, n.y)
    for g, w in yollar:
        if w < 7:
            continue
        for hat in getattr(g, "geoms", [g]):
            for yan in (-1, 1):
                d = rnd.uniform(0, 14)
                kenar = hat.parallel_offset(w / 2 + 1.4, "left" if yan > 0 else "right")
                while kenar.length > d:
                    if rnd.random() < 0.3:
                        n = kenar.interpolate(d)
                        dene(n.x, n.y)
                    d += 14
    x0, y0, x1, y1 = alan.bounds
    for _ in range(int(alan.area / 2200)):
        dene(rnd.uniform(x0, x1), rnd.uniform(y0, y1))

    def yaz(ad, v):
        y = VERI / ad
        y.write_text(json.dumps(v, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(ad, f"{y.stat().st_size / 1e6:.2f} MB")

    yaz("merkez.json", {"o": O, "bina": binalar, "agac": agaclar})
    b = unary_union([g.simplify(0.4) for g in golgeler])
    b = b if isinstance(b, MultiPolygon) else MultiPolygon([b])
    yaz("golgeler.geojson", {"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {}, "geometry": {"type": "Polygon", "coordinates": [
            [[round(v, 6) for v in derece(k)] for k in r.coords] for r in (g.exterior, *g.interiors)]}} for g in b.geoms]})
    yaz("binalar.geojson", veri)
    t = [b[2] for b in binalar]
    print(len(binalar), "bina; kiremit/sac/düz:", t.count(0), t.count(1), t.count(2), "; dükkânlı:",
          sum(b[4] for b in binalar), "; ağaç:", len(agaclar), "kayıtlı:", kayitli)


if __name__ == "__main__":
    main()
